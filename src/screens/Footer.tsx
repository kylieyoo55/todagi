import { Pressable, Text, View } from "react-native";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

export function Footer() {
  const {
    wide,
    setScreen,
    text,
  } = useAppContext();
  if (!wide) return null;
  return (
    <View style={styles.footer}>
      <View>
        <Text style={styles.footerBrand}>토다기 Todagi</Text>
        <Text style={styles.muted}>{text("aiNotice")} · © 2026</Text>
      </View>
      <View style={styles.footerLinks}>
        <Pressable onPress={() => setScreen("guidelines")}><Text style={styles.linkText}>{text("guidelines")}</Text></Pressable>
        <Pressable onPress={() => setScreen("friends")}><Text style={styles.linkText}>{text("myFriends")}</Text></Pressable>
        <Pressable onPress={() => setScreen("settings")}><Text style={styles.linkText}>{text("settings")}</Text></Pressable>
      </View>
    </View>
  );
}
