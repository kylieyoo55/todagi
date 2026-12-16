import { ScrollView, Text } from "react-native";
import { PageHeading } from "../components/PageHeading";
import { Pill } from "../components/Pill";
import { SettingsSection } from "../components/SettingsSection";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";
import { Footer } from "./Footer";

export function GuidelinesScreen() {
  const {
    wide,
    setScreen,
    text,
  } = useAppContext();
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
      <PageHeading title={text("guidelines")} subtitle={text("guidelinesSub")} />
      <SettingsSection title={text("guideAiTitle")}>
        <Text style={styles.bodyText}>{text("guideAiBody")}</Text>
      </SettingsSection>
      <SettingsSection title={text("guideRespectTitle")}>
        <Text style={styles.bodyText}>{text("guideRespectBody")}</Text>
      </SettingsSection>
      <SettingsSection title={text("guideCrisisTitle")}>
        <Text style={styles.bodyText}>{text("guideCrisisBody")}</Text>
      </SettingsSection>
      <Pill label={text("findFriends")} onPress={() => setScreen("home")} />
      <Footer />
    </ScrollView>
  );
}
