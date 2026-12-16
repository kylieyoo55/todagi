import type { TranslationKey } from "../../lib/i18n";

export type ScreenName =
  | "home"
  | "friends"
  | "chat"
  | "settings"
  | "guidelines"
  | "auth"
  | "admin";

export type ModalName = "trial" | "report" | "rechat" | null;
export type CharacterDraft = {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
};
export const CONSENT_KEYS: TranslationKey[] = [
  "consentAdult",
  "consentAi",
  "consentData",
  "consentMedical",
];
