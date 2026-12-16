import Svg, { Path } from "react-native-svg";

/** Rounded paper-plane send icon. */
export function SendIcon({ size = 20, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4.2 11.2 19.1 4.6c.9-.4 1.8.5 1.4 1.4l-6.6 14.9c-.4.9-1.7.8-2-.1l-1.6-5.2a1 1 0 0 0-.6-.6L4.4 13.3c-.9-.3-1-1.6-.2-2.1z"
        fill={color}
      />
    </Svg>
  );
}
