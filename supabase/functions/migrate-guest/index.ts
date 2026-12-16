import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type GuestMessage = {
  role: "user" | "assistant";
  content: string;
  createdAt: number;
};
type GuestRelationship = {
  characterId: string;
  status: "trial" | "confirmed";
  startedAt: number;
  trialSecondsUsed?: number;
  trialActiveSince?: number | null;
  memory: string;
  messages: GuestMessage[];
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function isGuestMessage(value: unknown): value is GuestMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<GuestMessage>;
  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    message.content.trim().length > 0 &&
    message.content.length <= 1000 &&
    typeof message.createdAt === "number" &&
    Number.isFinite(message.createdAt)
  );
}

function isGuestRelationship(value: unknown): value is GuestRelationship {
  if (!value || typeof value !== "object") return false;
  const relationship = value as Partial<GuestRelationship>;
  return (
    typeof relationship.characterId === "string" &&
    (relationship.status === "trial" || relationship.status === "confirmed") &&
    typeof relationship.startedAt === "number" &&
    Number.isFinite(relationship.startedAt) &&
    typeof relationship.memory === "string" &&
    relationship.memory.length <= 3500 &&
    Array.isArray(relationship.messages) &&
    relationship.messages.length <= 500 &&
    relationship.messages.every(isGuestMessage)
  );
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!url || !serviceKey || !token) return json({ error: "Authentication is required." }, 401);

  let body: {
    guestId?: string;
    relationships?: unknown[];
    pastCharacterIds?: unknown[];
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }
  if (
    !body.guestId ||
    body.guestId.length < 8 ||
    body.guestId.length > 100 ||
    !Array.isArray(body.relationships) ||
    body.relationships.length > 2 ||
    !body.relationships.every(isGuestRelationship) ||
    !Array.isArray(body.pastCharacterIds) ||
    body.pastCharacterIds.length > 48 ||
    !body.pastCharacterIds.every((id) => typeof id === "string")
  ) {
    return json({ error: "Guest conversation data is invalid." }, 400);
  }

  const relationships = body.relationships;
  if (new Set(relationships.map((item) => item.characterId)).size !== relationships.length) {
    return json({ error: "Duplicate active friends cannot be transferred." }, 400);
  }
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return json({ error: "Your session is invalid." }, 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("consented_at")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Consent lookup failed", profileError.message);
    return json({ error: "Could not verify required consent." }, 500);
  }
  if (!profile?.consented_at) return json({ error: "Required consent has not been recorded." }, 403);

  const { count, error: countError } = await supabase
    .from("relationships")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (countError) {
    console.error("Account relationship lookup failed", countError.message);
    return json({ error: "Could not inspect account conversations." }, 500);
  }
  if ((count ?? 0) > 0) return json({ error: "Account already has active conversations." }, 409);

  const characterIds = [
    ...relationships.map((item) => item.characterId),
    ...body.pastCharacterIds,
  ];
  const uniqueCharacterIds = [...new Set(characterIds)];
  const { data: characters, error: characterError } = await supabase
    .from("characters")
    .select("id")
    .in("id", uniqueCharacterIds);
  if (characterError) {
    console.error("Character validation failed", characterError.message);
    return json({ error: "Could not validate friend data." }, 500);
  }
  const validIds = new Set((characters ?? []).map((character) => character.id));
  if (uniqueCharacterIds.some((id) => !validIds.has(id))) {
    return json({ error: "Unknown friend data cannot be transferred." }, 400);
  }

  const insertedIds: string[] = [];
  try {
    for (const item of relationships) {
      const { data: relationship, error: relationshipError } = await supabase
        .from("relationships")
        .insert({
          user_id: user.id,
          character_id: item.characterId,
          status: item.status,
          started_at: new Date(item.startedAt).toISOString(),
          trial_seconds_used:
            item.trialSecondsUsed ??
            Math.max(0, Math.floor((Date.now() - item.startedAt) / 1000)),
          trial_active_since: item.trialActiveSince
            ? new Date(item.trialActiveSince).toISOString()
            : null,
          memory_note: item.memory.slice(0, 3500),
          last_message: item.messages[item.messages.length - 1]?.content ?? "",
          user_message_count: item.messages.filter((message) => message.role === "user").length,
        })
        .select("id")
        .single();
      if (relationshipError) throw relationshipError;
      insertedIds.push(relationship.id);

      if (item.messages.length > 0) {
        const { error: messageError } = await supabase.from("messages").insert(
          item.messages.map((message) => ({
            relationship_id: relationship.id,
            role: message.role,
            content: message.content,
            created_at: new Date(message.createdAt).toISOString(),
          })),
        );
        if (messageError) throw messageError;
      }
    }

    if (body.pastCharacterIds.length > 0) {
      const { error: pastError } = await supabase.from("past_friends").upsert(
        body.pastCharacterIds.map((id) => ({
          user_id: user.id,
          character_id: id,
        })),
      );
      if (pastError) throw pastError;
    }
  } catch (error) {
    console.error(
      "Guest conversation transfer failed",
      error instanceof Error ? error.message : "unknown error",
    );
    if (insertedIds.length > 0) {
      const { error: rollbackError } = await supabase
        .from("relationships")
        .delete()
        .eq("user_id", user.id)
        .in("id", insertedIds);
      if (rollbackError) console.error("Guest transfer rollback failed", rollbackError.message);
    }
    return json({ error: "Could not transfer guest conversations." }, 500);
  }

  return json({ ok: true, transferred: relationships.length });
});
