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
import { LANGUAGE_META } from "../../lib/config";
import {
  firebaseConfigured,
  getReplyAudioSource,
  transcribeAudioWithGoogle,
} from "../../lib/firebase";
import type { TranslationKey } from "../../lib/i18n";
import type { Character, Language } from "../../lib/types";
import type { ScreenName } from "./appTypes";

let microphoneGranted = false;

async function ensureMicrophonePermission() {
  if (microphoneGranted) return true;
  try {
    const current = await getRecordingPermissionsAsync();
    if (current.granted) {
      microphoneGranted = true;
      return true;
    }
  } catch {
    // Fall through and ask.
  }
  const requested = await requestRecordingPermissionsAsync();
  microphoneGranted = requested.granted;
  return requested.granted;
}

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

function isSafariBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /^((?!chrome|android|edg).)*safari/i.test(navigator.userAgent);
}

function getBrowserSpeechRecognition(): (new () => BrowserSpeechRecognition) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  if (isSafariBrowser()) return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not encode audio."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Voice features for admin testing (regular users remain text-only):
 * - Mic button: browser Web Speech API on Chrome/Edge, or Google Gemini STT (gemini-transcribe-1)
 * - Listen button: Google Voice TTS (gemini-3.8-flash-lite-tts) via Cloud Function voiceTts
 */
export function useVoice({
  screen,
  canUseVoice,
  isAdmin,
  ttsDailyCharLimit,
  dailyTtsChars,
  chatLang,
  text,
  setNotice,
  setDraft,
  canStartRecording,
  onRequireUpgrade,
  onTtsUsageUpdate,
}: {
  screen: ScreenName;
  canUseVoice: boolean;
  isAdmin: boolean;
  ttsDailyCharLimit: number;
  dailyTtsChars: number;
  chatLang: Language;
  text: (key: TranslationKey) => string;
  setNotice: (message: string) => void;
  setDraft: Dispatch<SetStateAction<string>>;
  canStartRecording: () => boolean;
  onRequireUpgrade: () => void;
  onTtsUsageUpdate: (nextCharsUsed: number) => void;
}) {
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
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  function toggleBrowserSpeech(SpeechRecognitionCtor: new () => BrowserSpeechRecognition) {
    if (browserSpeechRef.current) {
      browserSpeechRef.current.stop();
      return;
    }
    if (!canStartRecording() || transcribingVoice) return;
    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = LANGUAGE_META[chatLang].bcp47;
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
      if (!firebaseConfigured) throw new Error(text("voiceNotConfigured"));
      const uri = recorder.uri;
      if (!uri) throw new Error(text("recordingMissing"));
      const audioResponse = await fetch(uri);
      if (!audioResponse.ok) throw new Error(text("recordingReadFailed"));
      const blob = await audioResponse.blob();
      if (blob.size === 0) throw new Error(text("recordingEmpty"));
      const mimeType = blob.type && blob.type.startsWith("audio/") ? blob.type : "audio/mp4";
      const audioBase64 = await blobToBase64(blob);
      const transcript = await transcribeAudioWithGoogle({
        audioBase64,
        mimeType,
        language: chatLang,
      });
      setDraft((current) =>
        `${current}${current.trim() ? " " : ""}${transcript}`.slice(0, 1000),
      );
    } catch (error) {
      console.error(error);
      setNotice(text("transcribeFailed"));
    } finally {
      setTranscribingVoice(false);
    }
  }

  async function toggleVoiceInput() {
    if (!canUseVoice) return;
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
    if (!firebaseConfigured) {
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
    if (speakingMessageId === messageId) {
      stopSpeaking();
      return;
    }
    if (!isAdmin && ttsDailyCharLimit <= 0) {
      onRequireUpgrade();
      return;
    }
    const cachedUri = audioCacheRef.current.get(messageId);
    if (!cachedUri && !isAdmin && dailyTtsChars + content.length > ttsDailyCharLimit) {
      setNotice(text("ttsLimitReached"));
      return;
    }
    stopSpeaking();
    setSpeakingMessageId(messageId);
    try {
      let source: { uri: string; headers?: Record<string, string> };
      if (cachedUri) {
        source = { uri: cachedUri };
      } else {
        const fetched = await getReplyAudioSource({
          text: content,
          voiceId: character.voice,
          language: chatLang,
        });
        source = fetched;
        if (Platform.OS === "web") {
          audioCacheRef.current.set(messageId, fetched.uri);
        }
        onTtsUsageUpdate(
          typeof fetched.charsUsed === "number"
            ? fetched.charsUsed
            : dailyTtsChars + content.length,
        );
      }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const player = createAudioPlayer(source);
      playerRef.current = player;
      player.addListener("playbackStatusUpdate", (status) => {
        if (status.didJustFinish && playerRef.current === player) stopSpeaking();
      });
      player.play();
    } catch (error) {
      stopSpeaking();
      const msg = error instanceof Error ? error.message : "";
      if (msg.includes("tts_upgrade_required")) {
        onRequireUpgrade();
      } else if (msg.includes("tts_daily_limit_reached")) {
        setNotice(text("ttsLimitReached"));
      } else {
        showVoiceError(error);
      }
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
      .catch((error: unknown) => showVoiceError(error));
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
