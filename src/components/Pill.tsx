import { Pressable, Text } from "react-native";
import { styles } from "../styles";

export function Pill({
  label,
  onPress,
  variant = "primary",
  compact = false,
  inline = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "light" | "danger" | "continuing";
  compact?: boolean;
  inline?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.pill,
        compact && styles.pillCompact,
        inline && styles.pillInline,
        variant === "outline" && styles.pillOutline,
        variant === "light" && styles.pillLight,
        variant === "danger" && styles.pillDanger,
        variant === "continuing" && styles.pillContinuing,
        disabled && styles.pillDisabled,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          variant === "outline" && styles.pillOutlineText,
          variant === "light" && styles.pillLightText,
          variant === "danger" && styles.pillText,
          variant === "continuing" && styles.pillContinuingText,
          disabled && styles.pillDisabledText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
