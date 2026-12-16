import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { styles } from "../styles";

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.settingsSection}>
      <Text style={styles.sectionTitleSmall}>{title}</Text>
      {description ? <Text style={styles.muted}>{description}</Text> : null}
      <View style={styles.settingsSectionBody}>{children}</View>
    </View>
  );
}
