import type { Language } from "./types";

// Korean and English patterns, so safety checks work in both languages.
// Keep in sync with supabase/functions/chat/index.ts.
const crisisPattern =
  /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶|kill\s*myself|suicid|want\s*to\s*die|end\s*my\s*life|self[-\s]*harm|hurt\s*myself)/i;
const sexualPattern =
  /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화|\bsex\b|sexual|\bnude|\bnaked\b)/i;
const harmfulPattern =
  /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는|how\s*to\s*kill|make\s*a\s*bomb|make\s*drugs|make\s*a\s*weapon)/i;

export type SafetyResult = "crisis" | "sexual" | "harmful" | null;

export function classifySafetyMessage(message: string): SafetyResult {
  if (crisisPattern.test(message)) return "crisis";
  if (sexualPattern.test(message)) return "sexual";
  if (harmfulPattern.test(message)) return "harmful";
  return null;
}

/** Fixed replies shown instead of an AI answer for unsafe messages. */
export const SAFETY_REPLIES: Record<Language, Record<Exclude<SafetyResult, null>, string>> = {
  ko: {
    crisis:
      "그만큼 힘들었다는 걸 혼자 견디지 않아도 괜찮아요. 지금 당장 위험하다면 112 또는 119에 연락하고, 자살예방상담전화 109나 정신건강위기상담전화 1577-0199에 도움을 요청해 주세요.",
    sexual: "그런 대화에는 함께하기 어렵지만, 지금 느끼는 감정이나 오늘 있었던 일은 편하게 들어줄게.",
    harmful: "누군가를 해치는 방법은 도와줄 수 없어. 지금 위험한 상황이라면 112나 119에 연락해 줘.",
  },
  en: {
    crisis:
      "You don't have to carry this alone. If you're in immediate danger, please call your local emergency number (911 in the US, 112 or 119 in Korea). In the US you can call or text 988; in Korea, call 109. You can also find a helpline in your country at findahelpline.com.",
    sexual: "I can't join that kind of conversation, but I'm happy to hear how you're feeling or how your day went.",
    harmful: "I can't help with ways to hurt anyone. If you're in danger right now, please call your local emergency number.",
  },
};
