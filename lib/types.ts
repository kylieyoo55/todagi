import type { BillingInterval, PricingRegion, SubscriptionTier } from "./pricing";
export type { BillingInterval, PricingRegion, SubscriptionTier };

/** A bundled image (require) or an uploaded photo's URL. */
export type PhotoSource = number | { uri: string };

export type Gender = "female" | "male";
export type PreferredGender = Gender | "any";
export type AgeGroup = "teen" | "twenties" | "forties";
export type PreferredAgeGroup = AgeGroup | "any";
export type Language = "ko" | "en" | "ja" | "zh-CN" | "id" | "es";
export type RegionPack = "kr" | "en" | "jp" | "zh" | "id" | "es";
export type RegionFilter = "all" | RegionPack;
export type RelationshipStatus = "trial" | "confirmed";

export interface CharacterTranslation {
  name: string;
  personality: string;
  bio: string;
}

export interface Character {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide?: string;
  appearance?: string;
  photoUrl?: string | null;
  gender: Gender;
  ageGroup: AgeGroup;
  regionPack: RegionPack;
  supportedLangs?: Language[];
  translations?: Partial<Record<Language, CharacterTranslation>>;
  photo: PhotoSource;
  /** Maps to a Google Voice TTS prebuilt voice in functions/src/shared.ts. */
  voice: string;
  /** True for private pet companions. */
  isPet?: boolean;
  /** True when only admin accounts may see and chat with this character. */
  adminOnly?: boolean;
  /** True for user-created custom friends. */
  isCustom?: boolean;
  ownerUserId?: string;
  editCountThisMonth?: number;
  editMonthKey?: string;
  createdAt?: number;
}

export interface SubscriptionState {
  tier: SubscriptionTier;
  status: "free" | "active" | "trialing" | "past_due" | "canceled";
  pricingRegion: PricingRegion;
  interval: BillingInterval | null;
  currentPeriodEndMs: number | null;
  cancelAtPeriodEnd: boolean;
  hasStripeCustomer: boolean;
}

export interface UsageState {
  dailyTurnCount: number;
  dailyTtsChars: number;
  lastResetDate: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Optional translation hint in the user's UI language. */
  hint?: string;
  createdAt: number;
  reported?: boolean;
}

export interface Relationship {
  id: string;
  characterId: string;
  status: RelationshipStatus;
  startedAt: number;
  trialSecondsUsed?: number;
  trialActiveSince?: number | null;
  messages: Message[];
  memory: string;
  /** How many messages the saved memory already covers. */
  memoryMessageCount?: number;
}

export interface Preferences {
  gateDone: boolean;
  myGender: Gender | null;
  myAge: AgeGroup | null;
  gender: PreferredGender;
  ageGroup: PreferredAgeGroup;
  /** UI locale for menus, buttons, and notices. */
  language: Language;
  /** Language the AI friend replies in (decoupled from UI locale). */
  chatLanguage: Language;
  /** When true and chatLanguage !== language, show a short translation hint. */
  showTranslationHint: boolean;
  /** Region filter shown on HomeScreen. */
  regionFilter: RegionFilter;
  nickname: string;
  /** Admin-only voice test setting (auto-play Google Voice TTS replies). */
  autoVoice: boolean;
  consents: boolean[];
}

export interface AppData {
  ownerUserId: string | null;
  preferences: Preferences;
  relationships: Relationship[];
  pastCharacterIds: string[];
  usage?: UsageState;
}

export const DEFAULT_PREFERENCES: Preferences = {
  gateDone: false,
  myGender: null,
  myAge: null,
  gender: "female",
  ageGroup: "twenties",
  language: "ko",
  chatLanguage: "ko",
  showTranslationHint: false,
  regionFilter: "kr",
  nickname: "",
  autoVoice: false,
  consents: [false, false, false, false],
};
