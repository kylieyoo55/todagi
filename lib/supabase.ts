import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Provider, type Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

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
          detectSessionInUrl: false,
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
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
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

export interface CloudConversation {
  id: string;
  character_id: string;
  status: "trial" | "confirmed";
  started_at: string;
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
  const { error } = await supabase
    .from("profiles")
    .update({
      consent_adult: true,
      consent_ai_companion: true,
      consent_data_processing: true,
      consent_medical_limit: true,
      consented_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) throw error;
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
  if (error) throw error;
  if (!data?.relationship || !Array.isArray(data.messages)) {
    throw new Error("The chat service returned invalid conversation data.");
  }
  return data;
}

export async function loadCloudData(): Promise<CloudAppData> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: relationships, error: relationshipError } = await supabase
    .from("relationships")
    .select("id,character_id,status,started_at,memory_note,user_message_count")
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
    memory: string;
    messages: Array<{ role: "user" | "assistant"; content: string; createdAt: number }>;
  }>;
  pastCharacterIds: string[];
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.functions.invoke("migrate-guest", { body: input });
  if (error) throw error;
}

export async function sendChatRequest(input: {
  relationshipId: string;
  characterId: string;
  content: string;
  guestId: string;
  nickname: string;
  memory: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase is not configured. Chat requires the backend setup.");
  }
  const { data, error } = await supabase.functions.invoke("chat", {
    body: input,
  });
  if (error) throw error;
  if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
    throw new Error("The chat service returned an empty reply.");
  }
  return data.reply;
}
