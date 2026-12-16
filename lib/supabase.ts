import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createClient,
  FunctionsHttpError,
  type Provider,
  type Session,
} from "@supabase/supabase-js";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { Gender } from "./types";

WebBrowser.maybeCompleteAuthSession();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: Platform.OS === "web",
          flowType: "pkce",
        },
      })
    : null;

export async function signInWithProvider(
  provider: Provider,
): Promise<Session | null> {
  if (!supabase) {
    throw new Error("Supabase is not configured. Add the public URL and anon key.");
  }

  const redirectTo = Linking.createURL("auth/callback");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: Platform.OS !== "web" },
  });
  if (error) throw error;
  if (Platform.OS === "web") return null;
  if (!data.url) throw new Error("The identity provider returned no login URL.");

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success" || !result.url) return null;

  const authCode = new URL(result.url).searchParams.get("code");
  if (!authCode) throw new Error("The provider callback did not include an auth code.");
  const { data: sessionData, error: sessionError } =
    await supabase.auth.exchangeCodeForSession(authCode);
  if (sessionError) throw sessionError;
  return sessionData.session;
}

export async function getIsAdmin(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.role === "admin";
}

export interface EditableCharacterContent {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  photoUrl: string | null;
  gender: Gender;
}

export async function loadEditableCharacterContent(): Promise<EditableCharacterContent[]> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("characters")
    .select("id,name,personality,bio,tone_guide,photo_url,gender")
    .order("id");
  if (error) throw error;
  return data.map((character) => ({
    id: character.id,
    name: character.name,
    personality: character.personality,
    bio: character.bio,
    toneGuide: character.tone_guide,
    photoUrl: character.photo_url,
    gender: character.gender === "male" ? "male" : "female",
  }));
}

export async function uploadCharacterPhoto(
  characterId: string,
  photo: ArrayBuffer,
  contentType: string,
): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const extension = extensions[contentType];
  if (!extension) throw new Error("JPG, PNG, WebP 또는 GIF 사진을 선택해 주세요.");
  if (photo.byteLength > 5 * 1024 * 1024) {
    throw new Error("사진은 5MB 이하만 업로드할 수 있어요.");
  }

  const path = `${characterId}/profile.${extension}`;
  const { error } = await supabase.storage
    .from("character-photos")
    .upload(path, photo, { contentType, upsert: true });
  if (error) throw error;
  const publicUrl = supabase.storage.from("character-photos").getPublicUrl(path).data.publicUrl;
  return `${publicUrl}?v=${Date.now()}`;
}

export async function saveEditableCharacterContent(
  character: EditableCharacterContent,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: currentRow, error: currentError } = await supabase
    .from("characters")
    .select("gender,age_group")
    .eq("id", character.id)
    .maybeSingle();
  if (currentError) throw currentError;
  if (!currentRow) {
    throw new Error("캐릭터 기본 데이터가 없습니다. Supabase에 seed 데이터를 먼저 등록해 주세요.");
  }
  const genderChange: Record<string, unknown> = {};
  if (currentRow.gender !== character.gender) {
    // (gender, age_group, sort_order) must stay unique, so the friend goes to
    // the end of the other gender's list, and gets that gender's voice.
    const { data: last, error: lastError } = await supabase
      .from("characters")
      .select("sort_order")
      .eq("gender", character.gender)
      .eq("age_group", currentRow.age_group)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw lastError;
    genderChange.gender = character.gender;
    genderChange.sort_order = (last?.sort_order ?? 0) + 1;
    genderChange.voice_id = `${character.gender}-${currentRow.age_group}`;
  }
  const { data, error } = await supabase
    .from("characters")
    .update({
      name: character.name,
      personality: character.personality,
      bio: character.bio,
      tone_guide: character.toneGuide,
      photo_url: character.photoUrl,
      ...genderChange,
    })
    .eq("id", character.id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error("캐릭터 기본 데이터가 없습니다. Supabase에 seed 데이터를 먼저 등록해 주세요.");
  }
}

export interface CloudConversation {
  id: string;
  character_id: string;
  status: "trial" | "confirmed";
  started_at: string;
  trial_seconds_used: number;
  trial_active_since: string | null;
  memory_note: string;
  user_message_count: number;
}

export interface CloudMessage {
  id: string;
  relationship_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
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
      createdAt: number;
    }>;
    memory: string;
  }>;
  pastCharacterIds: string[];
}

export async function saveConsentToProfile(consents: boolean[]) {
  if (!supabase) throw new Error("Supabase is not configured.");
  if (consents.length !== 4 || consents.some((value) => !value)) {
    throw new Error("All four required consent items must be accepted.");
  }
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const user = sessionData.session?.user;
  if (!user) throw new Error("A signed-in account is required to save consent.");
  const { data, error } = await supabase
    .from("profiles")
    .update({
      consent_adult: true,
      consent_ai_companion: true,
      consent_data_processing: true,
      consent_medical_limit: true,
      consented_at: new Date().toISOString(),
    })
    .eq("id", user.id)
    .select("id");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("Consent could not be saved: no profile row for this account.");
  }
}

const PENDING_CONSENT_KEY = "todagi.pendingConsent";

/** Remembers that the user ticked all consent boxes before a web OAuth redirect. */
export async function markConsentPending() {
  await AsyncStorage.setItem(PENDING_CONSENT_KEY, "1");
}

/**
 * Runs after every sign-in, including the return from a web OAuth redirect,
 * where the code after signInWithProvider() never runs. Saves the consent the
 * user gave before leaving. Returns false when the account still has none.
 */
export async function ensureConsentAfterLogin(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("consented_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (profile?.consented_at) {
    await AsyncStorage.removeItem(PENDING_CONSENT_KEY);
    return true;
  }
  const pending = await AsyncStorage.getItem(PENDING_CONSENT_KEY);
  if (pending !== "1") return false;
  await saveConsentToProfile([true, true, true, true]);
  await AsyncStorage.removeItem(PENDING_CONSENT_KEY);
  return true;
}

export async function createCloudRelationship(
  characterId: string,
): Promise<{
  relationship: CloudConversation;
  messages: CloudMessage[];
}> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.functions.invoke<{
    relationship: CloudConversation;
    messages: CloudMessage[];
  }>("start-chat", { body: { characterId } });
  if (error instanceof FunctionsHttpError) {
    const result: unknown = await error.context.json().catch(() => null);
    if (
      result &&
      typeof result === "object" &&
      "error" in result &&
      typeof result.error === "string"
    ) {
      throw new Error(result.error);
    }
  }
  if (error) throw error;
  if (!data?.relationship || !Array.isArray(data.messages)) {
    throw new Error("The chat service returned invalid conversation data.");
  }
  return data;
}

export async function confirmCloudFriend(relationshipId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.rpc("confirm_friend", {
    _relationship_id: relationshipId,
  });
  if (error) throw error;
}

export async function pauseCloudTrial(relationshipId: string): Promise<number> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("pause_trial", {
    _relationship_id: relationshipId,
  });
  if (error) throw error;
  if (typeof data !== "number") {
    throw new Error("The trial timer service returned invalid data.");
  }
  return data;
}

export async function resumeCloudTrial(relationshipId: string): Promise<number | null> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("resume_trial", {
    _relationship_id: relationshipId,
  });
  if (error) {
    if (error.message.includes("trial_expired")) return null;
    throw error;
  }
  if (data === null) return null;
  const timestamp = Date.parse(String(data));
  if (!Number.isFinite(timestamp)) {
    throw new Error("The trial timer service returned invalid data.");
  }
  return timestamp;
}

export async function loadCloudData(): Promise<CloudAppData> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: relationships, error: relationshipError } = await supabase
    .from("relationships")
    .select("id,character_id,status,started_at,trial_seconds_used,trial_active_since,memory_note,user_message_count")
    .order("updated_at", { ascending: false });
  if (relationshipError) throw relationshipError;

  const relationshipIds = relationships.map((item) => item.id);
  let messages: CloudMessage[] = [];
  if (relationshipIds.length > 0) {
    const { data, error } = await supabase
      .from("messages")
      .select("id,relationship_id,role,content,created_at")
      .in("relationship_id", relationshipIds)
      .order("created_at", { ascending: true })
      .limit(1000);
    if (error) throw error;
    messages = data;
  }

  const { data: pastFriends, error: pastError } = await supabase
    .from("past_friends")
    .select("character_id")
    .order("left_at", { ascending: false });
  if (pastError) throw pastError;

  return {
    relationships: relationships.map((relationship) => ({
      id: relationship.id,
      characterId: relationship.character_id,
      status: relationship.status,
      startedAt: new Date(relationship.started_at).getTime(),
      trialSecondsUsed: relationship.trial_seconds_used,
      trialActiveSince: relationship.trial_active_since
        ? new Date(relationship.trial_active_since).getTime()
        : null,
      messages: messages
        .filter((message) => message.relationship_id === relationship.id)
        .map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
          createdAt: new Date(message.created_at).getTime(),
        })),
      memory: relationship.memory_note,
    })),
    pastCharacterIds: pastFriends.map((item) => item.character_id),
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
    messages: Array<{ role: "user" | "assistant"; content: string; createdAt: number }>;
  }>;
  pastCharacterIds: string[];
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.functions.invoke("migrate-guest", {
    body: fitGuestDataToServerLimits(input),
  });
  if (error) throw await readableFunctionError(error);
}

/** Turns "Edge Function returned a non-2xx status code" into the server's own message. */
export async function readableFunctionError(error: unknown): Promise<Error> {
  if (error instanceof FunctionsHttpError) {
    const result: unknown = await error.context.json().catch(() => null);
    if (result && typeof result === "object" && "error" in result && typeof result.error === "string") {
      return new Error(result.error);
    }
  }
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * migrate-guest rejects the whole transfer when anything is over its limits
 * (more than 2 friends, a message over 1,000 characters, a memory over 3,500,
 * more than 500 messages). Trim to those limits so the transfer goes through;
 * the untrimmed data stays in the local guest backup.
 */
function fitGuestDataToServerLimits<
  T extends {
    relationships: Array<{
      characterId: string;
      status: "trial" | "confirmed";
      startedAt: number;
      memory: string;
      messages: Array<{ role: "user" | "assistant"; content: string; createdAt: number }>;
    }>;
    pastCharacterIds: string[];
  },
>(input: T): T {
  const seen = new Set<string>();
  const relationships = [...input.relationships]
    .sort((a, b) =>
      a.status === b.status ? b.startedAt - a.startedAt : a.status === "confirmed" ? -1 : 1,
    )
    .filter((relationship) => {
      if (seen.has(relationship.characterId)) return false;
      seen.add(relationship.characterId);
      return true;
    })
    .slice(0, 2)
    .map((relationship) => ({
      ...relationship,
      memory: relationship.memory.slice(0, 3500),
      messages: relationship.messages
        .filter((message) => message.content.trim().length > 0 && Number.isFinite(message.createdAt))
        .map((message) => ({ ...message, content: message.content.slice(0, 1000) }))
        .slice(-500),
    }));
  return {
    ...input,
    relationships,
    pastCharacterIds: input.pastCharacterIds.slice(-48),
  };
}

export async function sendChatRequest(input: {
  relationshipId: string;
  characterId: string;
  content: string;
  guestId: string;
  nickname: string;
  language: "ko" | "en";
  memory: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase is not configured. Chat requires the backend setup.");
  }
  const { data, error } = await supabase.functions.invoke("chat", {
    body: input,
  });
  if (error instanceof FunctionsHttpError) {
    const result: unknown = await error.context.json();
    if (
      result &&
      typeof result === "object" &&
      "error" in result &&
      typeof result.error === "string"
    ) {
      throw new Error(result.error);
    }
  }
  if (error) throw error;
  if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
    throw new Error("The chat service returned an empty reply.");
  }
  return data.reply;
}

/**
 * Asks the server to sum up the conversation's key points. Signed-in users'
 * notes are saved on the server; the returned text is kept locally as well.
 */
export async function summarizeChat(input: {
  relationshipId: string;
  characterId: string;
  guestId: string;
  language: "ko" | "en";
  memory: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.functions.invoke("chat", {
    body: { ...input, action: "summarize" },
  });
  if (error) throw await readableFunctionError(error);
  if (!data || typeof data.memory !== "string") {
    throw new Error("The summary service returned nothing.");
  }
  return data.memory;
}

/**
 * Returns an audio source for the ElevenLabs voice of a reply, ready for
 * expo-audio's createAudioPlayer. Web gets a blob URL (POST); native streams
 * the function URL directly with auth headers (GET).
 */
export async function getReplyAudioSource(input: {
  text: string;
  voiceId: string;
  guestId: string;
}): Promise<{ uri: string; headers?: Record<string, string> }> {
  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase is not configured. Voice requires the backend setup.");
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token ?? supabaseAnonKey;
  const headers = { Authorization: `Bearer ${token}`, apikey: supabaseAnonKey };
  const endpoint = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/voice-tts`;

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
          : "음성을 만들지 못했어요.";
      throw new Error(message);
    }
    return { uri: URL.createObjectURL(await response.blob()) };
  }

  const params = new URLSearchParams({
    text: input.text.slice(0, 600),
    voiceId: input.voiceId,
    guestId: input.guestId,
  });
  return { uri: `${endpoint}?${params.toString()}`, headers };
}
