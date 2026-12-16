import Svg, { Circle, Path, Rect } from "react-native-svg";

/** Cute "listen" icon: a smiling little speaker with sound waves. */
export function ListenIcon({ size = 18, playing = false }: { size?: number; playing?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* speaker body */}
      <Path
        d="M3.5 9.5 Q3.5 8 5 8 H7.5 L11.5 4.8 Q13 3.8 13 5.6 V18.4 Q13 20.2 11.5 19.2 L7.5 16 H5 Q3.5 16 3.5 14.5 Z"
        fill="#B5A4F5"
        stroke="#202044"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      {/* face */}
      <Circle cx={7.2} cy={11.2} r={0.9} fill="#202044" />
      <Circle cx={10} cy={11.2} r={0.9} fill="#202044" />
      <Path d="M7.4 13.4 q1.2 1.1 2.4 0" stroke="#202044" strokeWidth={1.1} strokeLinecap="round" fill="none" />
      {playing ? (
        // little "stop" square while playing
        <Rect x={16} y={9} width={6} height={6} rx={1.6} fill="#F1BCD1" stroke="#202044" strokeWidth={1.3} />
      ) : (
        <>
          <Path d="M16 9.2 q2 2.8 0 5.6" stroke="#E58FB0" strokeWidth={1.8} strokeLinecap="round" fill="none" />
          <Path d="M18.8 6.8 q4 5.2 0 10.4" stroke="#E58FB0" strokeWidth={1.8} strokeLinecap="round" fill="none" />
        </>
      )}
    </Svg>
  );
}
