import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import {
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
  type FirebaseStorage,
} from "firebase/storage";
import { Platform } from "react-native";
import { ADMIN_EMAIL } from "./config";
import { todayUtcDate } from "./pricing";
import type {
  BillingInterval,
  Character,
  Gender,
  Language,
  PricingRegion,
  RegionPack,
  SubscriptionState,
  UsageState,
} from "./types";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;

if (firebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
}

export { auth, db, storage };

export const cloudFunctionsConfigured = Boolean(
  process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_URL?.trim(),
);

const FUNCTIONS_BASE_URL =
  process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_URL?.replace(/\/$/, "") ||
  (firebaseConfig.projectId
    ? `https://asia-northeast3-${firebaseConfig.projectId}.cloudfunctions.net`
    : "");

function getApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "https://todagi.vercel.app";
    }
    return "";
  }
  return "https://todagi.vercel.app";
}

async function getIdToken(): Promise<string | null> {
  const user = auth?.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

async function callApi<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const token = await getIdToken();
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | ({ error?: string } & T)
    | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed (${response.status}).`);
  }
  if (!payload) throw new Error("Empty response from server.");
  return payload;
}

async function callFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  if (!firebaseConfigured || !FUNCTIONS_BASE_URL) {
    throw new Error("Firebase is not configured.");
  }
  const token = await getIdToken();
  const response = await fetch(`${FUNCTIONS_BASE_URL}/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | ({ error?: string } & T)
    | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed (${response.status}).`);
  }
  if (!payload) throw new Error("Empty response from server.");
  return payload;
}

export async function signInWithProvider(
  providerName: "google" | "apple",
): Promise<User | null> {
  if (!auth) {
    throw new Error("Firebase is not configured.");
  }
  if (Platform.OS !== "web") {
    throw new Error("Social sign-in on native requires the platform OAuth module. Use email sign-in or web.");
  }
  const provider =
    providerName === "google" ? new GoogleAuthProvider() : new OAuthProvider("apple.com");
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (!auth) throw new Error("Firebase is not configured.");
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  consents: boolean[],
): Promise<User> {
  if (!auth) throw new Error("Firebase is not configured.");
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await saveConsentToProfile(consents, result.user);
  return result.user;
}

export async function sendResetEmail(email: string): Promise<void> {
  if (!auth) throw new Error("Firebase is not configured.");
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function getIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  try {
    const tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims.admin === true) return true;
  } catch {
    // ignore claim error and check role doc
  }
  if (!db) return false;
  try {
    const snap = await getDoc(doc(db, "userRoles", user.uid));
    return snap.exists() && snap.data()?.role === "admin";
  } catch {
    return false;
  }
}

const PENDING_CONSENT_KEY = "todagi.pendingConsent";

export async function markConsentPending() {
  await AsyncStorage.setItem(PENDING_CONSENT_KEY, "1");
}

export async function saveConsentToProfile(
  consents: boolean[],
  explicitUser?: User,
): Promise<void> {
  if (!db || !auth) throw new Error("Firebase is not configured.");
  if (consents.length !== 4 || consents.some((value) => !value)) {
    throw new Error("All four required consent items must be accepted.");
  }
  const user = explicitUser ?? auth.currentUser;
  if (!user) throw new Error("A signed-in account is required to save consent.");
  await setDoc(
    doc(db, "profiles", user.uid),
    {
      consentAdult: true,
      consentAiCompanion: true,
      consentDataProcessing: true,
      consentMedicalLimit: true,
      consentedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function ensureConsentAfterLogin(userId: string): Promise<boolean> {
  if (!db) return false;
  const snap = await getDoc(doc(db, "profiles", userId));
  if (snap.exists() && snap.data()?.consentedAt) {
    await AsyncStorage.removeItem(PENDING_CONSENT_KEY);
    return true;
  }
  const pending = await AsyncStorage.getItem(PENDING_CONSENT_KEY);
  if (pending !== "1") return false;
  await saveConsentToProfile([true, true, true, true]);
  await AsyncStorage.removeItem(PENDING_CONSENT_KEY);
  return true;
}

export interface CloudProfile {
  nickname?: string;
  uiLocale?: Language;
  preferredChatLang?: Language;
  showTranslationHint?: boolean;
  autoVoice?: boolean;
  userAgeGroup?: "teen" | "twenties" | "forties";
  userGender?: Gender;
  consentedAt?: unknown;
}

export async function loadCloudProfile(userId: string): Promise<CloudProfile | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, "profiles", userId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      nickname: typeof d.nickname === "string" ? d.nickname : undefined,
      uiLocale:
        d.uiLocale === "ko" ||
        d.uiLocale === "en" ||
        d.uiLocale === "ja" ||
        d.uiLocale === "zh-CN" ||
        d.uiLocale === "id" ||
        d.uiLocale === "es"
          ? d.uiLocale
          : undefined,
      preferredChatLang:
        d.preferredChatLang === "ko" ||
        d.preferredChatLang === "en" ||
        d.preferredChatLang === "ja" ||
        d.preferredChatLang === "zh-CN" ||
        d.preferredChatLang === "id" ||
        d.preferredChatLang === "es"
          ? d.preferredChatLang
          : undefined,
      showTranslationHint:
        typeof d.showTranslationHint === "boolean" ? d.showTranslationHint : undefined,
      autoVoice: typeof d.autoVoice === "boolean" ? d.autoVoice : undefined,
      userAgeGroup:
        d.userAgeGroup === "teen" || d.userAgeGroup === "twenties" || d.userAgeGroup === "forties"
          ? d.userAgeGroup
          : undefined,
      userGender: d.userGender === "female" || d.userGender === "male" ? d.userGender : undefined,
      consentedAt: d.consentedAt ?? null,
    };
  } catch (error) {
    console.warn("Could not load cloud profile:", error);
    return null;
  }
}

export async function syncProfilePreferences(input: {
  nickname: string;
  uiLocale: Language;
  preferredChatLang: Language;
  showTranslationHint: boolean;
  autoVoice: boolean;
  userAgeGroup?: "teen" | "twenties" | "forties" | null;
  userGender?: Gender | null;
}): Promise<void> {
  if (!db || !auth?.currentUser) return;
  await setDoc(
    doc(db, "profiles", auth.currentUser.uid),
    {
      nickname: input.nickname.slice(0, 30),
      uiLocale: input.uiLocale,
      preferredChatLang: input.preferredChatLang,
      showTranslationHint: input.showTranslationHint,
      autoVoice: input.autoVoice,
      ...(input.userAgeGroup ? { userAgeGroup: input.userAgeGroup } : {}),
      ...(input.userGender ? { userGender: input.userGender } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** Saves the user's own age group and gender to their profile (owner-only). */
export async function syncProfileDemographics(input: {
  userAgeGroup: "teen" | "twenties" | "forties";
  userGender: Gender;
}): Promise<void> {
  if (!db || !auth?.currentUser) return;
  await setDoc(
    doc(db, "profiles", auth.currentUser.uid),
    {
      userAgeGroup: input.userAgeGroup,
      userGender: input.userGender,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export interface EditableCharacterContent {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  photoUrl: string | null;
  gender: Gender;
  ageGroup?: "teen" | "twenties" | "forties";
  regionPack?: RegionPack;
  appearance?: string;
  translations?: Character["translations"];
  supportedLangs?: Language[];
  voiceId?: string;
  isPet?: boolean;
  adminOnly?: boolean;
}

export async function loadEditableCharacterContent(
  includeAdminOnly = false,
): Promise<EditableCharacterContent[]> {
  if (!db) throw new Error("Firebase is not configured.");
  const col = collection(db, "characters");
  const snap = await getDocs(
    includeAdminOnly ? col : query(col, where("adminOnly", "==", false)),
  );
  return snap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: docSnap.id,
      name: String(d.name ?? docSnap.id),
      personality: String(d.personality ?? ""),
      bio: String(d.bio ?? ""),
      toneGuide: String(d.toneGuide ?? ""),
      photoUrl: typeof d.photoUrl === "string" ? d.photoUrl : null,
      gender: d.gender === "male" ? "male" : "female",
      ageGroup:
        d.ageGroup === "teen" || d.ageGroup === "forties" ? d.ageGroup : "twenties",
      regionPack:
        d.regionPack === "en" ||
        d.regionPack === "jp" ||
        d.regionPack === "zh" ||
        d.regionPack === "id" ||
        d.regionPack === "es"
          ? d.regionPack
          : "kr",
      appearance: typeof d.appearance === "string" ? d.appearance : undefined,
      translations: d.translations as Character["translations"],
      supportedLangs: Array.isArray(d.supportedLangs) ? (d.supportedLangs as Language[]) : undefined,
      voiceId: typeof d.voiceId === "string" ? d.voiceId : undefined,
      isPet: d.isPet === true,
      adminOnly: d.adminOnly === true,
    };
  });
}

export async function uploadCharacterPhoto(
  characterId: string,
  photo: ArrayBuffer,
  contentType: string,
): Promise<string> {
  if (!storage) throw new Error("Firebase is not configured.");
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const extension = extensions[contentType];
  if (!extension) throw new Error("JPG, PNG, WebP or GIF image required.");
  if (photo.byteLength > 5 * 1024 * 1024) {
    throw new Error("Image must be 5MB or smaller.");
  }
  const photoRef = ref(storage, `character-photos/${characterId}/profile.${extension}`);
  await uploadBytes(photoRef, new Uint8Array(photo), { contentType });
  const url = await getDownloadURL(photoRef);
  return `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`;
}

export async function saveEditableCharacterContent(
  character: EditableCharacterContent,
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const docRef = doc(db, "characters", character.id);
  const existing = await getDoc(docRef);
  if (!existing.exists()) {
    throw new Error("Character seed data is missing in Firestore.");
  }
  const ageGroup =
    character.ageGroup ??
    (existing.data()?.ageGroup === "teen" || existing.data()?.ageGroup === "forties"
      ? existing.data().ageGroup
      : "twenties");
  await updateDoc(docRef, {
    name: character.name,
    personality: character.personality,
    bio: character.bio,
    toneGuide: character.toneGuide,
    gender: character.gender,
    photoUrl: character.photoUrl,
    voiceId: `${character.gender}-${ageGroup}`,
    updatedAt: serverTimestamp(),
  });
}

export async function seedCharactersToCloud(characters: Character[]): Promise<number> {
  if (!db) throw new Error("Firebase is not configured.");
  const batch = writeBatch(db);
  let count = 0;
  for (const c of characters) {
    if (!c.id || !c.name) continue;
    const charRef = doc(db, "characters", c.id);
    batch.set(
      charRef,
      {
        name: String(c.name).slice(0, 40),
        personality: String(c.personality ?? "").slice(0, 200),
        bio: String(c.bio ?? "").slice(0, 500),
        toneGuide: String(c.toneGuide ?? "").slice(0, 1000),
        gender: c.gender === "male" ? "male" : "female",
        ageGroup:
          c.ageGroup === "teen" || c.ageGroup === "forties" ? c.ageGroup : "twenties",
        regionPack:
          c.regionPack === "en" ||
          c.regionPack === "jp" ||
          c.regionPack === "zh" ||
          c.regionPack === "id" ||
          c.regionPack === "es"
            ? c.regionPack
            : "kr",
        appearance: c.appearance ? String(c.appearance).slice(0, 500) : "",
        supportedLangs: Array.isArray(c.supportedLangs)
          ? c.supportedLangs.slice(0, 10)
          : ["ko", "en", "ja", "zh-CN", "id", "es"],
        translations: c.translations ?? {},
        voiceId: String(c.voice ?? `${c.gender}-${c.ageGroup}`).slice(0, 100),
        photoUrl: c.photoUrl ?? null,
        isPet: c.isPet === true,
        adminOnly: c.adminOnly === true,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    count += 1;
  }
  await batch.commit();
  return count;
}

export interface CloudConversation {
  id: string;
  characterId: string;
  status: "trial" | "confirmed";
  startedAtMs: number;
  trialSecondsUsed: number;
  trialActiveSinceMs: number | null;
  memoryNote: string;
  userMessageCount: number;
}

export interface CloudMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  hint?: string;
  createdAtMs: number;
}

export interface CloudAppData {
  relationships: Array<{
    id: string;
    characterId: string;
    status: "trial" | "confirmed";
    startedAt: number;
    trialSecondsUsed: number;
    trialActiveSince: number | null;
    messages: Array<{
      id: string;
      role: "user" | "assistant";
      content: string;
      hint?: string;
      createdAt: number;
    }>;
    memory: string;
  }>;
  pastCharacterIds: string[];
}

export async function createCloudRelationship(
  characterId: string,
  chatLanguage: Language,
  fallbackBio?: string,
): Promise<{ relationship: CloudConversation; messages: CloudMessage[] }> {
  return callFunction<{ relationship: CloudConversation; messages: CloudMessage[] }>(
    "startChat",
    { characterId, chatLanguage, fallbackBio },
  );
}

export async function confirmCloudFriend(relationshipId: string): Promise<void> {
  await callFunction<{ ok: boolean }>("confirmFriend", { relationshipId });
}

export async function pauseCloudTrial(relationshipId: string): Promise<number> {
  const result = await callFunction<{ trialSecondsUsed: number }>("pauseTrial", {
    relationshipId,
  });
  return result.trialSecondsUsed;
}

export async function resumeCloudTrial(relationshipId: string): Promise<number | null> {
  try {
    const result = await callFunction<{ trialActiveSinceMs: number }>("resumeTrial", {
      relationshipId,
    });
    return result.trialActiveSinceMs;
  } catch (error) {
    if (error instanceof Error && error.message.includes("trial_expired")) {
      return null;
    }
    throw error;
  }
}

export async function endCloudRelationship(relationshipId: string): Promise<void> {
  await callFunction<{ ok: boolean }>("endChat", { relationshipId });
}

export async function clearCloudMemory(relationshipId: string): Promise<void> {
  if (!db || !auth?.currentUser) return;
  await updateDoc(
    doc(db, "users", auth.currentUser.uid, "relationships", relationshipId),
    { memoryNote: "", updatedAt: serverTimestamp() },
  );
}

export async function loadCloudData(userId: string): Promise<CloudAppData> {
  if (!db) throw new Error("Firebase is not configured.");
  const relSnap = await getDocs(
    query(
      collection(db, "users", userId, "relationships"),
      orderBy("updatedAt", "desc"),
    ),
  );
  const relationships: CloudAppData["relationships"] = [];
  for (const relDoc of relSnap.docs) {
    const r = relDoc.data();
    const msgSnap = await getDocs(
      query(
        collection(db, "users", userId, "relationships", relDoc.id, "messages"),
        orderBy("createdAtMs", "asc"),
      ),
    );
    relationships.push({
      id: relDoc.id,
      characterId: String(r.characterId ?? ""),
      status: r.status === "confirmed" ? "confirmed" : "trial",
      startedAt: typeof r.startedAtMs === "number" ? r.startedAtMs : Date.now(),
      trialSecondsUsed: typeof r.trialSecondsUsed === "number" ? r.trialSecondsUsed : 0,
      trialActiveSince:
        typeof r.trialActiveSinceMs === "number" ? r.trialActiveSinceMs : null,
      messages: msgSnap.docs.map((m) => {
        const md = m.data();
        return {
          id: m.id,
          role: md.role === "user" ? "user" : "assistant",
          content: String(md.content ?? ""),
          ...(typeof md.hint === "string" && md.hint ? { hint: md.hint } : {}),
          createdAt: typeof md.createdAtMs === "number" ? md.createdAtMs : Date.now(),
        };
      }),
      memory: typeof r.memoryNote === "string" ? r.memoryNote : "",
    });
  }
  const pastSnap = await getDocs(collection(db, "users", userId, "pastFriends"));
  return {
    relationships,
    pastCharacterIds: pastSnap.docs.map((d) => d.id),
  };
}

export async function migrateGuestData(input: {
  guestId: string;
  relationships: Array<{
    characterId: string;
    status: "trial" | "confirmed";
    startedAt: number;
    trialSecondsUsed: number;
    trialActiveSince: number | null;
    memory: string;
    messages: Array<{ role: "user" | "assistant"; content: string; createdAt: number; hint?: string }>;
  }>;
  pastCharacterIds: string[];
}): Promise<void> {
  const seen = new Set<string>();
  const relationships = [...input.relationships]
    .sort((a, b) =>
      a.status === b.status ? b.startedAt - a.startedAt : a.status === "confirmed" ? -1 : 1,
    )
    .filter((r) => {
      if (seen.has(r.characterId)) return false;
      seen.add(r.characterId);
      return true;
    })
    .slice(0, 2)
    .map((r) => ({
      ...r,
      memory: r.memory.slice(0, 3500),
      messages: r.messages
        .filter((m) => m.content.trim().length > 0 && Number.isFinite(m.createdAt))
        .map((m) => ({ ...m, content: m.content.slice(0, 1000) }))
        .slice(-500),
    }));
  await callFunction<{ ok: boolean }>("migrateGuest", {
    guestId: input.guestId,
    relationships,
    pastCharacterIds: input.pastCharacterIds.slice(-64),
  });
}

export async function sendChatRequest(input: {
  relationshipId: string;
  characterId: string;
  character?: {
    id: string;
    name: string;
    personality: string;
    bio: string;
    toneGuide?: string;
    gender: Gender;
    ageGroup: "teen" | "twenties" | "forties";
    regionPack: RegionPack;
    appearance?: string;
    translations?: Character["translations"];
    isPet?: boolean;
    adminOnly?: boolean;
  };
  content: string;
  guestId: string;
  nickname: string;
  language: Language;
  uiLocale: Language;
  showTranslationHint: boolean;
  memory: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  tier?: "free" | "pro" | "plus";
  longTermMemory?: boolean;
  userAgeGroup?: "teen" | "twenties" | "forties" | null;
  userGender?: Gender | null;
}): Promise<{ reply: string; hint?: string }> {
  const result = await callApi<{ reply?: string; hint?: string }>("/api/chat", input);
  if (!result.reply || !result.reply.trim()) {
    throw new Error("The chat service returned an empty reply.");
  }
  return { reply: result.reply, hint: result.hint };
}

export async function summarizeChat(input: {
  relationshipId: string;
  characterId: string;
  guestId: string;
  language: Language;
  memory: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<string> {
  const result = await callApi<{ memory?: string }>("/api/chat", {
    ...input,
    action: "summarize",
  });
  return result.memory ?? "";
}

export async function submitCloudReport(input: {
  relationshipId: string;
  characterId: string;
  messageId: string;
  content: string;
  reason: string;
  guestId: string;
}): Promise<void> {
  await callFunction<{ ok: boolean }>("report", input);
}

export async function deleteCloudAccount(): Promise<void> {
  await callFunction<{ ok: boolean }>("deleteAccount", {});
  await signOutUser();
}

export async function transcribeAudioWithGoogle(input: {
  audioBase64: string;
  mimeType: string;
  language: Language;
}): Promise<string> {
  const result = await callApi<{ text?: string }>("/api/voice-stt", input);
  if (!result.text || !result.text.trim()) {
    throw new Error("No speech was recognized.");
  }
  return result.text.trim();
}

/**
 * Returns an audio source for Google Voice TTS (gemini-3.8-flash-lite-tts).
 * Signed-in users route through Firebase Cloud Function `voiceTts` so daily
 * TTS character quotas are enforced authoritatively server-side.
 */
export async function getReplyAudioSource(input: {
  text: string;
  voiceId: string;
  language: Language;
}): Promise<{
  uri: string;
  headers?: Record<string, string>;
  charsUsed?: number;
  charsLimit?: number;
}> {
  const token = await getIdToken();
  const headers: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};
  const useCloudFunction = Boolean(firebaseConfigured && auth?.currentUser && FUNCTIONS_BASE_URL);
  const endpoint = useCloudFunction
    ? `${FUNCTIONS_BASE_URL}/voiceTts`
    : `${getApiBaseUrl()}/api/voice-tts`;

  if (Platform.OS === "web") {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      const result: unknown = await response.json().catch(() => null);
      const message =
        result && typeof result === "object" && "error" in result
          ? String((result as { error: unknown }).error)
          : "Voice generation failed.";
      throw new Error(message);
    }
    const usedRaw = response.headers.get("X-TTS-Chars-Used");
    const limitRaw = response.headers.get("X-TTS-Chars-Limit");
    return {
      uri: URL.createObjectURL(await response.blob()),
      ...(usedRaw !== null && Number.isFinite(Number(usedRaw)) ? { charsUsed: Number(usedRaw) } : {}),
      ...(limitRaw !== null && Number.isFinite(Number(limitRaw)) ? { charsLimit: Number(limitRaw) } : {}),
    };
  }

  const params = new URLSearchParams({
    text: input.text.slice(0, 600),
    voiceId: input.voiceId,
    language: input.language,
  });
  return { uri: `${endpoint}?${params.toString()}`, headers };
}

export async function loadUserSubscription(userId: string): Promise<SubscriptionState> {
  const fallback: SubscriptionState = {
    tier: "free",
    status: "free",
    pricingRegion: "tier1_usd",
    interval: null,
    currentPeriodEndMs: null,
    cancelAtPeriodEnd: false,
    hasStripeCustomer: false,
  };
  if (!db) return fallback;
  try {
    const snap = await getDoc(doc(db, "users", userId, "billing", "subscription"));
    if (!snap.exists()) return fallback;
    const d = snap.data();
    const rawTier = d.tier === "plus" || d.tier === "pro" ? d.tier : "free";
    const status =
      d.status === "active" ||
      d.status === "trialing" ||
      d.status === "past_due" ||
      d.status === "canceled"
        ? d.status
        : "free";
    const currentPeriodEndMs =
      typeof d.currentPeriodEndMs === "number" ? d.currentPeriodEndMs : null;
    const expired =
      (status === "canceled" || status === "past_due") &&
      currentPeriodEndMs !== null &&
      currentPeriodEndMs < Date.now();
    const pricingRegion: PricingRegion =
      d.pricingRegion === "tier2_krw" ||
      d.pricingRegion === "tier2_jpy" ||
      d.pricingRegion === "tier3_usd"
        ? d.pricingRegion
        : "tier1_usd";
    return {
      tier: expired || status === "free" ? "free" : rawTier,
      status: expired ? "canceled" : status,
      pricingRegion,
      interval: d.interval === "month" || d.interval === "year" ? d.interval : null,
      currentPeriodEndMs,
      cancelAtPeriodEnd: d.cancelAtPeriodEnd === true,
      hasStripeCustomer: typeof d.stripeCustomerId === "string" && d.stripeCustomerId.length > 0,
    };
  } catch (error) {
    console.warn("Could not load subscription:", error);
    return fallback;
  }
}

export async function loadUserUsage(userId: string): Promise<UsageState> {
  const today = todayUtcDate();
  const empty: UsageState = { dailyTurnCount: 0, dailyTtsChars: 0, lastResetDate: today };
  if (!db) return empty;
  try {
    const snap = await getDoc(doc(db, "users", userId, "billing", "usage"));
    if (!snap.exists()) return empty;
    const d = snap.data();
    if (d.lastResetDate !== today) return empty;
    return {
      dailyTurnCount: typeof d.dailyTurnCount === "number" ? Math.max(0, d.dailyTurnCount) : 0,
      dailyTtsChars: typeof d.dailyTtsChars === "number" ? Math.max(0, d.dailyTtsChars) : 0,
      lastResetDate: today,
    };
  } catch (error) {
    console.warn("Could not load usage:", error);
    return empty;
  }
}

export async function loadUserCustomFriends(userId: string): Promise<Character[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, "users", userId, "customFriends"));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const gender: Gender = d.gender === "male" ? "male" : "female";
      const ageGroup =
        d.ageGroup === "teen" || d.ageGroup === "forties" ? d.ageGroup : "twenties";
      const regionPack: RegionPack =
        d.regionPack === "en" ||
        d.regionPack === "jp" ||
        d.regionPack === "zh" ||
        d.regionPack === "id" ||
        d.regionPack === "es"
          ? d.regionPack
          : "kr";
      const photoUrl = typeof d.photoUrl === "string" && d.photoUrl ? d.photoUrl : null;
      return {
        id: docSnap.id,
        name: String(d.name ?? docSnap.id),
        personality: String(d.personality ?? ""),
        bio: String(d.bio ?? ""),
        toneGuide: String(d.toneGuide ?? ""),
        photoUrl,
        gender,
        ageGroup,
        regionPack,
        voice: typeof d.voiceId === "string" ? d.voiceId : `${gender}-${ageGroup}`,
        photo: photoUrl ? { uri: photoUrl } : require("../assets/logo-mark.png"),
        isCustom: true,
        ownerUserId: userId,
        editCountThisMonth: typeof d.editCountThisMonth === "number" ? d.editCountThisMonth : 0,
        editMonthKey: typeof d.editMonthKey === "string" ? d.editMonthKey : "",
        createdAt: typeof d.createdAtMs === "number" ? d.createdAtMs : Date.now(),
      };
    });
  } catch (error) {
    console.warn("Could not load custom friends:", error);
    return [];
  }
}

export async function uploadCustomFriendPhoto(
  userId: string,
  friendId: string,
  photo: ArrayBuffer,
  contentType: string,
): Promise<string> {
  if (!storage) throw new Error("Firebase is not configured.");
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const extension = extensions[contentType];
  if (!extension) throw new Error("JPG, PNG, WebP or GIF image required.");
  if (photo.byteLength > 5 * 1024 * 1024) {
    throw new Error("Image must be 5MB or smaller.");
  }
  const photoRef = ref(storage, `custom-friend-photos/${userId}/${friendId}/profile.${extension}`);
  await uploadBytes(photoRef, new Uint8Array(photo), { contentType });
  const url = await getDownloadURL(photoRef);
  return `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`;
}

export async function saveCustomFriendCloud(input: {
  id?: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  gender: Gender;
  ageGroup: "teen" | "twenties" | "forties";
  regionPack: RegionPack;
  photoUrl?: string | null;
}): Promise<{
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  gender: Gender;
  ageGroup: "teen" | "twenties" | "forties";
  regionPack: RegionPack;
  photoUrl: string | null;
  voiceId: string;
  editCountThisMonth: number;
  editMonthKey: string;
  createdAt: number;
}> {
  const result = await callFunction<{
    ok: boolean;
    friend: {
      id: string;
      name: string;
      personality: string;
      bio: string;
      toneGuide: string;
      gender: Gender;
      ageGroup: "teen" | "twenties" | "forties";
      regionPack: RegionPack;
      photoUrl: string | null;
      voiceId: string;
      editCountThisMonth: number;
      editMonthKey: string;
      createdAt: number;
    };
  }>("saveCustomFriend", input);
  return result.friend;
}

export async function deleteCustomFriendCloud(friendId: string): Promise<void> {
  await callFunction<{ ok: boolean }>("deleteCustomFriend", { friendId });
}

export async function createStripeCheckoutSession(input: {
  tier: "pro" | "plus";
  interval: BillingInterval;
  pricingRegion: PricingRegion;
}): Promise<string> {
  const result = await callFunction<{ url: string }>("createStripeCheckout", input);
  if (!result.url) throw new Error("Checkout URL missing.");
  return result.url;
}

export async function createStripePortalSession(): Promise<string> {
  const result = await callFunction<{ url: string }>("createStripePortal", {});
  if (!result.url) throw new Error("Portal URL missing.");
  return result.url;
}

export async function recordTurnUsageCloud(): Promise<{
  allowed: boolean;
  dailyTurnCount: number;
  dailyTurnLimit: number;
  lastResetDate: string;
}> {
  const token = await getIdToken();
  const response = await fetch(`${FUNCTIONS_BASE_URL}/recordTurnUsage`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({}),
  });
  const payload = (await response.json().catch(() => null)) as
    | {
        allowed?: boolean;
        dailyTurnCount?: number;
        dailyTurnLimit?: number;
        lastResetDate?: string;
        error?: string;
      }
    | null;
  if (response.status === 429) {
    return {
      allowed: false,
      dailyTurnCount: payload?.dailyTurnCount ?? 15,
      dailyTurnLimit: payload?.dailyTurnLimit ?? 15,
      lastResetDate: payload?.lastResetDate ?? todayUtcDate(),
    };
  }
  if (!response.ok || !payload) {
    throw new Error(payload?.error || `Request failed (${response.status}).`);
  }
  return {
    allowed: payload.allowed !== false,
    dailyTurnCount: payload.dailyTurnCount ?? 0,
    dailyTurnLimit: payload.dailyTurnLimit ?? 15,
    lastResetDate: payload.lastResetDate ?? todayUtcDate(),
  };
}

export async function syncAdminCloud(): Promise<{
  ok: boolean;
  claimsSynced: boolean;
  stats: {
    characterCount: number;
    reportCount: number;
    activePro: number;
    activePlus: number;
    memberStats?: {
      totalProfiles: number;
      ageCounts: { teen: number; twenties: number; forties: number; unset: number };
      genderCounts: { female: number; male: number; unset: number };
    };
  };
}> {
  return callFunction("syncAdmin", {});
}
