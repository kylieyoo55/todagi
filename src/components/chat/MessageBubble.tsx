import { Image, Pressable, Text, View } from "react-native";
import type { Message } from "../../../lib/types";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";
import { ListenIcon } from "../icons/ListenIcon";

/** One chat message. A friend's message also has its time, a listen button and a report link. */
export function MessageBubble({ message }: { message: Message }) {
  const {
    wide,
    tablet,
    lang,
    text,
    activeCharacter,
    speakingMessageId,
    speakReply,
    setReportReason,
    setReportMessageId,
    setModal,
  } = useAppContext();
  if (!activeCharacter) return null;
  const mine = message.role === "user";
  const time = new Date(message.createdAt).toLocaleTimeString(lang === "en" ? "en-US" : "ko-KR", {
    hour: "numeric",
    minute: "2-digit",
  });
  const playing = speakingMessageId === message.id;
  return (
    <View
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
          <Text style={styles.messageTime}>{time}</Text>
          {!mine ? (
            <>
              <Pressable
                accessibilityLabel={text("playVoice")}
                onPress={() => void speakReply(message.id, message.content, activeCharacter)}
                style={[styles.messageChip, playing && styles.messageChipActive]}
              >
                <ListenIcon size={16} playing={playing} />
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
}
