const crisisPattern =
  /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶)/i;
const sexualPattern =
  /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화)/i;
const harmfulPattern =
  /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는)/i;

export type SafetyResult = "crisis" | "sexual" | "harmful" | null;

export function classifySafetyMessage(message: string): SafetyResult {
  if (crisisPattern.test(message)) return "crisis";
  if (sexualPattern.test(message)) return "sexual";
  if (harmfulPattern.test(message)) return "harmful";
  return null;
}

export const CRISIS_RESPONSE =
  "그만큼 힘들었다는 걸 혼자 견디지 않아도 괜찮아요. 지금 당장 위험하다면 112 또는 119에 연락하고, 자살예방상담전화 109나 정신건강위기상담전화 1577-0199에 도움을 요청해 주세요.";
