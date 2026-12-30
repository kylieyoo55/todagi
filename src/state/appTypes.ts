import type { TranslationKey } from "../../lib/i18n";
import type { Gender } from "../../lib/types";

export type ScreenName =
  | "home"
  | "friends"
  | "pet"
  | "chat"
  | "pricing"
  | "settings"
  | "guidelines"
  | "auth"
  | "admin";

export type ModalName = "trial" | "report" | "rechat" | "language" | "upgrade" | null;
export type UpgradeReason = "turns" | "tts" | "custom_friend" | "friends";
export type CharacterDraft = {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  gender: Gender;
};
export const CONSENT_KEYS: TranslationKey[] = [
  "consentAdult",
  "consentAi",
  "consentData",
  "consentMedical",
];
