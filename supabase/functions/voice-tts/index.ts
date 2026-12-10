import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const voices: Record<string, string> = {
  "warm-female": "shimmer",
  "soft-female": "nova",
  "bright-female": "coral",
  "calm-female": "sage",
  "warm-male": "alloy",
  "soft-male": "echo",
  "bright-male": "ash",
  "calm-male": "onyx",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const apiKey = Deno.env.get("AI_API_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "AI_API_KEY is not configured." }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: "Server is not configured." }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  let body: { text?: string; voiceId?: string; guestId?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON request." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) {
    return new Response(JSON.stringify({ error: "Text is required." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: authData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!authData?.user) {
    if (!body.guestId || body.guestId.length < 8 || body.guestId.length > 100) {
      return new Response(JSON.stringify({ error: "A valid guest session is required." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: allowed, error } = await admin.rpc("consume_guest_quota", {
      _guest_id: body.guestId,
      _limit: 60,
    });
    if (error || !allowed) {
      return new Response(JSON.stringify({ error: error ? "Could not verify request limit." : "Guest voice limit reached." }), {
        status: error ? 503 : 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }
  const baseUrl = Deno.env.get("AI_BASE_URL") ?? "https://api.openai.com/v1";
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("AI_TTS_MODEL") ?? "tts-1",
      voice: voices[body.voiceId ?? ""] ?? "alloy",
      input: text,
      response_format: "mp3",
    }),
  });
  if (!response.ok) {
    console.error("TTS provider failed", response.status);
    return new Response(JSON.stringify({ error: "Voice generation failed." }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  return new Response(await response.arrayBuffer(), {
    headers: {
      ...corsHeaders,
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
});
