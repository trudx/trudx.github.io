"use client";

//* Libraries Imports
import { useEffect, useRef, useState } from "react";

type SpeechResult = { isFinal: boolean; [index: number]: { transcript: string } };
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> };
type SpeechError = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => Recognition;

export function useSpeechInput(onText: (text: string) => void, onError: (message: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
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
    const instance = new Constructor();
    recognition.current = instance;
    instance.lang = "pt-BR";
    instance.continuous = true;
    instance.interimResults = false;
    instance.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal)
          callbacks.current.onText(event.results[i][0].transcript.trim());
      }
    };
    instance.onerror = (event) => {
      if (event.error !== "aborted" && event.error !== "no-speech")
        callbacks.current.onError(
          event.error === "not-allowed"
            ? "Permita o acesso ao microfone para ditar."
            : "Não foi possível transcrever o áudio. Tente novamente.",
        );
    };
    instance.onend = () => setListening(false);
    // O suporte depende da API disponibilizada pelo navegador após a montagem.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(true);
    return () => {
      instance.onend = null;
      instance.abort();
      recognition.current = null;
    };
  }, []);

  function stop() {
    recognition.current?.stop();
    setListening(false);
  }

  function toggle() {
    const instance = recognition.current;
    if (!instance) return;
    if (listening) {
      stop();
      return;
    }
    try {
      instance.start();
      setListening(true);
    } catch {
      callbacks.current.onError("Não foi possível iniciar o microfone.");
    }
  }

  return { supported, listening, toggle, stop };
}
