import { Pressable, Text, View } from "react-native";
import { t, type TranslationKey } from "../../lib/i18n";
import type { Language } from "../../lib/types";
import type { ScreenName } from "../state/appTypes";
import { styles } from "../styles";

export function BottomNavigation({
  active,
  isAdmin,
  language,
  wide,
  onNavigate,
}: {
  active: ScreenName;
  isAdmin: boolean;
  language: Language;
  wide: boolean;
  onNavigate: (screen: ScreenName) => void;
}) {
  const labels: Array<[ScreenName, TranslationKey, string]> = [
    ["home", "findFriends", "⌕"],
    ["friends", "myFriends", "♡"],
    ["pricing", "pricingTab", "✦"],
    ["settings", "settings", "⚙"],
  ];
  return (
    <View style={[styles.bottomBar, wide && styles.bottomBarWide]}>
      {labels.map(([screen, key, icon]) => (
        <Pressable key={screen} onPress={() => onNavigate(screen)} style={styles.bottomItem}>
          <Text style={[styles.bottomIcon, active === screen && styles.bottomIconActive]}>{icon}</Text>
          <Text style={[styles.bottomLabel, active === screen && styles.bottomLabelActive]}>{t(language, key)}</Text>
        </Pressable>
      ))}
      {isAdmin && language === "ko" ? (
        <Pressable onPress={() => onNavigate("pet")} style={styles.bottomItem}>
          <Text style={[styles.bottomIcon, active === "pet" && styles.bottomIconActive]}>🐾</Text>
          <Text style={[styles.bottomLabel, active === "pet" && styles.bottomLabelActive]}>{t(language, "petTab")}</Text>
        </Pressable>
      ) : null}
      {isAdmin ? (
        <Pressable onPress={() => onNavigate("admin")} style={styles.bottomItem}>
          <Text style={[styles.bottomIcon, active === "admin" && styles.bottomIconActive]}>⌘</Text>
          <Text style={[styles.bottomLabel, active === "admin" && styles.bottomLabelActive]}>{t(language, "admin")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
