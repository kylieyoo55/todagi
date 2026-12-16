import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { TranslationKey } from "../../lib/i18n";
import type { AgeGroup } from "../../lib/types";
import { ChoicePill } from "../components/ChoicePill";
import { PageHeading } from "../components/PageHeading";
import { Pill } from "../components/Pill";
import { SettingsSection } from "../components/SettingsSection";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

export function SettingsScreen() {
  const {
    wide,
    data,
    setScreen,
    displayCharacterCatalog,
    authUser,
    lang,
    text,
    patchPreferences,
    savePreferences,
    updateRelationship,
    logOut,
  } = useAppContext();
  const ageOptions: Array<[AgeGroup, TranslationKey]> = [
    ["teen", "teen"],
    ["twenties", "twenties"],
    ["forties", "forties"],
  ];
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
      <PageHeading title={text("settings")} />
      <SettingsSection title={text("account")}>
        <Text style={styles.bodyText}>{authUser?.email ?? text("guest")}</Text>
        <Text style={styles.muted}>{authUser ? "" : text("loginHint")}</Text>
        <Pill
          label={authUser ? text("logout") : text("login")}
          variant="outline"
          onPress={() => (authUser ? void logOut() : setScreen("auth"))}
        />
      </SettingsSection>
      <SettingsSection title={text("nickname")}>
        <TextInput
          value={data.preferences.nickname}
          maxLength={30}
          onChangeText={(nickname) => patchPreferences({ nickname })}
          placeholder={text("nickname")}
          style={styles.field}
        />
        <Pill label={text("save")} compact onPress={() => void savePreferences()} />
      </SettingsSection>
      <SettingsSection title={text("settingsAge")} description={text("settingsAgeSub")}>
        <View style={styles.filterRow}>
          {ageOptions.map(([value, label]) => (
            <ChoicePill
              key={value}
              label={text(label)}
              active={data.preferences.ageGroup === value}
              onPress={() => patchPreferences({ ageGroup: value })}
            />
          ))}
        </View>
      </SettingsSection>
      <SettingsSection title={text("language")}>
        <View style={styles.filterRow}>
          <ChoicePill label="한국어" active={lang === "ko"} onPress={() => patchPreferences({ language: "ko" })} />
          <ChoicePill label="English" active={lang === "en"} onPress={() => patchPreferences({ language: "en" })} />
        </View>
      </SettingsSection>
      <SettingsSection title={text("sound")}>
        <Pressable style={styles.switchRow} onPress={() => patchPreferences({ autoVoice: !data.preferences.autoVoice })}>
          <Text style={styles.bodyText}>{text("autoVoice")}</Text>
          <Text style={styles.switchValue}>{data.preferences.autoVoice ? "●" : "○"}</Text>
        </Pressable>
      </SettingsSection>
      <SettingsSection title={text("memory")}>
        {data.relationships.length ? data.relationships.map((relationship) => {
          const character = displayCharacterCatalog.find((item) => item.id === relationship.characterId);
          return (
            <View key={relationship.id} style={styles.memoryRow}>
              <Text style={styles.bodyText}>{character?.name ?? ""}</Text>
              <Text style={styles.muted}>{relationship.memory || text("noMemory")}</Text>
              <Pill
                label={text("clearMemory")}
                compact
                variant="outline"
                onPress={() => updateRelationship(relationship.id, (item) => ({ ...item, memory: "" }))}
              />
            </View>
          );
        }) : <Text style={styles.muted}>{text("noActiveChats")}</Text>}
      </SettingsSection>
      <SettingsSection title={text("notice")}>
        <Text style={styles.bodyText}>{text("settingsDisclaimer")}</Text>
        <Pill label={text("guidelines")} variant="outline" onPress={() => setScreen("guidelines")} />
      </SettingsSection>
      {authUser ? (
        <Pill label={text("deleteAccount")} variant="danger" onPress={() => Alert.alert(text("deleteAccount"), text("deleteAccountBody"))} />
      ) : null}
      <Footer />
    </ScrollView>
  );
}
