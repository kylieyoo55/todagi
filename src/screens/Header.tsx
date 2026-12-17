import { Pressable, Text, View } from "react-native";
import { NavButton } from "../components/NavButton";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { TodagiLogo } from "../components/icons/TodagiLogo";
import { styles } from "../styles";

export function Header() {
  const {
    wide,
    compactHeader,
    screen,
    setScreen,
    authUser,
    isAdmin,
    lang,
    text,
    patchPreferences,
    leaveChat,
    logOut,
  } = useAppContext();
  return (
    <View style={[styles.header, compactHeader && styles.headerCompact, wide && styles.headerWide]}>
      <Pressable style={styles.brand} onPress={() => setScreen("home")}>
        <TodagiLogo size={34} />
        <Text style={styles.brandName}>{text("brandName")}</Text>
      </Pressable>
      {wide ? (
        <View style={styles.desktopNav}>
          <NavButton label={text("findFriends")} active={screen === "home"} onPress={() => setScreen("home")} />
          <NavButton label={text("myFriends")} active={screen === "friends"}             onPress={leaveChat} />
          <NavButton label={text("guidelines")} active={screen === "guidelines"} onPress={() => setScreen("guidelines")} />
          <NavButton label={text("settings")} active={screen === "settings"} onPress={() => setScreen("settings")} />
          {isAdmin ? <NavButton label={text("admin")} active={screen === "admin"} onPress={() => setScreen("admin")} /> : null}
        </View>
      ) : null}
      <View style={styles.headerActions}>
        <Pressable
          accessibilityRole="button"
          style={[styles.languageButton, compactHeader && styles.languageButtonCompact]}
          onPress={() => patchPreferences({ language: lang === "ko" ? "en" : "ko" })}
        >
          <Text style={styles.languageText}>
            {compactHeader
              ? lang === "ko" ? "KO · EN" : "EN · KO"
              : lang === "ko" ? "한국어 · EN" : "EN · 한국어"}
          </Text>
        </Pressable>
        {!authUser ? (
          <Pill label={text("login")} compact inline onPress={() => setScreen("auth")} />
        ) : (
          <Pill label={text("logout")} compact inline variant="outline" onPress={() => void logOut()} />
        )}
      </View>
    </View>
  );
}
