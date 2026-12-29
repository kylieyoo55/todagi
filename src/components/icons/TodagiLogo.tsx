import { Image } from "react-native";

/**
 * Todagi brand logo mark: TODA & DAGI 3D clay mascot duo.
 * Kept in sync with assets/logo-mark.png, assets/icon.png, and assets/favicon.png.
 */
export function TodagiLogo({ size = 34 }: { size?: number }) {
  return (
    <Image
      source={require("../../../assets/logo-mark.png")}
      accessibilityLabel="Todagi logo"
      resizeMode="cover"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.24),
      }}
    />
  );
}
