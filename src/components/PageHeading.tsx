import { Text, View } from "react-native";
import { styles } from "../styles";

export function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.pageHeading}>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.pageSubTitle}>{subtitle}</Text> : null}
    </View>
  );
}
