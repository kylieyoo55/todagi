import { ScrollView, Text, View } from "react-native";
import type { TranslationKey } from "../../lib/i18n";
import type { RegionFilter } from "../../lib/types";
import { CharacterCard } from "../components/CharacterCard";
import { ChoicePill } from "../components/ChoicePill";
import { Photo } from "../components/Photo";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

const REGION_OPTIONS: Array<[RegionFilter, TranslationKey]> = [
  ["all", "regionAll"],
  ["kr", "regionKr"],
  ["jp", "regionJp"],
  ["zh", "regionZh"],
  ["id", "regionId"],
  ["es", "regionEs"],
];

export function HomeScreen() {
  const {
    wide,
    data,
    setScreen,
    busy,
    authUser,
    isAdmin,
    confirmedFriendCount,
    scrollRef,
    characters,
    text,
    patchPreferences,
    startFriend,
  } = useAppContext();
  return (
    <ScrollView ref={scrollRef} contentContainerStyle={[styles.main, wide && styles.mainWide]}>
      {!wide ? (
        <View style={styles.promo}>
          <Text style={styles.promoIcon}>◷</Text>
          <View style={styles.flexOne}>
            <Text style={styles.promoTitle}>{text("heroBadge")}</Text>
            <Text style={styles.promoSub}>{text("heroSub")}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.hero}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>♡  {text("heroBadge")}</Text>
          </View>
          <Text style={[styles.heroTitle, !wide && styles.heroTitleMobile]}>{text("heroTitle")}</Text>
          <Text style={styles.heroSub}>{text("heroSub")}</Text>
          <View style={styles.heroActions}>
            <Pill label={authUser ? text("myFriends") : text("login")} inline variant="light" onPress={() => setScreen(authUser ? "friends" : "auth")} />
          </View>
          <View style={styles.heroFaces}>
            {characters.slice(0, 5).map((character, index) => (
              <Photo
                key={character.id}
                source={character.photo}
                style={[styles.heroFace, index % 2 === 0 && styles.heroFaceRaised]}
              />
            ))}
          </View>
        </View>
      )}
      {!wide ? (
        <View style={styles.mobileHero}>
          <Text style={styles.heroBadgeText}>♡  {text("heroBadge")}</Text>
          <Text style={[styles.heroTitle, styles.heroTitleMobile]}>{text("heroTitle")}</Text>
          <Pill
            label={text("myFriends")}
            variant="light"
            onPress={() => setScreen("friends")}
          />
        </View>
      ) : null}
      <View style={[styles.friendsSection, wide && styles.friendsSectionWide]}>
        <Text style={styles.sectionTitle}>{text("friendsTitle")}</Text>
        <Text style={[styles.sectionSub, styles.friendsSectionSub]}>{text("friendsSub")}</Text>
        <View style={styles.filterRow}>
          {REGION_OPTIONS.map(([value, labelKey]) => (
            <ChoicePill
              key={value}
              label={text(labelKey)}
              active={data.preferences.regionFilter === value}
              onPress={() => patchPreferences({ regionFilter: value })}
            />
          ))}
        </View>
        {isAdmin ? <Text style={styles.adminNotice}>{text("adminNoLimits")}</Text> : null}
        <View style={[styles.characterGrid, wide && styles.characterGridWide]}>
          {characters.map((character, index) => {
            const relationship = data.relationships.find(
              (item) => item.characterId === character.id,
            );
            const active = relationship?.status === "confirmed";
            const locked = !isAdmin && confirmedFriendCount >= 2 && !active;
            return (
              <CharacterCard
                key={character.id}
                character={character}
                wide={wide}
                priority={index < 4}
                active={active}
                isContinuing={!!relationship}
                busy={busy}
                locked={locked}
                onStart={() => startFriend(character)}
                chatLabel={text(locked ? "friendBoxFull" : busy ? "startingChat" : relationship ? "continueChat" : "chatNow")}
                myFriendLabel={text("myFriends")}
              />
            );
          })}
        </View>
      </View>
      <View style={styles.howSection}>
        <Text style={styles.sectionTitle}>{text("howTitle")}</Text>
        <View style={styles.stepsRow}>
          {(["explore", "trial", "besties"] as const).map((key, index) => (
            <View key={key} style={styles.stepCard}>
              <Text style={styles.stepNumber}>0{index + 1}</Text>
              <Text style={styles.cardTitle}>{text(key)}</Text>
              <Text style={styles.bodyText}>{text(`${key}Sub` as TranslationKey)}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer />
    </ScrollView>
  );
}
