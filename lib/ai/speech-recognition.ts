export type SpeechResult = { isFinal: boolean; [index: number]: { transcript: string } };
export type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
export type SpeechError = { error: string };
export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechCallbacks = {
  onState: (state: "idle" | "starting" | "listening" | "stopping") => void;
  onText: (text: string) => void;
  onInterim: (text: string) => void;
  onError: (message: string) => void;
};

export function speechErrorMessage(error: string, braveDesktop = false) {
  if (error === "not-allowed" || error === "service-not-allowed")
    return "Não foi possível usar o reconhecimento de voz. Confira a permissão do microfone e as configurações do navegador.";
  if (error === "audio-capture")
    return "Não foi possível acessar o microfone. Confira se ele está conectado.";
  if (braveDesktop && (error === "network" || error === "language-not-supported"))
    return "O ditado nativo do Brave para computador ainda não suporta português. Use o Chrome para ditar em português ou digite sua mensagem.";
  if (error === "network")
    return "O serviço de ditado do navegador está indisponível. Confira a conexão e tente novamente.";
  if (error === "language-not-supported")
    return "O navegador não oferece ditado em português neste dispositivo.";
  return "Não foi possível transcrever o áudio. Tente novamente.";
}

export function createSpeechController(
  recognition: Recognition,
  callbacks: SpeechCallbacks,
  braveDesktop = false,
) {
  let active = false;
  let started = false;
  let failure = false;
  let retries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  recognition.lang = "pt-BR";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => {
    started = true;
    if (active) callbacks.onState("listening");
  };
  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript.trim() ?? "";
      if (result.isFinal && text) {
        retries = 0;
        callbacks.onText(text);
      } else if (!result.isFinal && text) interim += `${interim ? " " : ""}${text}`;
    }
    callbacks.onInterim(interim);
  };
  recognition.onerror = ({ error }) => {
    if (!active || error === "aborted") return;
    if (error === "no-speech") return;
    failure = true;
    active = false;
    callbacks.onInterim("");
    callbacks.onState("idle");
    callbacks.onError(speechErrorMessage(error, braveDesktop));
  };
  recognition.onend = () => {
    callbacks.onInterim("");
    if (!active) {
      callbacks.onState("idle");
      return;
    }
    if (failure || !started || ++retries > 3) {
      active = false;
      callbacks.onState("idle");
      callbacks.onError(
        braveDesktop
          ? speechErrorMessage("language-not-supported", true)
          : "O ditado parou sem receber áudio. Confira o microfone e tente novamente.",
      );
      return;
    }
    callbacks.onState("starting");
    timer = setTimeout(() => {
      if (!active) return;
      started = false;
      try {
        recognition.start();
      } catch {
        active = false;
        callbacks.onState("idle");
        callbacks.onError("Não foi possível reiniciar o ditado.");
      }
    }, 300);
  };
  return {
    start() {
      if (active) return;
      active = true;
      started = false;
      failure = false;
      retries = 0;
      callbacks.onState("starting");
      try {
        recognition.start();
      } catch {
        active = false;
        callbacks.onState("idle");
        callbacks.onError("Não foi possível iniciar o microfone.");
      }
    },
    stop() {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      callbacks.onState("stopping");
      try {
        recognition.stop();
      } catch {
        recognition.abort();
        callbacks.onState("idle");
      }
    },
    destroy() {
      active = false;
      clearTimeout(timer);
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
    },
  };
}
