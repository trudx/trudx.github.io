"use client";

//* Libraries Imports
import { useEffect, useRef, useState } from "react";

//* Types Imports
import type { Recognition } from "@/lib/ai/speech-recognition";

//* Utils Imports
import { createSpeechController } from "@/lib/ai/speech-recognition";

type RecognitionConstructor = new () => Recognition;

export function useSpeechInput(onText: (text: string) => void, onError: (message: string) => void) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "starting" | "listening" | "stopping">("idle");
  const [interim, setInterim] = useState("");
  const controller = useRef<ReturnType<typeof createSpeechController> | null>(null);
  const callbacks = useRef({ onText, onError });
  useEffect(() => {
    callbacks.current = { onText, onError };
  }, [onText, onError]);

  useEffect(() => {
    const browser = window as unknown as {
      SpeechRecognition?: RecognitionConstructor;
      webkitSpeechRecognition?: RecognitionConstructor;
    };
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor) return;
    const brave = "brave" in navigator && !/Android|iPhone|iPad/i.test(navigator.userAgent);
    const instance = createSpeechController(
      new Constructor(),
      {
        onState: setState,
        onText: (text) => callbacks.current.onText(text),
        onInterim: setInterim,
        onError: (message) => callbacks.current.onError(message),
      },
      brave,
    );
    controller.current = instance;
    // A disponibilidade depende da API do navegador após a montagem.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(true);
    return () => {
      instance.destroy();
      controller.current = null;
    };
  }, []);

  function stop() {
    controller.current?.stop();
  }
  function toggle() {
    if (!supported) {
      onError("Seu navegador não oferece ditado. Tente usar o Chrome.");
      return;
    }
    if (state !== "idle") stop();
    else controller.current?.start();
  }

  return { supported, listening: state !== "idle", state, interim, toggle, stop };
}
