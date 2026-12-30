import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import type { TranslationKey } from "../../lib/i18n";
import type { PreferredAgeGroup, PreferredGender, RegionFilter } from "../../lib/types";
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
  ["en", "regionEn"],
  ["jp", "regionJp"],
  ["zh", "regionZh"],
  ["id", "regionId"],
  ["es", "regionEs"],
];

const GENDER_FILTER_OPTIONS: Array<[PreferredGender, TranslationKey]> = [
  ["any", "anyGenderShort"],
  ["female", "womenFriends"],
  ["male", "menFriends"],
];

const AGE_FILTER_OPTIONS: Array<[PreferredAgeGroup, TranslationKey]> = [
  ["any", "anyAge"],
  ["teen", "teen"],
  ["twenties", "twenties"],
  ["forties", "forties"],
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
    customFriends,
    tierLimits,
    openCreateCustomFriend,
    openEditCustomFriend,
    text,
    patchPreferences,
    startFriend,
  } = useAppContext();
  const [showFilters, setShowFilters] = useState(false);

  const activeGenderLabel =
    data.preferences.gender === "female"
      ? text("womenFriends")
      : data.preferences.gender === "male"
        ? text("menFriends")
        : text("anyGenderShort");
  const activeAgeLabel =
    data.preferences.ageGroup === "teen"
      ? text("teen")
      : data.preferences.ageGroup === "twenties"
        ? text("twenties")
        : data.preferences.ageGroup === "forties"
          ? text("forties")
          : text("anyAge");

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
          {characters.length > 0 ? (
            <View style={styles.heroFaces}>
              {characters.slice(0, 5).map((character, index) => (
                <Photo
                  key={character.id}
                  source={character.photo}
                  style={[styles.heroFace, index % 2 === 0 && styles.heroFaceRaised]}
                />
              ))}
            </View>
          ) : null}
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
        <View style={styles.activeFilterBar}>
          <Text style={styles.activeFilterText}>
            {`${activeGenderLabel} · ${activeAgeLabel}`}
          </Text>
          <ChoicePill
            label={text(showFilters ? "hideFilter" : "changeFilter")}
            active={showFilters}
            onPress={() => setShowFilters((current) => !current)}
          />
        </View>
        {showFilters ? (
          <View style={styles.filterDrawer}>
            <View style={styles.filterRowCompact}>
              {GENDER_FILTER_OPTIONS.map(([value, labelKey]) => (
                <ChoicePill
                  key={value}
                  label={text(labelKey)}
                  active={data.preferences.gender === value}
                  onPress={() => patchPreferences({ gender: value })}
                />
              ))}
            </View>
            <View style={styles.filterRowCompact}>
              {AGE_FILTER_OPTIONS.map(([value, labelKey]) => (
                <ChoicePill
                  key={value}
                  label={text(labelKey)}
                  active={data.preferences.ageGroup === value}
                  onPress={() => patchPreferences({ ageGroup: value })}
                />
              ))}
            </View>
          </View>
        ) : null}
        {isAdmin ? <Text style={styles.adminNotice}>{text("adminNoLimits")}</Text> : null}
        {characters.length === 0 ? (
          <View style={styles.emptyFilterCard}>
            <Text style={styles.cardTitle}>{text("noMatchingFriendsTitle")}</Text>
            <Text style={styles.emptyFilterSub}>{text("noMatchingFriendsSub")}</Text>
            <View style={styles.filterRowCompact}>
              {data.preferences.ageGroup !== "any" ? (
                <ChoicePill
                  label={text("showAnyAge")}
                  active={false}
                  onPress={() => patchPreferences({ ageGroup: "any" })}
                />
              ) : null}
              {data.preferences.gender !== "any" ? (
                <ChoicePill
                  label={text("showAllGenders")}
                  active={false}
                  onPress={() => patchPreferences({ gender: "any" })}
                />
              ) : null}
              {data.preferences.regionFilter !== "all" ? (
                <ChoicePill
                  label={text("showAllRegions")}
                  active={false}
                  onPress={() => patchPreferences({ regionFilter: "all" })}
                />
              ) : null}
            </View>
          </View>
        ) : (
          <View style={[styles.characterGrid, wide && styles.characterGridWide]}>
            {characters.map((character, index) => {
              const relationship = data.relationships.find(
                (item) => item.characterId === character.id,
              );
            const active = relationship?.status === "confirmed";
            const locked = !isAdmin && confirmedFriendCount >= tierLimits.maxActiveFriends && !active;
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
        )}
      </View>
      <View style={[styles.friendsSection, wide && styles.friendsSectionWide]}>
        <View style={styles.customHeaderRow}>
          <Text style={styles.sectionTitleSmall}>{`✨ ${text("myCustomFriends")}`}</Text>
          <Pill
            label={`+ ${text("createCustomFriend")}`}
            compact
            inline
            variant="continuing"
            onPress={openCreateCustomFriend}
          />
        </View>
        {customFriends.length > 0 ? (
          <View style={[styles.characterGrid, wide && styles.characterGridWide]}>
            {customFriends.map((character, index) => {
              const relationship = data.relationships.find(
                (item) => item.characterId === character.id,
              );
              const active = relationship?.status === "confirmed";
              return (
                <View key={character.id} style={wide ? styles.customCardWrapWide : styles.customCardWrap}>
                  <CharacterCard
                    character={character}
                    wide={wide}
                    priority={index < 2}
                    active={active}
                    isContinuing={!!relationship}
                    busy={busy}
                    locked={false}
                    onStart={() => startFriend(character)}
                    chatLabel={text(busy ? "startingChat" : relationship ? "continueChat" : "chatNow")}
                    myFriendLabel={text("myCustomFriends")}
                  />
                  <Pill
                    label={text("edit")}
                    compact
                    variant="outline"
                    onPress={() => openEditCustomFriend(character)}
                  />
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.muted}>{text("customFriendPreviewNote")}</Text>
        )}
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
