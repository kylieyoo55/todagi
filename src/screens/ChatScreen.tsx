import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Photo } from "../components/Photo";
import { ChatComposer } from "../components/chat/ChatComposer";
import { ChatHeader } from "../components/chat/ChatHeader";
import { MemoryCard } from "../components/chat/MemoryCard";
import { MessageBubble } from "../components/chat/MessageBubble";
import { TypingDots } from "../components/chat/TypingDots";
import { EmptyState } from "../components/EmptyState";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

export function ChatScreen() {
  const {
    wide,
    tablet,
    setScreen,
    isReplying,
    scrollRef,
    activeRelationship,
    activeCharacter,
    isAdmin,
    subscription,
    usage,
    tierLimits,
    text,
  } = useAppContext();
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
  const turnsLeft = Math.max(0, tierLimits.dailyTurnLimit - usage.dailyTurnCount);
  const ttsLimit = tierLimits.ttsDailyCharLimit;
  const ttsLeft = Math.max(0, ttsLimit - usage.dailyTtsChars);
  const ttsPercent = ttsLimit > 0 ? Math.min(100, Math.round((ttsLeft / ttsLimit) * 100)) : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.chatPage, (wide || tablet) && styles.chatPageCard]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
    >
      <ChatHeader />
      {!isAdmin ? (
        <View style={styles.quotaBar}>
          {subscription.tier === "free" ? (
            <>
              <Text style={styles.quotaBarText}>
                {`💬 ${text("dailyTurnsLeft")}: ${turnsLeft} / ${tierLimits.dailyTurnLimit}`}
              </Text>
              <Pressable onPress={() => setScreen("pricing")} style={styles.quotaUpgradeChip}>
                <Text style={styles.quotaUpgradeChipText}>{text("upgrade")}</Text>
              </Pressable>
            </>
          ) : ttsLimit > 0 ? (
            <View style={styles.quotaGaugeWrap}>
              <Text style={styles.quotaBarText}>
                {`🔊 ${text("dailyTtsLeft")}: ${ttsLeft.toLocaleString()} / ${ttsLimit.toLocaleString()}`}
              </Text>
              <View style={styles.quotaTrack}>
                <View style={[styles.quotaFill, { width: `${ttsPercent}%` }]} />
              </View>
            </View>
          ) : (
            <Text style={styles.quotaBarText}>{`✨ ${text("dailyTurnsUnlimited")}`}</Text>
          )}
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messageList}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.aiBanner}>
          <Text style={styles.aiBannerText}>{text("aiNotice")}</Text>
        </View>
        <MemoryCard memory={activeRelationship.memory} />
        {activeRelationship.messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {isReplying ? (
          <View style={[styles.messageRow, styles.assistantMessageRow]}>
            <Photo source={activeCharacter.photo} style={styles.messageAvatar} />
            <View style={[styles.messageBubble, styles.assistantBubble, styles.typingBubble]}>
              <TypingDots />
            </View>
          </View>
        ) : null}
      </ScrollView>
      <ChatComposer />
    </KeyboardAvoidingView>
  );
}
