import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_PREFERENCES, type AppData } from "./types";

const APP_DATA_KEY = "todagi.app-data.v1";
const GUEST_ID_KEY = "todagi.guest-id.v1";
const GUEST_BACKUP_KEY = "todagi.guest-backup.v1";

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AppData>;
  const preferences = candidate.preferences;
  return (
    !!preferences &&
    (candidate.ownerUserId === null || typeof candidate.ownerUserId === "string") &&
    typeof preferences === "object" &&
    typeof preferences.gateDone === "boolean" &&
    (preferences.gender === "female" || preferences.gender === "male") &&
    (preferences.ageGroup === "teen" ||
      preferences.ageGroup === "twenties" ||
      preferences.ageGroup === "forties") &&
    (preferences.language === "ko" || preferences.language === "en") &&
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
 * Older app versions saved data in a different shape. Fill in any missing
 * fields from defaults so an upgrade never locks the user out of the app.
 */
function normalizeAppData(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const candidate = value as Partial<AppData>;
  return {
    ...candidate,
    ownerUserId: candidate.ownerUserId ?? null,
    preferences: { ...DEFAULT_PREFERENCES, ...(candidate.preferences ?? {}) },
    relationships: Array.isArray(candidate.relationships) ? candidate.relationships : [],
    pastCharacterIds: Array.isArray(candidate.pastCharacterIds)
      ? candidate.pastCharacterIds
      : [],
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
    // Keep a copy of the unreadable data, then start fresh instead of
    // blocking the app on the loading screen forever.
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
  const parsed: unknown = JSON.parse(raw);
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
