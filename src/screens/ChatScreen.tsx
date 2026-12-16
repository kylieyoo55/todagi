import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { colors } from "../../lib/theme";
import { EmptyState } from "../components/EmptyState";
import { useAppContext } from "../state/AppContext";
import { ListenIcon } from "../components/icons/ListenIcon";
import { MicIcon } from "../components/icons/MicIcon";
import { SendIcon } from "../components/icons/SendIcon";
import { styles } from "../styles";

export function ChatScreen() {
  const {
    wide,
    tablet,
    lang,
    setScreen,
    setModal,
    busy,
    recordingVoice,
    transcribingVoice,
    draft,
    setDraft,
    isAdmin,
    setReportReason,
    setReportMessageId,
    scrollRef,
    speakingMessageId,
    activeRelationship,
    activeCharacter,
    remainingSeconds,
    trialExpired,
    text,
    leaveFriend,
    toggleVoiceInput,
    speakReply,
    sendMessage,
  } = useAppContext();
  // Hooks must run before any early return.
  const [showMemory, setShowMemory] = useState(false);
  if (!activeRelationship || !activeCharacter) {
    return (
      <EmptyState
        title={text("myFriends")}
        body={text("chatNotFound")}
        action={text("findFriends")}
        onPress={() => setScreen("home")}
      />
    );
  }
  const sendDisabled = !draft.trim() || busy || trialExpired || recordingVoice || transcribingVoice;
  const timeLabel = (ms: number) =>
    new Date(ms).toLocaleTimeString(lang === "en" ? "en-US" : "ko-KR", { hour: "numeric", minute: "2-digit" });
  return (
    <KeyboardAvoidingView
      style={[styles.chatPage, (wide || tablet) && styles.chatPageCard]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
    >
      <View style={styles.chatHeader}>
        <Pressable onPress={() => setScreen("friends")} style={styles.backButton} accessibilityLabel={text("back")}>
          <Text style={styles.backGlyph}>‹</Text>
        </Pressable>
        <View>
          <Image source={activeCharacter.photo} style={styles.chatAvatar} />
          <View style={styles.onlineDot} />
        </View>
        <View style={styles.flexOne}>
          <Text style={styles.chatName} numberOfLines={1}>{activeCharacter.name}</Text>
          <Text style={styles.chatPersonality} numberOfLines={1}>{activeCharacter.personality}</Text>
        </View>
        {activeRelationship.status === "trial" && !isAdmin ? (
          <View style={styles.timerBadge}>
            <Text style={styles.timerBadgeText}>
              {`⏱ ${Math.floor(remainingSeconds / 60).toString().padStart(2, "0")}:${(remainingSeconds % 60).toString().padStart(2, "0")}`}
            </Text>
          </View>
        ) : null}
        <Pressable onPress={() => leaveFriend(activeRelationship)} style={styles.menuButton}>
          <Text style={styles.menuGlyph}>···</Text>
        </Pressable>
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messageList}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.aiBanner}>
          <Text style={styles.aiBannerText}>{text("aiNotice")}</Text>
        </View>
        {activeRelationship.memory ? (
          <Pressable onPress={() => setShowMemory((value) => !value)} style={styles.memoryCard}>
            <Text style={styles.memoryCardTitle}>
              {showMemory ? text("memoryChipHide") : text("memoryChip")}
            </Text>
            {showMemory ? <Text style={styles.memoryCardBody}>{activeRelationship.memory}</Text> : null}
          </Pressable>
        ) : null}
        {activeRelationship.messages.map((message) => {
          const mine = message.role === "user";
          return (
            <View
              key={message.id}
              style={[
                styles.messageRow,
                (wide || tablet) && styles.messageRowWide,
                mine ? styles.userMessageRow : styles.assistantMessageRow,
              ]}
            >
              {!mine ? <Image source={activeCharacter.photo} style={styles.messageAvatar} /> : null}
              <View style={[styles.messageColumn, mine && styles.messageColumnMine]}>
                <View style={[styles.messageBubble, mine ? styles.userBubble : styles.assistantBubble]}>
                  <Text style={mine ? styles.userMessageText : styles.messageText}>{message.content}</Text>
                </View>
                <View style={[styles.messageMeta, mine && styles.messageMetaMine]}>
                  <Text style={styles.messageTime}>{timeLabel(message.createdAt)}</Text>
                  {!mine ? (
                    <>
                      <Pressable
                        accessibilityLabel={text("playVoice")}
                        onPress={() => void speakReply(message.id, message.content, activeCharacter)}
                        style={[styles.messageChip, speakingMessageId === message.id && styles.messageChipActive]}
                      >
                        <ListenIcon size={16} playing={speakingMessageId === message.id} />
                        <Text style={styles.messageChipText}>{text("playVoice")}</Text>
                      </Pressable>
                      <Pressable
                        disabled={message.reported}
                        onPress={() => {
                          setReportReason("inappropriate");
                          setReportMessageId(message.id);
                          setModal("report");
                        }}
                        style={styles.messageChipQuiet}
                      >
                        <Text style={styles.messageChipQuietText}>
                          {message.reported ? text("reported") : text("report")}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
        {busy ? (
          <View style={[styles.messageRow, styles.assistantMessageRow]}>
            <Image source={activeCharacter.photo} style={styles.messageAvatar} />
            <View style={[styles.messageBubble, styles.assistantBubble, styles.typingBubble]}>
              <View style={[styles.typingDot, { opacity: 0.4 }]} />
              <View style={[styles.typingDot, { opacity: 0.7 }]} />
              <View style={styles.typingDot} />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.composer}>
        <View style={[styles.composerShell, recordingVoice && styles.composerShellRecording]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              transcribingVoice
                ? text("transcribingVoice")
                : recordingVoice
                  ? text("finishVoiceInput")
                  : text("voiceInput")
            }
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
    </KeyboardAvoidingView>
  );
}
