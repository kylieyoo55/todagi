import { useCallback, useEffect, useRef, useState } from "react";

/** Plays a friend's reply aloud; each message's audio is generated once and reused. */
export function useVoicePlayer(characterId: string | undefined) {
  const cache = useRef(new Map<string, string>());
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setPlayingId(null);
  }, []);

  useEffect(
    () => () => {
      audio.current?.pause();
      for (const url of cache.current.values()) URL.revokeObjectURL(url);
    },
    [],
  );

  const play = useCallback(
    async (id: string, text: string): Promise<boolean> => {
      if (!characterId) return false;
      stop();
      let url = cache.current.get(id);
      if (!url) {
        setLoadingId(id);
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ characterId, text: text.slice(0, 600) }),
          });
          if (!res.ok) return false;
          url = URL.createObjectURL(await res.blob());
          cache.current.set(id, url);
        } catch {
          return false;
        } finally {
          setLoadingId(null);
        }
      }
      const el = new Audio(url);
      audio.current = el;
      el.onended = () => setPlayingId((p) => (p === id ? null : p));
      setPlayingId(id);
      try {
        await el.play();
      } catch {
        setPlayingId(null);
      }
      return true;
    },
    [characterId, stop],
  );

  return { play, stop, playingId, loadingId };
}

export type DictationProblem = "unsupported" | "denied" | "silent" | "failed";

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const SPEECH_LEVEL = 0.035;
const SILENCE_AFTER_SPEECH_MS = 1800;
const GIVE_UP_WITHOUT_SPEECH_MS = 8000;
const MAX_RECORDING_MS = 60_000;

/**
 * Voice typing: records the microphone, stops by itself once the person goes
 * quiet (or on a second tap), and has the server turn the recording into text.
 */
export function useDictation(
  lang: "ko" | "en",
  onText: (text: string) => void,
  onProblem: (problem: DictationProblem) => void,
) {
  const [state, setState] = useState<"idle" | "listening" | "working">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const onProblemRef = useRef(onProblem);
  onProblemRef.current = onProblem;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    };
  }, []);

  const toggle = useCallback(async () => {
    if (recorder.current) {
      if (recorder.current.state !== "inactive") recorder.current.stop();
      return;
    }
    if (busy.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onProblemRef.current("unsupported");
      return;
    }
    busy.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      busy.current = false;
      onProblemRef.current("denied");
      return;
    }
    const mime = MIME_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    // Listen to the loudness so recording ends on its own after the person stops talking.
    let heard = false;
    let ctx: AudioContext | null = null;
    let meter = 0;
    const started = Date.now();
    let lastVoice = started;
    try {
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      meter = window.setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const v of samples) sum += ((v - 128) / 128) ** 2;
        const now = Date.now();
        if (Math.sqrt(sum / samples.length) > SPEECH_LEVEL) {
          heard = true;
          lastVoice = now;
        }
        const quietTooLong = heard ? now - lastVoice > SILENCE_AFTER_SPEECH_MS : now - started > GIVE_UP_WITHOUT_SPEECH_MS;
        if ((quietTooLong || now - started > MAX_RECORDING_MS) && rec.state !== "inactive") rec.stop();
      }, 100);
    } catch {
      heard = true; // no loudness meter here: the person ends the recording with a second tap
    }

    rec.onstop = async () => {
      window.clearInterval(meter);
      for (const track of stream.getTracks()) track.stop();
      void ctx?.close().catch(() => {});
      recorder.current = null;
      if (!alive.current) return;
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (!heard || blob.size < 800) {
        busy.current = false;
        setState("idle");
        onProblemRef.current("silent");
        return;
      }
      setState("working");
      try {
        const form = new FormData();
        form.append("audio", blob, blob.type.includes("mp4") ? "voice.mp4" : "voice.webm");
        form.append("lang", lang);
        const res = await fetch("/api/stt", { method: "POST", body: form });
        if (!res.ok) throw new Error(`stt ${res.status}`);
        const data = (await res.json()) as { text?: string };
        if (!alive.current) return;
        if (data.text) onTextRef.current(data.text);
        else onProblemRef.current("silent");
      } catch {
        if (alive.current) onProblemRef.current("failed");
      } finally {
        busy.current = false;
        if (alive.current) setState("idle");
      }
    };

    recorder.current = rec;
    rec.start();
    setState("listening");
  }, [lang]);

  return { listening: state === "listening", working: state === "working", toggle };
}
