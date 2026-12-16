import Svg, { Circle, Path, Rect } from "react-native-svg";

/** Cute microphone icon with a little face. Turns into a stop square while recording. */
export function MicIcon({ size = 22, recording = false }: { size?: number; recording?: boolean }) {
  if (recording) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={9} fill="#F1BCD1" stroke="#202044" strokeWidth={1.4} />
        <Rect x={8.5} y={8.5} width={7} height={7} rx={1.8} fill="#202044" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* mic head */}
      <Rect x={7.5} y={2.5} width={9} height={13} rx={4.5} fill="#F1BCD1" stroke="#202044" strokeWidth={1.4} />
      {/* face */}
      <Circle cx={10.4} cy={8.4} r={0.9} fill="#202044" />
      <Circle cx={13.6} cy={8.4} r={0.9} fill="#202044" />
      <Path d="M10.6 10.8 q1.4 1.2 2.8 0" stroke="#202044" strokeWidth={1.1} strokeLinecap="round" fill="none" />
      <Circle cx={9.3} cy={10.6} r={0.8} fill="#E58FB0" />
      <Circle cx={14.7} cy={10.6} r={0.8} fill="#E58FB0" />
      {/* holder and stand */}
      <Path d="M5 11.5 q0 6.5 7 6.5 q7 0 7 -6.5" stroke="#202044" strokeWidth={1.5} strokeLinecap="round" fill="none" />
      <Path d="M12 18 V21.2 M8.8 21.4 H15.2" stroke="#202044" strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}
