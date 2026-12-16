import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return respond({ error: "Server is not configured." }, 503);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return respond({ error: "Authentication is required." }, 401);

  let body: { characterId?: string };
  try {
    body = await request.json();
  } catch {
    return respond({ error: "Invalid JSON request." }, 400);
  }
  if (!body.characterId || body.characterId.length > 100) {
    return respond({ error: "A character is required." }, 400);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return respond({ error: "Your session is invalid." }, 401);

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("consented_at")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Profile check failed", profileError.message);
    return respond({ error: "Could not verify required consent." }, 500);
  }
  if (!profile?.consented_at) {
    return respond({ error: "Complete the required consent before starting a chat." }, 403);
  }

  const { data: character, error: characterError } = await admin
    .from("characters")
    .select("id,bio")
    .eq("id", body.characterId)
    .maybeSingle();
  if (characterError) {
    console.error("Character lookup failed", characterError.message);
    return respond({ error: "Could not load this friend." }, 500);
  }
  if (!character) return respond({ error: "Friend not found." }, 404);

  const { data: existing, error: existingError } = await admin
    .from("relationships")
    .select("id,character_id,status,started_at,trial_seconds_used,trial_active_since,memory_note,user_message_count")
    .eq("user_id", user.id)
    .eq("character_id", character.id)
    .maybeSingle();
  if (existingError) {
    console.error("Relationship lookup failed", existingError.message);
    return respond({ error: "Could not load this conversation." }, 500);
  }
  if (existing) {
    const { data: messages, error: messagesError } = await admin
      .from("messages")
      .select("id,role,content,created_at")
      .eq("relationship_id", existing.id)
      .order("created_at", { ascending: true })
      .limit(500);
    if (messagesError) {
      console.error("Message lookup failed", messagesError.message);
      return respond({ error: "Could not load the conversation." }, 500);
    }
    return respond({ relationship: existing, messages: messages ?? [], existing: true });
  }

  const { data: role, error: roleError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (roleError) {
    console.error("Role lookup failed", roleError.message);
    return respond({ error: "Could not verify account permissions." }, 500);
  }
  const isAdmin = role?.role === "admin";
  if (!isAdmin) {
    const { count, error: countError } = await admin
      .from("relationships")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "confirmed");
    if (countError) {
      console.error("Relationship count failed", countError.message);
      return respond({ error: "Could not check the friend limit." }, 500);
    }
    if ((count ?? 0) >= 2) return respond({ error: "friend_limit_reached" }, 409);
  }

  const { data: relationship, error: insertError } = await admin
    .from("relationships")
    .insert({
      user_id: user.id,
      character_id: character.id,
      status: "trial",
      started_at: new Date().toISOString(),
      trial_seconds_used: 0,
      trial_active_since: new Date().toISOString(),
      last_message: character.bio,
    })
    .select("id,character_id,status,started_at,trial_seconds_used,trial_active_since,memory_note,user_message_count")
    .single();
  if (insertError) {
    console.error("Relationship creation failed", insertError.message);
    return respond({ error: insertError.message.includes("friend_limit_reached") ? "friend_limit_reached" : "Could not start this chat." }, insertError.code === "23514" ? 409 : 500);
  }

  const { data: greeting, error: greetingError } = await admin
    .from("messages")
    .insert({
      relationship_id: relationship.id,
      role: "assistant",
      content: character.bio,
    })
    .select("id,role,content,created_at")
    .single();
  if (greetingError) {
    console.error("Greeting save failed", greetingError.message);
    const { error: rollbackError } = await admin
      .from("relationships")
      .delete()
      .eq("id", relationship.id);
    if (rollbackError) console.error("Relationship rollback failed", rollbackError.message);
    return respond({ error: "Could not start this chat." }, 500);
  }

  return respond({ relationship, messages: [greeting], existing: false });
});
