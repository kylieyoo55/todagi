import {
  type AudioPlayer,
  createAudioPlayer,
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import type { TranslationKey } from "../../lib/i18n";
import { getReplyAudioSource, supabase } from "../../lib/supabase";
import type { Character, Language } from "../../lib/types";
import type { ScreenName } from "./appTypes";

/** Remembered for the rest of the session once the microphone is allowed. */
let microphoneGranted = false;

/**
 * Asks for the microphone only when it has not been allowed yet.
 * On web, requestRecordingPermissionsAsync opens the microphone every time it is
 * called, which made the browser show its permission prompt on every recording.
 * Checking the current permission first (no prompt) avoids that.
 */
async function ensureMicrophonePermission() {
  if (microphoneGranted) return true;
  try {
    const current = await getRecordingPermissionsAsync();
    if (current.granted) {
      microphoneGranted = true;
      return true;
    }
  } catch {
    // Some browsers cannot report the permission state; fall through and ask.
  }
  const requested = await requestRecordingPermissionsAsync();
  microphoneGranted = requested.granted;
  return requested.granted;
}

/** The part of the browser's Web Speech API (SpeechRecognition) that this file uses. */
type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/**
 * Safari (including iPhone and iPad) has an unreliable Web Speech implementation,
 * so it keeps using the ElevenLabs recording path, which works there.
 */
function isSafariBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /^((?!chrome|android|edg).)*safari/i.test(navigator.userAgent);
}

/**
 * Returns the browser's free speech recognizer when this is the web app and the
 * browser supports it (Chrome, Edge). Returns null otherwise.
 */
function getBrowserSpeechRecognition(): (new () => BrowserSpeechRecognition) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  if (isSafariBrowser()) return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Voice features of the chat:
 * - the mic records speech and types the transcript into the message box.
 *   On the web it uses the browser's built-in speech recognition (free, no API key).
 *   Other platforms fall back to ElevenLabs Scribe through the voice-stt function.
 * - the listen button reads a friend's reply aloud (ElevenLabs voices)
 */
export function useVoice({
  screen,
  guestId,
  lang,
  text,
  setNotice,
  setDraft,
  canStartRecording,
}: {
  screen: ScreenName;
  guestId: string;
  lang: Language;
  text: (key: TranslationKey) => string;
  setNotice: (message: string) => void;
  setDraft: Dispatch<SetStateAction<string>>;
  canStartRecording: () => boolean;
}) {
  /** Users see only a friendly message; the technical error goes to the console. */
  const showVoiceError = (error: unknown) => {
    console.error(error);
    setNotice(text("voiceNotConfigured"));
  };
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const playerRef = useRef<AudioPlayer | null>(null);
  const browserSpeechRef = useRef<BrowserSpeechRecognition | null>(null);

  /** Web only: the browser transcribes speech itself, so nothing is uploaded. */
  function toggleBrowserSpeech(SpeechRecognitionCtor: new () => BrowserSpeechRecognition) {
    if (browserSpeechRef.current) {
      browserSpeechRef.current.stop();
      return;
    }
    if (!canStartRecording() || transcribingVoice) return;
    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = lang === "ko" ? "ko-KR" : "en-US";
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
        if (!transcript) return;
        setDraft((current) =>
          `${current}${current.trim() ? " " : ""}${transcript}`.slice(0, 1000),
        );
      };
      recognition.onerror = (event) => {
        // "no-speech" and "aborted" just mean nothing was said or it was cancelled.
        if (event.error === "no-speech" || event.error === "aborted") return;
        console.error(event.error);
        setNotice(
          event.error === "not-allowed" || event.error === "service-not-allowed"
            ? text("microphonePermissionDenied")
            : text("transcribeFailed"),
        );
      };
      recognition.onend = () => {
        browserSpeechRef.current = null;
        setRecordingVoice(false);
      };
      browserSpeechRef.current = recognition;
      setRecordingVoice(true);
      recognition.start();
    } catch (error) {
      browserSpeechRef.current = null;
      setRecordingVoice(false);
      console.error(error);
      setNotice(text("transcribeFailed"));
    }
  }

  async function finishVoiceRecording() {
    if (!recorder.isRecording) return;
    if (voiceTimerRef.current) clearTimeout(voiceTimerRef.current);
    voiceTimerRef.current = null;
    setRecordingVoice(false);
    setTranscribingVoice(true);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!supabase) throw new Error(text("voiceNotConfigured"));
      const uri = recorder.uri;
      if (!uri) throw new Error(text("recordingMissing"));
      const formData = new FormData();
      if (Platform.OS === "web") {
        const audioResponse = await fetch(uri);
        if (!audioResponse.ok) throw new Error(text("recordingReadFailed"));
        const audio = await audioResponse.blob();
        if (audio.size === 0) throw new Error(text("recordingEmpty"));
        formData.append("audio", audio, "recording.webm");
      } else {
        // React Native's FormData uploads local files from a { uri, name, type } object.
        formData.append("audio", {
          uri,
          name: "recording.m4a",
          type: "audio/m4a",
        } as unknown as Blob);
      }
      formData.append("guestId", guestId);
      formData.append("language", lang);
      const { data: result, error } = await supabase.functions.invoke<{ text?: string }>(
        "voice-stt",
        { body: formData },
      );
      if (error) throw error;
      if (typeof result?.text !== "string" || !result.text.trim()) {
        throw new Error(text("transcribeFailed"));
      }
      setDraft((current) =>
        `${current}${current.trim() ? " " : ""}${result.text}`.slice(0, 1000),
      );
    } catch (error) {
      console.error(error);
      setNotice(text("transcribeFailed"));
    } finally {
      setTranscribingVoice(false);
    }
  }

  async function toggleVoiceInput() {
    const browserSpeech = getBrowserSpeechRecognition();
    if (browserSpeech) {
      toggleBrowserSpeech(browserSpeech);
      return;
    }
    if (recorder.isRecording) {
      await finishVoiceRecording();
      return;
    }
    if (!canStartRecording() || transcribingVoice) return;
    if (!supabase) {
      setNotice(text("voiceNotConfigured"));
      return;
    }
    try {
      if (!(await ensureMicrophonePermission())) {
        setNotice(text("microphonePermissionDenied"));
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingVoice(true);
      voiceTimerRef.current = setTimeout(() => {
        void finishVoiceRecording();
      }, 30_000);
    } catch (error) {
      showVoiceError(error);
    }
  }

  function stopSpeaking() {
    playerRef.current?.remove();
    playerRef.current = null;
    setSpeakingMessageId(null);
  }

  async function speakReply(messageId: string, content: string, character: Character) {
    // Tapping the message that is playing stops it.
    if (speakingMessageId === messageId) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    setSpeakingMessageId(messageId);
    try {
      const source = await getReplyAudioSource({
        text: content,
        voiceId: character.voice,
        guestId,
      });
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const player = createAudioPlayer(source);
      playerRef.current = player;
      player.addListener("playbackStatusUpdate", (status) => {
        if (status.didJustFinish && playerRef.current === player) stopSpeaking();
      });
      player.play();
    } catch (error) {
      stopSpeaking();
      showVoiceError(error);
    }
  }

  useEffect(() => {
    if (screen !== "chat") {
      stopSpeaking();
      browserSpeechRef.current?.abort();
    }
  }, [screen]);

  useEffect(() => {
    if (screen === "chat" || !recorder.isRecording) return;
    if (voiceTimerRef.current) clearTimeout(voiceTimerRef.current);
    voiceTimerRef.current = null;
    setRecordingVoice(false);
    void recorder
      .stop()
      .then(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }))
      .catch((error: unknown) =>
        showVoiceError(error),
      );
  }, [recorder, screen]);

  return {
    recordingVoice,
    transcribingVoice,
    speakingMessageId,
    toggleVoiceInput,
    speakReply,
    stopSpeaking,
  };
}
