import { Pressable, Text, View } from "react-native";
import { styles } from "../styles";

export function ChoiceGroup({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: Array<{ label: string; value: string }>;
  selected: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.choiceGroup}>
      <Text style={styles.choiceLabel}>{label}</Text>
      {values.map((item) => (
        <Pressable
          key={item.value}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === item.value }}
          onPress={() => onSelect(item.value)}
          style={[styles.option, selected === item.value && styles.optionSelected]}
        >
          <Text style={[styles.optionText, selected === item.value && styles.optionTextSelected]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
