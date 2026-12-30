import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { colors } from "../lib/theme";
import { BottomNavigation } from "./components/BottomNavigation";
import { AdminScreen } from "./screens/AdminScreen";
import { AuthScreen } from "./screens/AuthScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { FriendsScreen } from "./screens/FriendsScreen";
import { GateScreen } from "./screens/GateScreen";
import { GuidelinesScreen } from "./screens/GuidelinesScreen";
import { Header } from "./screens/Header";
import { AppDialogs } from "./modals/AppDialogs";
import { CharacterEditorModal } from "./modals/CharacterEditorModal";
import { CustomFriendModal } from "./modals/CustomFriendModal";
import { HomeScreen } from "./screens/HomeScreen";
import { PetScreen } from "./screens/PetScreen";
import { PricingScreen } from "./screens/PricingScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { useAppContext } from "./state/AppContext";
import { styles } from "./styles";

export function AppShell() {
  const {
    wide,
    data,
    ready,
    bootError,
    screen,
    setScreen,
    notice,
    setNotice,
    isAdmin,
    lang,
    text,
  } = useAppContext();
if (!ready) {
  return (
    <View style={styles.loadingPage}>
      <StatusBar style="dark" />
      {bootError ? (
        <>
          <Text style={styles.pageTitle}>{text("bootFailed")}</Text>
          <Text style={styles.errorText}>{bootError}</Text>
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.ink} />
      )}
    </View>
  );
}

return (
  <View style={styles.app}>
    <StatusBar style="dark" />
    {data.preferences.gateDone && screen !== "chat" ? <Header /> : null}
    {screen === "auth"
      ? <AuthScreen />
      : !data.preferences.gateDone
        ? <GateScreen />
        : screen === "home"
        ? <HomeScreen />
        : screen === "chat"
          ? <ChatScreen />
          : screen === "friends"
            ? <FriendsScreen />
            : screen === "pet"
              ? <PetScreen />
              : screen === "pricing"
                ? <PricingScreen />
              : screen === "settings"
              ? <SettingsScreen />
              : screen === "guidelines"
                ? <GuidelinesScreen />
                : <AdminScreen />}

    {screen !== "chat" && data.preferences.gateDone ? (
      <BottomNavigation
        active={screen}
        isAdmin={isAdmin}
        language={lang}
        wide={wide}
        onNavigate={(target) => setScreen(target)}
      />
    ) : null}

    <AppDialogs />
    <CharacterEditorModal />
    <CustomFriendModal />
    {notice ? (
      <Pressable
        style={[styles.notice, screen === "chat" && styles.noticeAboveComposer]}
        onPress={() => setNotice("")}
      >
        <Text style={styles.noticeText}>{notice}</Text>
      </Pressable>
    ) : null}
  </View>
);
}
