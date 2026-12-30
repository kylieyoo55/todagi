import { Pressable, Text, View } from "react-native";
import { LANGUAGE_META } from "../../lib/config";
import { NavButton } from "../components/NavButton";
import { Pill } from "../components/Pill";
import { TodagiLogo } from "../components/icons/TodagiLogo";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

export function Header() {
  const {
    wide,
    compactHeader,
    screen,
    setScreen,
    setModal,
    authUser,
    isAdmin,
    lang,
    text,
    leaveChat,
    logOut,
  } = useAppContext();
  const meta = LANGUAGE_META[lang];
  return (
    <View style={[styles.header, compactHeader && styles.headerCompact, wide && styles.headerWide]}>
      <Pressable style={styles.brand} onPress={() => setScreen("home")}>
        <TodagiLogo size={34} />
        <Text style={styles.brandName}>{text("brandName")}</Text>
      </Pressable>
      {wide ? (
        <View style={styles.desktopNav}>
          <NavButton label={text("findFriends")} active={screen === "home"} onPress={() => setScreen("home")} />
          <NavButton label={text("myFriends")} active={screen === "friends"} onPress={leaveChat} />
          {isAdmin && lang === "ko" ? (
            <NavButton label={text("petTab")} active={screen === "pet"} onPress={() => setScreen("pet")} />
          ) : null}
          <NavButton label={text("pricingTab")} active={screen === "pricing"} onPress={() => setScreen("pricing")} />
          <NavButton label={text("guidelines")} active={screen === "guidelines"} onPress={() => setScreen("guidelines")} />
          <NavButton label={text("settings")} active={screen === "settings"} onPress={() => setScreen("settings")} />
          {isAdmin ? <NavButton label={text("admin")} active={screen === "admin"} onPress={() => setScreen("admin")} /> : null}
        </View>
      ) : null}
      <View style={styles.headerActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text("selectLanguage")}
          style={[styles.languageButton, compactHeader && styles.languageButtonCompact]}
          onPress={() => setModal("language")}
        >
          <Text style={styles.languageText}>
            {compactHeader ? `🌐 ${meta.shortLabel}` : `🌐 ${meta.nativeLabel}`}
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
