import AsyncStorage from "@react-native-async-storage/async-storage";
import { isRegionFilter, isSupportedLanguage } from "./config";
import { DEFAULT_PREFERENCES, type AppData } from "./types";

const APP_DATA_KEY = "todagi.app-data.v1";
const GUEST_ID_KEY = "todagi.guest-id.v1";
const GUEST_BACKUP_KEY = "todagi.guest-backup.v1";
const SESSION_KEY = "todagi.session.v1";

export interface SessionState {
  screen: string;
  activeRelationshipId: string | null;
}

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AppData>;
  const preferences = candidate.preferences;
  return (
    !!preferences &&
    (candidate.ownerUserId === null || typeof candidate.ownerUserId === "string") &&
    typeof preferences === "object" &&
    typeof preferences.gateDone === "boolean" &&
    (preferences.gender === "female" ||
      preferences.gender === "male" ||
      preferences.gender === "any") &&
    (preferences.ageGroup === "teen" ||
      preferences.ageGroup === "twenties" ||
      preferences.ageGroup === "forties" ||
      preferences.ageGroup === "any") &&
    isSupportedLanguage(preferences.language) &&
    isSupportedLanguage(preferences.chatLanguage) &&
    typeof preferences.showTranslationHint === "boolean" &&
    isRegionFilter(preferences.regionFilter) &&
    typeof preferences.nickname === "string" &&
    typeof preferences.autoVoice === "boolean" &&
    Array.isArray(candidate.relationships) &&
    candidate.relationships.every(
      (relationship) =>
        !!relationship &&
        typeof relationship.id === "string" &&
        typeof relationship.characterId === "string" &&
        (relationship.status === "trial" || relationship.status === "confirmed") &&
        typeof relationship.startedAt === "number" &&
        Array.isArray(relationship.messages) &&
        typeof relationship.memory === "string",
    ) &&
    Array.isArray(candidate.pastCharacterIds) &&
    candidate.pastCharacterIds.every((id) => typeof id === "string")
  );
}

const CORRUPT_BACKUP_KEY = "todagi.app-data.corrupt-backup";

/**
 * Older app versions saved data without chatLanguage / showTranslationHint / regionFilter.
 * Fill in missing fields cleanly so an upgrade never resets the user's chats.
 */
function normalizeAppData(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const candidate = value as Partial<AppData>;
  const rawPrefs = (candidate.preferences ?? {}) as Partial<AppData["preferences"]>;
  const language = isSupportedLanguage(rawPrefs.language)
    ? rawPrefs.language
    : DEFAULT_PREFERENCES.language;
  const chatLanguage = isSupportedLanguage(rawPrefs.chatLanguage)
    ? rawPrefs.chatLanguage
    : language;
  const regionFilter = isRegionFilter(rawPrefs.regionFilter)
    ? rawPrefs.regionFilter
    : DEFAULT_PREFERENCES.regionFilter;
  const gender =
    rawPrefs.gender === "female" || rawPrefs.gender === "male" || rawPrefs.gender === "any"
      ? rawPrefs.gender
      : DEFAULT_PREFERENCES.gender;
  const ageGroup =
    rawPrefs.ageGroup === "teen" ||
    rawPrefs.ageGroup === "twenties" ||
    rawPrefs.ageGroup === "forties" ||
    rawPrefs.ageGroup === "any"
      ? rawPrefs.ageGroup
      : DEFAULT_PREFERENCES.ageGroup;
  const rawUsage = (candidate as { usage?: unknown }).usage as Partial<NonNullable<AppData["usage"]>> | undefined;
  const usage =
    rawUsage &&
    typeof rawUsage === "object" &&
    typeof rawUsage.lastResetDate === "string"
      ? {
          dailyTurnCount:
            typeof rawUsage.dailyTurnCount === "number" && Number.isFinite(rawUsage.dailyTurnCount)
              ? Math.max(0, rawUsage.dailyTurnCount)
              : 0,
          dailyTtsChars:
            typeof rawUsage.dailyTtsChars === "number" && Number.isFinite(rawUsage.dailyTtsChars)
              ? Math.max(0, rawUsage.dailyTtsChars)
              : 0,
          lastResetDate: rawUsage.lastResetDate,
        }
      : undefined;
  return {
    ...candidate,
    ownerUserId: candidate.ownerUserId ?? null,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...rawPrefs,
      gender,
      ageGroup,
      language,
      chatLanguage,
      showTranslationHint:
        typeof rawPrefs.showTranslationHint === "boolean"
          ? rawPrefs.showTranslationHint
          : false,
      regionFilter,
    },
    relationships: Array.isArray(candidate.relationships) ? candidate.relationships : [],
    pastCharacterIds: Array.isArray(candidate.pastCharacterIds)
      ? candidate.pastCharacterIds
      : [],
    ...(usage ? { usage } : {}),
  };
}

export async function readAppData(): Promise<AppData | null> {
  const raw = await AsyncStorage.getItem(APP_DATA_KEY);
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = normalizeAppData(JSON.parse(raw));
  } catch {
    parsed = null;
  }
  if (!isAppData(parsed)) {
    console.warn("Saved Todagi data was unreadable; starting with fresh data.");
    await AsyncStorage.setItem(CORRUPT_BACKUP_KEY, raw);
    await AsyncStorage.removeItem(APP_DATA_KEY);
    return null;
  }
  const now = Date.now();
  return {
    ...parsed,
    relationships: parsed.relationships.map((relationship) => ({
      ...relationship,
      trialSecondsUsed:
        relationship.trialSecondsUsed ??
        Math.max(0, Math.floor((now - relationship.startedAt) / 1000)),
      trialActiveSince: relationship.trialActiveSince ?? null,
    })),
  };
}

export async function writeAppData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(APP_DATA_KEY, JSON.stringify(data));
}

export async function writeGuestBackup(data: AppData): Promise<void> {
  await AsyncStorage.setItem(GUEST_BACKUP_KEY, JSON.stringify(data));
}

export async function readGuestBackup(): Promise<AppData | null> {
  const raw = await AsyncStorage.getItem(GUEST_BACKUP_KEY);
  if (!raw) return null;
  const parsed: unknown = normalizeAppData(JSON.parse(raw));
  if (!isAppData(parsed)) throw new Error("Saved guest data is invalid.");
  return parsed;
}

export async function clearGuestBackup(): Promise<void> {
  await AsyncStorage.removeItem(GUEST_BACKUP_KEY);
}

export async function getGuestId(): Promise<string> {
  const existing = await AsyncStorage.getItem(GUEST_ID_KEY);
  if (existing) return existing;
  const created = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await AsyncStorage.setItem(GUEST_ID_KEY, created);
  return created;
}

export async function readSessionState(): Promise<SessionState | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionState> | null;
    if (!parsed || typeof parsed.screen !== "string") return null;
    return {
      screen: parsed.screen,
      activeRelationshipId:
        typeof parsed.activeRelationshipId === "string" ? parsed.activeRelationshipId : null,
    };
  } catch {
    return null;
  }
}

export async function writeSessionState(state: SessionState): Promise<void> {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors for session resume hint
  }
}
