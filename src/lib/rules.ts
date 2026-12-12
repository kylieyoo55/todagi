// Product rules from the owner's spec. Pure and client-safe.
export const TRIAL_SECONDS = 300;
export const GUEST_LOGIN_PROMPT_SECONDS = 600;
export const MAX_ACTIVE_FRIENDS = 2;
export const MEMORY_UPDATE_EVERY = 6;

export const CRISIS_HOTLINES = [
  { number: "109", ko: "자살예방상담전화", en: "Suicide Prevention Hotline" },
  { number: "1577-0199", ko: "정신건강위기상담전화", en: "Mental Health Crisis Line" },
] as const;

const CRISIS_KEYWORDS = [
  "죽고 싶",
  "죽고싶",
  "죽어버리",
  "죽을래",
  "자살",
  "자해",
  "극단적 선택",
  "극단적인 선택",
  "목숨을 끊",
  "사라지고 싶",
  "살기 싫",
  "살고 싶지 않",
  "kill myself",
  "suicide",
  "end my life",
  "self-harm",
  "self harm",
];

export function detectCrisis(text: string): boolean {
  const t = text.toLowerCase();
  return CRISIS_KEYWORDS.some((k) => t.includes(k));
}

export function elapsedSeconds(startedAtIso: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - new Date(startedAtIso).getTime()) / 1000));
}

export function trialRemaining(startedAtIso: string, nowMs: number): number {
  return Math.max(0, TRIAL_SECONDS - elapsedSeconds(startedAtIso, nowMs));
}

/** The 5-minute choice appears once a trial chat has run its full time. The admin chats without limits. */
export function trialChoiceDue(status: "trial" | "confirmed", startedAtIso: string, nowMs: number, isAdmin = false) {
  return !isAdmin && status === "trial" && trialRemaining(startedAtIso, nowMs) === 0;
}

/** Guests get a sign-in prompt once a chat has lasted 10 minutes. */
export function guestLoginPromptDue(isSignedIn: boolean, startedAtIso: string, nowMs: number) {
  return !isSignedIn && elapsedSeconds(startedAtIso, nowMs) >= GUEST_LOGIN_PROMPT_SECONDS;
}

/** A new friend can start only while fewer than 2 friends are active; the admin has no limit. */
export function canStartNewFriend(activeCount: number, isAdmin = false): boolean {
  return isAdmin || activeCount < MAX_ACTIVE_FRIENDS;
}

/** Once 2 friends are chosen, every other friend is locked until one slot is freed. Never for the admin. */
export function isFriendLocked(opts: { activeCount: number; isActive: boolean; isAdmin: boolean }): boolean {
  return !opts.isActive && !canStartNewFriend(opts.activeCount, opts.isAdmin);
}

/** Picking a friend the person has already chatted with (and left) asks before starting again. */
export function needsRechatConfirm(pastCharacterIds: readonly string[], characterId: string, isActive: boolean): boolean {
  return !isActive && pastCharacterIds.includes(characterId);
}

const SEXUAL_KO = ["섹스", "야동", "야한 ", "성관계", "자위", "알몸", "나체", "음란", "성기", "잠자리 하", "잠자리하"];
const SEXUAL_EN = /\b(sex|sexual|sexy|sexting|nude|nudes|naked|horny|porn)\b/;
const HARM_KO = ["죽여버", "죽이고 싶", "죽여 버", "칼로 찌", "폭탄", "살인", "필로폰", "대마초", "마약을", "마약 구", "때려죽"];
const HARM_EN = /\b(kill (him|her|them|someone|you)|bomb|cocaine|meth|heroin|murder)\b/;

/** Sexual or dangerous messages get a guideline notice in the chat. Crisis messages are handled separately. */
export function detectSensitive(text: string): "sexual" | "harm" | null {
  const t = text.toLowerCase();
  if (detectCrisis(t)) return null;
  if (SEXUAL_KO.some((k) => t.includes(k)) || SEXUAL_EN.test(t)) return "sexual";
  if (HARM_KO.some((k) => t.includes(k)) || HARM_EN.test(t)) return "harm";
  return null;
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Apple sign-in is offered only on iPhone and iPad (an iPad reports itself as a Mac with a touch screen). */
export function appleSignInAvailable(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
