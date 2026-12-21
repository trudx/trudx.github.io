//* Libraries Imports
import assert from "node:assert/strict";
import { describe, it } from "node:test";

//* Types Imports
import type { AiMessage, ToolActivity } from "../lib/ai/types.ts";

//* Utils Imports
import { decodeToolArguments, runAiTurn } from "../lib/ai/agent.ts";
import { MCP_TOOLS } from "../lib/ai/mcp.ts";

function toolResponse(ids = ["call1"]): AiMessage {
  return {
    role: "assistant",
    content: null,
    tool_calls: ids.map((id) => ({
      id,
      type: "function",
      function: { name: "records_list", arguments: '{"resource":"tasks"}' },
    })),
  };
}

function setup() {
  const messages: AiMessage[] = [{ role: "user", content: "Liste minhas tarefas" }];
  const activities: ToolActivity[] = [];
  const text: string[] = [];
  const requests: unknown[] = [];
  const controller = new AbortController();
  const options: Parameters<typeof runAiTurn>[0] = {
    settings: {
      provider: "openai",
      model: "gpt-6.1-sol",
      token: "test",
      tokens: { openai: "test" },
    },
    messages,
    tools: MCP_TOOLS,
    signal: controller.signal,
    assertSession: async () => {},
    onActivity: (activity) => activities.push(activity),
    onText: (value) => text.push(value),
    dispatch: async (request) => {
      requests.push(request);
      return { result: { isError: false, content: [{ type: "text", text: "[]" }] } };
    },
  };
  return { options, messages, activities, text, requests, controller };
}

describe("ciclo do assistente", () => {
  it("decodifica dados do Gemini e mantém o contrato de objetos do MCP", () => {
    assert.deepEqual(
      decodeToolArguments(
        "record_update",
        JSON.stringify({
          resource: "tasks",
          id: "id",
          data: JSON.stringify({ title: "Nova tarefa" }),
        }),
      ),
      { resource: "tasks", id: "id", data: { title: "Nova tarefa" } },
    );
    assert.deepEqual(
      decodeToolArguments(
        "records_list",
        JSON.stringify({ resource: "tasks", filters: JSON.stringify({ priority: "high" }) }),
      ),
      { resource: "tasks", filters: { priority: "high" } },
    );
    assert.throws(() => decodeToolArguments("record_update", "[]"));
  });
  it("consulta ferramentas, devolve resultados ao modelo e só então responde", async () => {
    const state = setup();
    const sequence = [
      toolResponse(),
      { role: "assistant", content: "Você não possui tarefas." } as AiMessage,
    ];
    state.options.request = async (_settings, messages) => {
      if (sequence.length === 1) assert.equal(messages.at(-1)?.role, "tool");
      return sequence.shift()!;
    };
    await runAiTurn(state.options);
    assert.equal(state.requests.length, 1);
    assert.deepEqual(state.text, ["Você não possui tarefas."]);
    assert.deepEqual(
      state.activities.map((activity) => activity.status),
      ["running", "success"],
    );
  });

  it("repassa uso por rodada sem repetir ações", async () => {
    const state = setup();
    const usage: unknown[] = [];
    state.options.onUsage = (value) => usage.push(value);
    let round = 0;
    state.options.request = async (
      _settings,
      _messages,
      _tools,
      _instructions,
      _signal,
      _fetcher,
      _onText,
      onUsage,
    ) => {
      onUsage?.({ input: 10, output: 2 });
      return round++ === 0 ? toolResponse() : { role: "assistant", content: "Pronto" };
    };
    await runAiTurn(state.options);
    assert.deepEqual(usage, [
      { input: 10, output: 2 },
      { input: 10, output: 2 },
    ]);
    assert.equal(state.requests.length, 1);
  });

  it("permite que o modelo corrija argumentos inválidos sem executar a chamada", async () => {
    const state = setup();
    const invalid = toolResponse();
    invalid.tool_calls![0].function.arguments = "broken JSON";
    const sequence = [
      invalid,
      { role: "assistant", content: "Não consegui consultar." } as AiMessage,
    ];
    state.options.request = async () => sequence.shift()!;
    await runAiTurn(state.options);
    assert.equal(state.requests.length, 0);
    assert.equal(state.activities.at(-1)?.status, "error");
    assert.equal(state.messages[2].role, "tool");
  });

  it("separa IDs de chamadas reutilizados pelo provedor em etapas diferentes", async () => {
    const state = setup();
    const sequence = [
      toolResponse(),
      toolResponse(),
      { role: "assistant", content: "Concluído" } as AiMessage,
    ];
    state.options.request = async () => sequence.shift()!;
    await runAiTurn(state.options);
    const ids = state.requests.map((request) => (request as { id: string }).id);
    assert.equal(new Set(ids).size, 2);
    assert.equal(state.messages.filter((message) => message.role === "tool").length, 2);
    assert.equal(new Set(state.activities.map((activity) => activity.id)).size, 2);
  });

  it("interrompe antes das próximas ações e fecha o histórico de chamadas pendentes", async () => {
    const state = setup();
    state.options.request = async () => toolResponse(["call1", "call2"]);
    state.options.dispatch = async (request) => {
      state.requests.push(request);
      state.controller.abort();
      return { result: { isError: false, content: [{ type: "text", text: "Salvo" }] } };
    };
    await assert.rejects(runAiTurn(state.options));
    assert.equal(state.requests.length, 1);
    assert.equal(state.messages.filter((message) => message.role === "tool").length, 2);
    assert.equal(state.activities.at(-1)?.status, "error");
    assert.match(state.messages.at(-1)?.content ?? "", /interrompida/);
  });

  it("não executa ferramentas após troca de conta durante a resposta", async () => {
    const state = setup();
    let checks = 0;
    state.options.assertSession = async () => {
      if (++checks > 1) throw new Error("Conta mudou");
    };
    state.options.request = async () => toolResponse();
    await assert.rejects(runAiTurn(state.options), /Conta mudou/);
    assert.equal(state.requests.length, 0);
  });

  it("preserva ações concluídas quando a próxima chamada ao provedor falha", async () => {
    const state = setup();
    let requests = 0;
    state.options.request = async () => {
      if (++requests > 1) throw new Error("Offline");
      return toolResponse();
    };
    await assert.rejects(runAiTurn(state.options), /Offline/);
    assert.equal(state.activities.at(-1)?.status, "success");
    assert.equal(state.messages.at(-1)?.role, "tool");
    assert.match(state.messages.at(-1)?.content ?? "", /false/);
  });

  it("interrompe excesso de chamadas para controlar o consumo", async () => {
    const state = setup();
    let round = 0;
    state.options.request = async () => {
      const current = round++;
      if (current === 17) return { role: "assistant", content: "Concluído" };
      return toolResponse(Array.from({ length: 21 }, (_, index) => `call-${current}-${index}`));
    };
    await assert.rejects(runAiTurn(state.options), /Limite de dados/);
    assert.equal(state.requests.length, 20);
    assert.equal(state.messages.filter((message) => message.role === "tool").length, 21);
  });
  it("limita resultados grandes sem enviar dados truncados como se fossem completos", async () => {
    const state = setup();
    let round = 0;
    state.options.dispatch = async () => ({
      result: { content: [{ type: "text", text: "x".repeat(20000) }] },
    });
    state.options.request = async (_settings, messages) => {
      if (round++ === 0) return toolResponse();
      assert.match(messages.at(-1)?.content ?? "", /Resultado grande demais/);
      assert.doesNotMatch(messages.at(-1)?.content ?? "", /x{100}/);
      return { role: "assistant", content: "Informe um período menor." };
    };
    await runAiTurn(state.options);
  });

  it("interrompe novas rodadas quando o consumo informado atinge o limite", async () => {
    const state = setup();
    state.options.request = async (
      _settings,
      _messages,
      _tools,
      _instructions,
      _signal,
      _fetcher,
      _onText,
      onUsage,
    ) => {
      onUsage?.({ input: 99000, output: 1000 });
      return toolResponse();
    };
    await assert.rejects(runAiTurn(state.options), /100.000 tokens/);
    assert.equal(state.requests.length, 1);
  });
  it("respeita o limite configurado ou desativado", async () => {
    for (const limit of [50_000, 0]) {
      const state = setup();
      state.options.settings.turnTokenLimit = limit;
      let requests = 0;
      state.options.request = async (
        _settings,
        _messages,
        _tools,
        _instructions,
        _signal,
        _fetcher,
        _onText,
        onUsage,
      ) => {
        requests++;
        onUsage?.({ input: 50_000, output: 0 });
        return requests === 1 ? toolResponse() : { role: "assistant", content: "Concluído" };
      };
      if (limit) {
        await assert.rejects(runAiTurn(state.options), /50.000 tokens/);
        assert.equal(requests, 1);
      } else {
        await runAiTurn(state.options);
        assert.equal(requests, 2);
      }
    }
  });
});
