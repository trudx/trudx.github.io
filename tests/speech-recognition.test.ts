//* Libraries Imports
import assert from "node:assert/strict";
import { it } from "node:test";

//* Types Imports
import type { Recognition } from "../lib/ai/speech-recognition.ts";

//* Utils Imports
import { createSpeechController, speechErrorMessage } from "../lib/ai/speech-recognition.ts";

function setup(braveDesktop = false) {
  let starts = 0;
  const states: string[] = [];
  const texts: string[] = [];
  const interim: string[] = [];
  const errors: string[] = [];
  const recognition: Recognition = {
    lang: "",
    continuous: false,
    interimResults: false,
    onstart: null,
    onresult: null,
    onerror: null,
    onend: null,
    start: () => {
      starts++;
    },
    stop: () => {},
    abort: () => {},
  };
  const controller = createSpeechController(
    recognition,
    {
      onState: (state) => states.push(state),
      onText: (text) => texts.push(text),
      onInterim: (text) => interim.push(text),
      onError: (error) => errors.push(error),
    },
    braveDesktop,
  );
  return { controller, recognition, states, texts, interim, errors, starts: () => starts };
}

it("mostra apenas estado de escuta confirmado e inclui resultados finais uma vez", () => {
  const s = setup();
  s.controller.start();
  assert.deepEqual(s.states, ["starting"]);
  s.recognition.onstart?.();
  assert.equal(s.states.at(-1), "listening");
  s.recognition.onresult?.({
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "olá mun" } }],
  });
  assert.equal(s.interim.at(-1), "olá mun");
  s.recognition.onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "olá mundo" } }],
  });
  assert.deepEqual(s.texts, ["olá mundo"]);
  assert.equal(s.interim.at(-1), "");
  s.controller.stop();
  assert.equal(s.states.at(-1), "stopping");
  s.recognition.onend?.();
  assert.equal(s.states.at(-1), "idle");
  s.controller.destroy();
});

it("informa a limitação do Brave em português sem reiniciar após falha", async () => {
  const s = setup(true);
  s.controller.start();
  s.recognition.onstart?.();
  s.recognition.onerror?.({ error: "network" });
  s.recognition.onend?.();
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(s.starts(), 1);
  assert.match(s.errors[0], /Brave.*português/);
  assert.equal(s.states.at(-1), "idle");
  s.controller.destroy();
});

it("retoma após pausas e permite parar sem reabrir o microfone", async () => {
  const s = setup();
  s.controller.start();
  s.recognition.onstart?.();
  s.recognition.onerror?.({ error: "no-speech" });
  s.recognition.onend?.();
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(s.starts(), 2);
  s.recognition.onstart?.();
  s.controller.stop();
  s.recognition.onend?.();
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(s.starts(), 2);
  assert.equal(s.states.at(-1), "idle");
  s.controller.destroy();
});

it("distingue falhas de permissão, microfone, rede e idioma", () => {
  assert.match(speechErrorMessage("not-allowed"), /permissão/);
  assert.match(speechErrorMessage("audio-capture"), /microfone/);
  assert.match(speechErrorMessage("network"), /conexão/);
  assert.match(speechErrorMessage("language-not-supported"), /português/);
});
