import { Text, View } from "react-native";
import { styles } from "../styles";
import { Pill } from "./Pill";

export function EmptyState({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.pageSubTitle}>{body}</Text>
      <Pill label={action} inline onPress={onPress} />
    </View>
  );
}
