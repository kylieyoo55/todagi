import { ScrollView, Text, View } from "react-native";
import { CharacterCard } from "../components/CharacterCard";
import { EmptyState } from "../components/EmptyState";
import { PageHeading } from "../components/PageHeading";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

/**
 * Admin-only Korean Shih Tzu companion tab.
 * Strictly hidden and inaccessible unless isAdmin === true && lang === "ko".
 */
export function PetScreen() {
  const {
    wide,
    data,
    setScreen,
    busy,
    isAdmin,
    lang,
    petCharacters,
    text,
    startFriend,
  } = useAppContext();

  if (!isAdmin || lang !== "ko") {
    return (
      <EmptyState
        title={text("findFriends")}
        body={text("adminOnly")}
        action={text("findFriends")}
        onPress={() => setScreen("home")}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
      <PageHeading title={text("petTitle")} subtitle={text("petSub")} />
      <Text style={styles.adminNotice}>{text("petAdminHint")}</Text>
      <View style={[styles.characterGrid, wide && styles.characterGridWide]}>
        {petCharacters.map((character, index) => {
          const relationship = data.relationships.find(
            (item) => item.characterId === character.id,
          );
          const active = relationship?.status === "confirmed";
          return (
            <CharacterCard
              key={character.id}
              character={character}
              wide={wide}
              priority={index < 4}
              active={active}
              isContinuing={!!relationship}
              busy={busy}
              locked={false}
              onStart={() => startFriend(character)}
              chatLabel={text(busy ? "startingChat" : relationship ? "continueChat" : "chatNow")}
              myFriendLabel={text("petTab")}
            />
          );
        })}
      </View>
      <Footer />
    </ScrollView>
  );
}
