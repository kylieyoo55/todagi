import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import { LANGUAGE_META } from "../../../lib/config";
import type { Message } from "../../../lib/types";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";
import { ListenIcon } from "../icons/ListenIcon";
import { Photo } from "../Photo";

/**
 * One chat message.
 * Assistant messages optionally show a translation hint below the text and,
 * for admin accounts (kylieyoo55@gmail.com), a Google Voice TTS Listen button.
 */
export function MessageBubble({ message }: { message: Message }) {
  const {
    wide,
    tablet,
    lang,
    text,
    canUseVoice,
    speakingMessageId,
    speakReply,
    activeCharacter,
    setReportReason,
    setReportMessageId,
    setModal,
  } = useAppContext();
  const isNew = useRef(Date.now() - message.createdAt < 3000).current;
  const progress = useRef(new Animated.Value(isNew ? 0 : 1)).current;
  useEffect(() => {
    if (!isNew) return;
    Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [isNew, progress]);
  if (!activeCharacter) return null;
  const mine = message.role === "user";
  const isSpeaking = speakingMessageId === message.id;
  const time = new Date(message.createdAt).toLocaleTimeString(LANGUAGE_META[lang].bcp47, {
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <Animated.View
      style={[
        styles.messageRow,
        (wide || tablet) && styles.messageRowWide,
        mine ? styles.userMessageRow : styles.assistantMessageRow,
        {
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
          ],
        },
      ]}
    >
      {!mine ? <Photo source={activeCharacter.photo} style={styles.messageAvatar} /> : null}
      <View style={[styles.messageColumn, mine && styles.messageColumnMine]}>
        <View style={[styles.messageBubble, mine ? styles.userBubble : styles.assistantBubble]}>
          <Text style={mine ? styles.userMessageText : styles.messageText}>{message.content}</Text>
          {!mine && message.hint ? (
            <View style={styles.messageHintWrap}>
              <Text style={styles.messageHintText}>{message.hint}</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.messageMeta, mine && styles.messageMetaMine]}>
          <Text style={styles.messageTime}>{time}</Text>
          {!mine && canUseVoice ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={text(isSpeaking ? "stopVoice" : "playVoice")}
              onPress={() => void speakReply(message.id, message.content, activeCharacter)}
              style={[styles.messageChip, isSpeaking && styles.messageChipActive]}
            >
              <ListenIcon size={13} playing={isSpeaking} />
              <Text style={styles.messageChipText}>
                {text(isSpeaking ? "stopVoice" : "playVoice")}
              </Text>
            </Pressable>
          ) : null}
          {!mine ? (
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
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
}
