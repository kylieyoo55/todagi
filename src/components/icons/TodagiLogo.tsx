import Svg, { Circle, Path } from "react-native-svg";

/**
 * Todagi logo: two soft friends leaning together, with a heart between them.
 * Keep in sync with assets/logo.svg (used for the app icon and favicon).
 */
export function TodagiLogo({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {/* friends */}
      <Circle cx={23} cy={31} r={18} fill="#B5A4F5" />
      <Circle cx={41} cy={31} r={18} fill="#F1BCD1" opacity={0.92} />
      {/* happy closed eyes */}
      <Path d="M13 28 q3 -3.5 6 0" stroke="#202044" strokeWidth={2.2} strokeLinecap="round" fill="none" />
      <Path d="M45 28 q3 -3.5 6 0" stroke="#202044" strokeWidth={2.2} strokeLinecap="round" fill="none" />
      {/* blush */}
      <Circle cx={14} cy={35} r={2.6} fill="#F7A9C4" opacity={0.85} />
      <Circle cx={50} cy={35} r={2.6} fill="#D6C9FF" opacity={0.95} />
      {/* heart in the middle */}
      <Path
        d="M32 47 C24 41 22.5 36.5 25.5 33.5 C28 31 31 32 32 34.5 C33 32 36 31 38.5 33.5 C41.5 36.5 40 41 32 47 Z"
        fill="#FFFFFF"
        stroke="#202044"
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
