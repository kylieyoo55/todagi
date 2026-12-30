import type { Language, RegionFilter, RegionPack } from "./types";

/** Regular users stay text-only; admins (kylieyoo55@gmail.com) can test voice in chat. */
export const ENABLE_VOICE_FOR_ALL = false;
export const ADMIN_EMAIL = "kylieyoo55@gmail.com";

export const SUPPORTED_LANGUAGES: readonly Language[] = [
  "ko",
  "en",
  "ja",
  "zh-CN",
  "id",
  "es",
] as const;

export const REGION_FILTERS: readonly RegionFilter[] = [
  "all",
  "kr",
  "en",
  "jp",
  "zh",
  "id",
  "es",
] as const;

export const LANGUAGE_TO_REGION_PACK: Record<Language, RegionPack> = {
  ko: "kr",
  en: "en",
  ja: "jp",
  "zh-CN": "zh",
  id: "id",
  es: "es",
};

export interface LanguageMeta {
  code: Language;
  shortLabel: string;
  nativeLabel: string;
  flag: string;
  bcp47: string;
  gateHint: string;
}

export const LANGUAGE_META: Record<Language, LanguageMeta> = {
  ko: {
    code: "ko",
    shortLabel: "KO",
    nativeLabel: "한국어",
    flag: "🇰🇷",
    bcp47: "ko-KR",
    gateHint: "한국어로 대화해요",
  },
  en: {
    code: "en",
    shortLabel: "EN",
    nativeLabel: "English",
    flag: "🇺🇸",
    bcp47: "en-US",
    gateHint: "Chat in English",
  },
  ja: {
    code: "ja",
    shortLabel: "JA",
    nativeLabel: "日本語",
    flag: "🇯🇵",
    bcp47: "ja-JP",
    gateHint: "日本語でおしゃべり",
  },
  "zh-CN": {
    code: "zh-CN",
    shortLabel: "中文",
    nativeLabel: "简体中文",
    flag: "🇨🇳",
    bcp47: "zh-CN",
    gateHint: "用简体中文聊天",
  },
  id: {
    code: "id",
    shortLabel: "ID",
    nativeLabel: "Bahasa Indonesia",
    flag: "🇮🇩",
    bcp47: "id-ID",
    gateHint: "Ngobrol pakai Bahasa Indonesia",
  },
  es: {
    code: "es",
    shortLabel: "ES",
    nativeLabel: "Español",
    flag: "🇪🇸",
    bcp47: "es-ES",
    gateHint: "Charla en español",
  },
};

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export function isRegionFilter(value: unknown): value is RegionFilter {
  return typeof value === "string" && (REGION_FILTERS as readonly string[]).includes(value);
}
