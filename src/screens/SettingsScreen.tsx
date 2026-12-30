import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { LANGUAGE_META, SUPPORTED_LANGUAGES } from "../../lib/config";
import type { TranslationKey } from "../../lib/i18n";
import type { PreferredAgeGroup, PreferredGender } from "../../lib/types";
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
    canUseVoice,
    lang,
    chatLang,
    text,
    patchPreferences,
    savePreferences,
    clearMemory,
    logOut,
    deleteAccount,
  } = useAppContext();
  const genderOptions: Array<[PreferredGender, TranslationKey]> = [
    ["any", "anyGenderShort"],
    ["female", "womenFriends"],
    ["male", "menFriends"],
  ];
  const ageOptions: Array<[PreferredAgeGroup, TranslationKey]> = [
    ["any", "anyAge"],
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
      <SettingsSection title={text("settingsGender")} description={text("settingsGenderSub")}>
        <View style={styles.filterRow}>
          {genderOptions.map(([value, label]) => (
            <ChoicePill
              key={value}
              label={text(label)}
              active={data.preferences.gender === value}
              onPress={() => patchPreferences({ gender: value })}
            />
          ))}
        </View>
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
      <SettingsSection title={text("uiLanguage")}>
        <View style={styles.filterRow}>
          {SUPPORTED_LANGUAGES.map((code) => (
            <ChoicePill
              key={code}
              label={`${LANGUAGE_META[code].flag} ${LANGUAGE_META[code].nativeLabel}`}
              active={lang === code}
              onPress={() => patchPreferences({ language: code })}
            />
          ))}
        </View>
      </SettingsSection>
      <SettingsSection title={text("chatLanguage")} description={text("chatLanguageSub")}>
        <View style={styles.filterRow}>
          {SUPPORTED_LANGUAGES.map((code) => (
            <ChoicePill
              key={code}
              label={`${LANGUAGE_META[code].flag} ${LANGUAGE_META[code].nativeLabel}`}
              active={chatLang === code}
              onPress={() => patchPreferences({ chatLanguage: code })}
            />
          ))}
        </View>
        {chatLang !== lang ? (
          <Pressable
            style={styles.switchRow}
            onPress={() =>
              patchPreferences({ showTranslationHint: !data.preferences.showTranslationHint })
            }
          >
            <View style={styles.flexOne}>
              <Text style={styles.bodyText}>{text("translationHint")}</Text>
              <Text style={styles.muted}>{text("translationHintSub")}</Text>
            </View>
            <Text style={styles.switchValue}>
              {data.preferences.showTranslationHint ? "●" : "○"}
            </Text>
          </Pressable>
        ) : null}
      </SettingsSection>
      {canUseVoice ? (
        <SettingsSection title={text("sound")} description={text("adminVoiceBadge")}>
          <Pressable
            style={styles.switchRow}
            onPress={() => patchPreferences({ autoVoice: !data.preferences.autoVoice })}
          >
            <Text style={styles.bodyText}>{text("autoVoice")}</Text>
            <Text style={styles.switchValue}>{data.preferences.autoVoice ? "●" : "○"}</Text>
          </Pressable>
        </SettingsSection>
      ) : null}
      <SettingsSection title={text("memory")}>
        {data.relationships.length ? (
          data.relationships.map((relationship) => {
            const character = displayCharacterCatalog.find(
              (item) => item.id === relationship.characterId,
            );
            return (
              <View key={relationship.id} style={styles.memoryRow}>
                <Text style={styles.bodyText}>{character?.name ?? ""}</Text>
                <Text style={styles.muted}>{relationship.memory || text("noMemory")}</Text>
                <Pill
                  label={text("clearMemory")}
                  compact
                  variant="outline"
                  onPress={() => clearMemory(relationship.id)}
                />
              </View>
            );
          })
        ) : (
          <Text style={styles.muted}>{text("noActiveChats")}</Text>
        )}
      </SettingsSection>
      <SettingsSection title={text("notice")}>
        <Text style={styles.bodyText}>{text("settingsDisclaimer")}</Text>
        <Pill label={text("guidelines")} variant="outline" onPress={() => setScreen("guidelines")} />
      </SettingsSection>
      {authUser ? (
        <Pill label={text("deleteAccount")} variant="danger" onPress={deleteAccount} />
      ) : null}
      <Footer />
    </ScrollView>
  );
}
