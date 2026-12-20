//* Libraries Imports
import assert from "node:assert/strict";
import { it } from "node:test";

//* Utils Imports
import { fetchAiBalance } from "../lib/ai/balance.ts";

it("consulta saldos documentados sem enviar a chave no corpo", async () => {
  const payloads = [
    ["venice", { data: { balances: { USD: 1.25, DIEM: 3 } } }, ["USD", "DIEM"]],
    ["openrouter", { data: { total_credits: 10, total_usage: 2 } }, ["USD"]],
    ["deepseek", { balance_infos: [{ currency: "USD", total_balance: "7.25" }] }, ["USD"]],
  ] as const;
  for (const [provider, body, labels] of payloads) {
    let auth = "";
    const fetcher: typeof fetch = async (_url, init) => {
      auth = (init?.headers as Record<string, string>).Authorization;
      assert.equal(init?.body, undefined);
      return Response.json(body);
    };
    const result = await fetchAiBalance(
      provider,
      "test-key",
      new AbortController().signal,
      fetcher,
    );
    assert.equal(auth, "Bearer test-key");
    assert.deepEqual(
      result?.map((item) => item.label),
      labels,
    );
  }
  assert.equal(await fetchAiBalance("openai", "test-key", new AbortController().signal), null);
});
