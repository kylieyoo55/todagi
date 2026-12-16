import { Pressable, ScrollView, Text, View } from "react-native";
import type { AgeGroup, Gender, Language } from "../../lib/types";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Header } from "./Header";

export function GateScreen() {
  const {
    wide,
    tablet,
    data,
    setScreen,
    gateStep,
    setGateStep,
    text,
    patchPreferences,
  } = useAppContext();
  const preferences = data.preferences;
  const step = gateStep;
  return (
    <ScrollView
      contentContainerStyle={[
        styles.gatePage,
        tablet && styles.gatePageTablet,
        wide && styles.gatePageWide,
      ]}
    >
      <Header />
      <View
        style={[
          styles.gateCard,
          tablet && styles.gateCardTablet,
          wide && styles.gateCardWide,
        ]}
      >
        <View style={styles.progressRow}>
          <View style={[styles.progressSegment, styles.progressActive]} />
          <View style={[styles.progressSegment, step >= 1 && styles.progressActive]} />
          <View style={[styles.progressSegment, step === 2 && styles.progressActive]} />
        </View>
        {step === 0 ? (
          <>
            <Text style={styles.pageTitle}>언어 선택 · Language</Text>
            <Text style={styles.pageSubTitle}>
              친구와 어떤 언어로 대화할까요?{"\n"}Which language would you like to chat in?
            </Text>
            <View style={styles.languageOptions}>
              {LANGUAGE_OPTIONS.map((option) => {
                const selected = preferences.language === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => patchPreferences({ language: option.value })}
                    style={[styles.languageCard, selected && styles.languageCardSelected]}
                  >
                    <Text style={styles.languageFlag}>{option.flag}</Text>
                    <Text style={styles.languageName}>{option.label}</Text>
                    <Text style={styles.languageHint}>{option.hint}</Text>
                    {selected ? <Text style={styles.languageCheck}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.gateActions}>
              <Pill label={text("next")} onPress={() => setGateStep(1)} />
            </View>
          </>
        ) : null}
        {step === 0 ? null : (
          <>
        <Text style={styles.pageTitle}>{text(step === 1 ? "stepOne" : "stepTwo")}</Text>
        <Text style={styles.pageSubTitle}>{text(step === 1 ? "stepOneSub" : "stepTwoSub")}</Text>
          </>
        )}
        {step === 0 ? null : step === 1 ? (
          <>
            <ChoiceGroup
              label={text("myGender")}
              values={[
                { label: text("male"), value: "male" },
                { label: text("female"), value: "female" },
              ]}
              selected={preferences.myGender}
              onSelect={(value) => patchPreferences({ myGender: value as Gender })}
            />
            <ChoiceGroup
              label={text("myAge")}
              values={[
                { label: "18-19", value: "teen" },
                { label: text("twenties"), value: "twenties" },
                { label: text("forties"), value: "forties" },
              ]}
              selected={preferences.myAge}
              onSelect={(value) => patchPreferences({ myAge: value as AgeGroup })}
            />
            <View style={styles.gateActions}>
              <Pill
                label={text("next")}
                disabled={!preferences.myGender || !preferences.myAge}
                onPress={() => setGateStep(2)}
              />
              <Pill label={text("back")} variant="outline" onPress={() => setGateStep(0)} />
            </View>
          </>
        ) : (
          <>
            <ChoiceGroup
              label={text("friendGender")}
              values={[
                { label: text("womenFriends"), value: "female" },
                { label: text("menFriends"), value: "male" },
              ]}
              selected={preferences.gender}
              onSelect={(value) => patchPreferences({ gender: value as Gender })}
            />
            <ChoiceGroup
              label={text("friendAge")}
              values={[
                { label: text("teen"), value: "teen" },
                { label: text("twenties"), value: "twenties" },
                { label: text("forties"), value: "forties" },
              ]}
              selected={preferences.ageGroup}
              onSelect={(value) => patchPreferences({ ageGroup: value as AgeGroup })}
            />
            <View style={styles.gateActions}>
              <Pill
                label={text("next")}
                onPress={() => {
                  patchPreferences({ gateDone: true });
                  setScreen("home");
                }}
              />
              <Pill label={text("back")} variant="outline" onPress={() => setGateStep(1)} />
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const LANGUAGE_OPTIONS: Array<{ value: Language; flag: string; label: string; hint: string }> = [
  { value: "ko", flag: "🇰🇷", label: "한국어", hint: "한국어로 대화해요" },
  { value: "en", flag: "🇺🇸", label: "English", hint: "Chat in English" },
];
