import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import type { Message } from "../../../lib/types";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";
import { Photo } from "../Photo";

/** One chat message. A friend's message also has its time and a report link. */
export function MessageBubble({ message }: { message: Message }) {
  const {
    wide,
    tablet,
    lang,
    text,
    activeCharacter,
    setReportReason,
    setReportMessageId,
    setModal,
  } = useAppContext();
  // Only messages that just arrived glide in; history shows at once when a chat opens.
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
  const time = new Date(message.createdAt).toLocaleTimeString(lang === "en" ? "en-US" : "ko-KR", {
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
      {!mine ? (
        <Photo source={activeCharacter.photo} style={styles.messageAvatar} />
      ) : null}
      <View style={[styles.messageColumn, mine && styles.messageColumnMine]}>
        <View style={[styles.messageBubble, mine ? styles.userBubble : styles.assistantBubble]}>
          <Text style={mine ? styles.userMessageText : styles.messageText}>{message.content}</Text>
        </View>
        <View style={[styles.messageMeta, mine && styles.messageMetaMine]}>
          <Text style={styles.messageTime}>{time}</Text>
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
