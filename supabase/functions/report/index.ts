import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reasons = new Set(["inappropriate", "unsafe", "factual", "other"]);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Server is not configured." }, 503);

  let body: {
    relationshipId?: string;
    characterId?: string;
    messageId?: string;
    content?: string;
    reason?: string;
    guestId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }
  if (
    !body.characterId ||
    !body.reason ||
    !reasons.has(body.reason) ||
    typeof body.content !== "string" ||
    body.content.length < 1 ||
    body.content.length > 1000
  ) {
    return json({ error: "A valid message and report reason are required." }, 400);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: authData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = authData?.user ?? null;

  if (user) {
    if (!body.relationshipId || !body.messageId) {
      return json({ error: "The reported message could not be verified." }, 400);
    }
    const { data: message, error: messageError } = await admin
      .from("messages")
      .select("content,role,relationship_id")
      .eq("id", body.messageId)
      .maybeSingle();
    if (messageError) {
      console.error("Report message lookup failed", messageError.message);
      return json({ error: "Could not verify the reported message." }, 500);
    }
    if (
      !message ||
      message.role !== "assistant" ||
      message.relationship_id !== body.relationshipId ||
      message.content !== body.content
    ) {
      return json({ error: "The reported message could not be verified." }, 404);
    }
    const { data: relationship, error: relationshipError } = await admin
      .from("relationships")
      .select("character_id")
      .eq("id", body.relationshipId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (relationshipError) {
      console.error("Report relationship lookup failed", relationshipError.message);
      return json({ error: "Could not verify the conversation." }, 500);
    }
    if (!relationship || relationship.character_id !== body.characterId) {
      return json({ error: "The reported conversation could not be verified." }, 404);
    }
  } else if (
    !body.guestId ||
    typeof body.guestId !== "string" ||
    body.guestId.length < 8 ||
    body.guestId.length > 100
  ) {
    return json({ error: "A valid guest session is required." }, 401);
  }

  const { data: character, error: characterError } = await admin
    .from("characters")
    .select("id")
    .eq("id", body.characterId)
    .maybeSingle();
  if (characterError) {
    console.error("Report character lookup failed", characterError.message);
    return json({ error: "Could not verify the friend." }, 500);
  }
  if (!character) return json({ error: "Friend not found." }, 404);

  const { error: insertError } = await admin.from("reports").insert({
    reporter_id: user?.id ?? null,
    reporter_email: user?.email ?? null,
    reporter_guest_id: user ? null : body.guestId,
    character_id: body.characterId,
    message_content: body.content,
    reason: body.reason,
  });
  if (insertError) {
    console.error("Report save failed", insertError.message);
    return json({ error: "Could not submit the report." }, 500);
  }
  return json({ ok: true });
});
