"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

interface Recogniser {
  lang: string; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type Maker = new () => Recogniser;

const maker = (): Maker | undefined => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const never = () => () => {};
const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type instead.",
  "no-speech": "I did not hear anything. Press the microphone and try again.",
};

/** Speech in and out, using what the browser already has. No sound reaches Ibhan. */
export function useVoice(heard: (words: string) => void) {
  const canListen = useSyncExternalStore(never, () => Boolean(maker()), () => false);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const current = useRef<Recogniser | null>(null);
  const onHeard = useRef(heard);
  useEffect(() => { onHeard.current = heard; });

  const quiet = useCallback(() => { current.current?.abort(); window.speechSynthesis?.cancel(); }, []);
  useEffect(() => quiet, [quiet]);

  const listen = useCallback(() => {
    const Make = maker();
    if (!Make) return;
    if (current.current) return current.current.stop();
    window.speechSynthesis?.cancel();
    const r = new Make();
    r.lang = "en-IN";
    r.interimResults = false;
    r.onresult = (e) => { const words = e.results[0]?.[0]?.transcript.trim(); if (words) onHeard.current(words); };
    r.onerror = (e) => { if (e.error !== "aborted") setProblem(PROBLEMS[e.error] ?? "The microphone did not work. Type instead."); };
    r.onend = () => { current.current = null; setListening(false); };
    current.current = r;
    setProblem("");
    setListening(true);
    r.start();
  }, []);

  const speak = useCallback((words: string) => {
    if (!window.speechSynthesis) return;
    const line = new SpeechSynthesisUtterance(words);
    line.lang = "en-IN";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(line);
  }, []);

  return { canListen, listening, problem, listen, speak, quiet };
}
