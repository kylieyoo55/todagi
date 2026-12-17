import { Pressable, Text, View } from "react-native";
import { Photo } from "../Photo";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";

/** Top bar of the chat: back button, friend photo and name, trial timer, menu. */
export function ChatHeader() {
  const { setScreen, text, isAdmin, activeRelationship, activeCharacter, remainingSeconds, leaveFriend } =
    useAppContext();
  if (!activeRelationship || !activeCharacter) return null;
  const minutes = Math.floor(remainingSeconds / 60).toString().padStart(2, "0");
  const seconds = (remainingSeconds % 60).toString().padStart(2, "0");
  return (
    <View style={styles.chatHeader}>
      <Pressable onPress={() => setScreen("friends")} style={styles.backButton} accessibilityLabel={text("back")}>
        <Text style={styles.backGlyph}>‹</Text>
      </Pressable>
      <View>
        <Photo source={activeCharacter.photo} style={styles.chatAvatar} />
        <View style={styles.onlineDot} />
      </View>
      <View style={styles.flexOne}>
        <Text style={styles.chatName} numberOfLines={1}>
          {activeCharacter.name}
        </Text>
        <Text style={styles.chatPersonality} numberOfLines={1}>
          {activeCharacter.personality}
        </Text>
      </View>
      {activeRelationship.status === "trial" && !isAdmin ? (
        <View style={styles.timerBadge}>
          <Text style={styles.timerBadgeText}>{`⏱ ${minutes}:${seconds}`}</Text>
        </View>
      ) : null}
      <Pressable onPress={() => leaveFriend(activeRelationship)} style={styles.menuButton}>
        <Text style={styles.menuGlyph}>···</Text>
      </Pressable>
    </View>
  );
}
