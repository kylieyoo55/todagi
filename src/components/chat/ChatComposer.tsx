import { ActivityIndicator, Platform, Pressable, TextInput, View } from "react-native";
import { colors } from "../../../lib/theme";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";
import { MicIcon } from "../icons/MicIcon";
import { SendIcon } from "../icons/SendIcon";

/**
 * Message input bar.
 * Regular users stay text-only; admin accounts (kylieyoo55@gmail.com) also see
 * the voice-to-text mic button next to the input for testing.
 */
export function ChatComposer() {
  const {
    busy,
    draft,
    setDraft,
    trialExpired,
    canUseVoice,
    recordingVoice,
    transcribingVoice,
    toggleVoiceInput,
    sendMessage,
    text,
  } = useAppContext();
  const sendDisabled = !draft.trim() || busy || trialExpired || recordingVoice || transcribingVoice;
  const micLabel = transcribingVoice
    ? text("transcribingVoice")
    : recordingVoice
      ? text("finishVoiceInput")
      : text("voiceInput");
  return (
    <View style={styles.composer}>
      <View style={[styles.composerShell, recordingVoice && styles.composerShellRecording]}>
        {canUseVoice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={micLabel}
            disabled={transcribingVoice || (trialExpired && !recordingVoice)}
            style={[styles.voiceButton, recordingVoice && styles.voiceButtonRecording]}
            onPress={() => void toggleVoiceInput()}
          >
            {transcribingVoice ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <MicIcon size={24} recording={recordingVoice} />
            )}
          </Pressable>
        ) : null}
        <TextInput
          value={draft}
          onChangeText={(value) => setDraft(value.slice(0, 1000))}
          placeholder={recordingVoice ? text("recordingPrompt") : text("chatInput")}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={1000}
          editable={!trialExpired}
          onSubmitEditing={() => void sendMessage()}
          onKeyPress={(event) => {
            const native = event.nativeEvent as { key: string; shiftKey?: boolean };
            if (Platform.OS === "web" && native.key === "Enter" && !native.shiftKey) {
              (event as unknown as { preventDefault?: () => void }).preventDefault?.();
              if (!sendDisabled) void sendMessage();
            }
          }}
          style={styles.composerInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text("send")}
          disabled={sendDisabled}
          onPress={() => void sendMessage()}
          style={[styles.composerSendButton, sendDisabled && styles.composerSendDisabled]}
        >
          <SendIcon size={19} color={sendDisabled ? "#A8A3B6" : "#FFFFFF"} />
        </Pressable>
      </View>
    </View>
  );
}
