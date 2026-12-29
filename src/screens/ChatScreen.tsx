import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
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
  const { wide, tablet, setScreen, isReplying, scrollRef, activeRelationship, activeCharacter, text } = useAppContext();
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
  return (
    <KeyboardAvoidingView
      style={[styles.chatPage, (wide || tablet) && styles.chatPageCard]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
    >
      <ChatHeader />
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
