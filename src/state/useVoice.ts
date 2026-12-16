import {
  type AudioPlayer,
  createAudioPlayer,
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

/**
 * Voice features of the chat:
 * - the mic records speech and types the transcript into the message box (ElevenLabs Scribe)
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
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const playerRef = useRef<AudioPlayer | null>(null);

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
      setNotice(text("voiceTranscribed"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : text("error"));
    } finally {
      setTranscribingVoice(false);
    }
  }

  async function toggleVoiceInput() {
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
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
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
      setNotice(error instanceof Error ? error.message : text("error"));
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
      setNotice(error instanceof Error ? error.message : text("error"));
    }
  }

  useEffect(() => {
    if (screen !== "chat") stopSpeaking();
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
        setNotice(error instanceof Error ? error.message : text("error")),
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
