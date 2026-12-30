import { Pressable, ScrollView, Text, View } from "react-native";
import { Photo } from "../components/Photo";
import { EmptyState } from "../components/EmptyState";
import { PageHeading } from "../components/PageHeading";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

export function FriendsScreen() {
  const {
    wide,
    data,
    setScreen,
    displayCharacterCatalog,
    setActiveRelationshipId,
    isAdmin,
    tierLimits,
    openCreateCustomFriend,
    lang,
    text,
    leaveFriend,
  } = useAppContext();
  const confirmedRelationships = data.relationships.filter((relationship) => {
    if (relationship.status !== "confirmed") return false;
    const character = displayCharacterCatalog.find((item) => item.id === relationship.characterId);
    if (!character) return false;
    if (character.adminOnly && !isAdmin) return false;
    if (character.isPet && (!isAdmin || lang !== "ko")) return false;
    return true;
  });
  if (confirmedRelationships.length === 0) {
    return (
      <EmptyState
        title={text("myFriends")}
        body={text("noFriendsYet")}
        action={text("findFriends")}
        onPress={() => setScreen("home")}
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
      <PageHeading
        title={text("myFriends")}
        subtitle={`${text("activeFriends")} ${confirmedRelationships.length} / ${isAdmin || tierLimits.maxActiveFriends >= 100 ? "∞" : tierLimits.maxActiveFriends}`}
      />
      <View style={styles.friendsTopAction}>
        <Pill
          label={`+ ${text("createCustomFriend")}`}
          compact
          inline
          variant="continuing"
          onPress={openCreateCustomFriend}
        />
      </View>
      <View style={[styles.characterGrid, wide && styles.characterGridWide]}>
        {confirmedRelationships.map((relationship) => {
          const character = displayCharacterCatalog.find((item) => item.id === relationship.characterId);
          if (!character) return null;
          const lastMessage = relationship.messages[relationship.messages.length - 1];
          return (
            <View key={relationship.id} style={styles.friendCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${character.name}, ${text("continueChat")}`}
                onPress={() => {
                  setActiveRelationshipId(relationship.id);
                  setScreen("chat");
                }}
              >
                <Photo source={character.photo} style={styles.friendCardImage} />
              </Pressable>
              <View style={styles.friendCardInfo}>
                <Text style={styles.cardTitle}>{character.name}</Text>
                <Text style={styles.bodyText}>{text("besties")}</Text>
                <Text numberOfLines={1} style={styles.muted}>{lastMessage?.content ?? ""}</Text>
                <View style={styles.friendCardActions}>
                  <Pill label={text("continueChat")} compact inline onPress={() => {
                    setActiveRelationshipId(relationship.id);
                    setScreen("chat");
                  }} variant="continuing" />
                  <Pill
                    label={text("removeFriend")}
                    compact
                    inline
                    variant="outline"
                    onPress={() => leaveFriend(relationship)}
                  />
                </View>
              </View>
            </View>
          );
        })}
      </View>
      <Footer />
    </ScrollView>
  );
}
