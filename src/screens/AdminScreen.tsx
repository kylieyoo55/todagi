import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { colors } from "../../lib/theme";
import { ChoicePill } from "../components/ChoicePill";
import { EmptyState } from "../components/EmptyState";
import { MetricCard } from "../components/MetricCard";
import { PageHeading } from "../components/PageHeading";
import { Photo } from "../components/Photo";
import { Pill } from "../components/Pill";
import { SettingsSection } from "../components/SettingsSection";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

export function AdminScreen() {
  const {
    wide,
    data,
    setScreen,
    characterCatalog,
    characterRowsLoaded,
    characterRowIds,
    seedingCharacters,
    seedCharacters,
    adminGender,
    setAdminGender,
    adminAgeGroup,
    setAdminAgeGroup,
    setEditingCharacterId,
    isAdmin,
    adminStats,
    syncingAdmin,
    runAdminSync,
    text,
  } = useAppContext();
  if (!isAdmin) {
    return (
      <EmptyState
        title={text("admin")}
        body={text("adminOnly")}
        action={text("findFriends")}
        onPress={() => setScreen("home")}
      />
    );
  }
  const adminCharacters = characterCatalog.filter(
    (character) =>
      !character.isPet &&
      character.gender === adminGender &&
      character.ageGroup === adminAgeGroup,
  );
  const adminPets = characterCatalog.filter((character) => character.isPet);
  const missingSeedCount = characterCatalog.filter(
    (character) => !characterRowIds.includes(character.id),
  ).length;
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
      <PageHeading title={text("admin")} subtitle={text("adminSub")} />
      <Text style={styles.adminNotice}>{text("adminVoiceBadge")}</Text>
      <View style={styles.metricsRow}>
        <MetricCard
          label={text("metricAllFriends")}
          value={String(adminStats?.characterCount ?? characterCatalog.length)}
        />
        <MetricCard label={text("metricActiveChats")} value={String(data.relationships.length)} />
        <MetricCard
          label={text("metricReports")}
          value={adminStats ? String(adminStats.reportCount) : "—"}
        />
        <MetricCard
          label={text("metricPaidUsers")}
          value={
            adminStats
              ? `${adminStats.activePro + adminStats.activePlus}`
              : "—"
          }
        />
      </View>
      <SettingsSection title={text("adminSyncTitle")} description={text("adminSyncSub")}>
        <Pill
          label={syncingAdmin ? text("adminSyncing") : text("adminSyncButton")}
          disabled={syncingAdmin}
          onPress={() => void runAdminSync()}
        />
        {adminStats ? (
          <View style={styles.settingsSectionBody}>
            <Text style={styles.muted}>
              {`Pro: ${adminStats.activePro} · Plus: ${adminStats.activePlus} · Reports: ${adminStats.reportCount}`}
            </Text>
            {adminStats.memberStats ? (
              <View style={styles.settingsSectionBody}>
                <Text style={styles.cardTitle}>
                  {`${text("memberDemographics")} (${text("totalMembers")}: ${adminStats.memberStats.totalProfiles})`}
                </Text>
                <Text style={styles.muted}>
                  {`${text("teen")}: ${adminStats.memberStats.ageCounts.teen} · ${text("twenties")}: ${adminStats.memberStats.ageCounts.twenties} · ${text("forties")}: ${adminStats.memberStats.ageCounts.forties} · ${text("unsetLabel")}: ${adminStats.memberStats.ageCounts.unset}`}
                </Text>
                <Text style={styles.muted}>
                  {`${text("genderFemale")}: ${adminStats.memberStats.genderCounts.female} · ${text("genderMale")}: ${adminStats.memberStats.genderCounts.male} · ${text("unsetLabel")}: ${adminStats.memberStats.genderCounts.unset}`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </SettingsSection>
      <SettingsSection title={text("manageFriends")} description={text("manageFriendsSub")}>
        <View style={styles.filterRow}>
          <ChoicePill label={text("menFriends")} active={adminGender === "male"} onPress={() => setAdminGender("male")} />
          <ChoicePill label={text("womenFriends")} active={adminGender === "female"} onPress={() => setAdminGender("female")} />
        </View>
        <View style={styles.filterRow}>
          {([
            ["teen", text("teen")],
            ["twenties", text("twenties")],
            ["forties", text("forties")],
          ] as const).map(([ageGroup, label]) => (
            <ChoicePill
              key={ageGroup}
              label={label}
              active={adminAgeGroup === ageGroup}
              onPress={() => setAdminAgeGroup(ageGroup)}
            />
          ))}
        </View>
        {!characterRowsLoaded ? (
          <ActivityIndicator color={colors.ink} />
        ) : missingSeedCount > 0 ? (
          <View style={styles.settingsSectionBody}>
            <Text style={styles.errorText}>
              {characterRowIds.length === 0
                ? text("noCharacterSeed")
                : `${missingSeedCount}명의 새 캐릭터가 Firestore에 아직 등록되지 않았어요.`}
            </Text>
            <Pill
              label={seedingCharacters ? text("seedingCharacters") : text("seedCharacters")}
              disabled={seedingCharacters}
              onPress={() => void seedCharacters()}
            />
          </View>
        ) : null}
        <View style={styles.adminEditorList}>
          {adminCharacters.map((character) => {
            const existsInDatabase = characterRowIds.includes(character.id);
            return (
              <View key={character.id} style={styles.adminCharacterCard}>
                <View style={styles.adminCharacterSummary}>
                  <Photo source={character.photo} style={styles.adminAvatar} />
                  <View style={styles.flexOne}>
                    <Text style={styles.cardTitle}>
                      {character.name}
                      {character.regionPack !== "kr" ? ` · ${character.regionPack.toUpperCase()}` : ""}
                    </Text>
                    <Text style={styles.muted}>{character.personality}</Text>
                  </View>
                  <Pill
                    label={text("edit")}
                    compact
                    inline
                    variant="outline"
                    disabled={!existsInDatabase}
                    onPress={() => setEditingCharacterId(character.id)}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </SettingsSection>
      <SettingsSection title={text("petTitle")} description={text("petSub")}>
        <View style={styles.adminEditorList}>
          {adminPets.map((character) => {
            const existsInDatabase = characterRowIds.includes(character.id);
            return (
              <View key={character.id} style={styles.adminCharacterCard}>
                <View style={styles.adminCharacterSummary}>
                  <Photo source={character.photo} style={styles.adminAvatar} />
                  <View style={styles.flexOne}>
                    <Text style={styles.cardTitle}>{character.name}</Text>
                    <Text style={styles.muted}>{character.personality}</Text>
                  </View>
                  <Pill
                    label={text("edit")}
                    compact
                    inline
                    variant="outline"
                    disabled={!existsInDatabase}
                    onPress={() => setEditingCharacterId(character.id)}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </SettingsSection>
      <SettingsSection title={text("reportHistory")}>
        <Text style={styles.muted}>{text("reportHistorySub")}</Text>
      </SettingsSection>
      <Footer />
    </ScrollView>
  );
}
