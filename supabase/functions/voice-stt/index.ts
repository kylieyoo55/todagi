import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "ELEVENLABS_API_KEY is not configured." }), {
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
  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return new Response(JSON.stringify({ error: "Audio form data is required." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const audio = incoming.get("audio");
  if (!(audio instanceof File) || audio.size === 0 || audio.size > 10 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "Audio must be a non-empty file under 10 MB." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: authData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!authData?.user) {
    const guestId = incoming.get("guestId");
    if (typeof guestId !== "string" || guestId.length < 8 || guestId.length > 100) {
      return new Response(JSON.stringify({ error: "A valid guest session is required." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: allowed, error } = await admin.rpc("consume_guest_quota", {
      _guest_id: guestId,
      _limit: 60,
    });
    if (error || !allowed) {
      return new Response(JSON.stringify({ error: error ? "Could not verify request limit." : "Guest voice limit reached." }), {
        status: error ? 503 : 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }
  // ElevenLabs Scribe speech-to-text.
  const providerForm = new FormData();
  providerForm.append("file", audio, audio.name || "recording.webm");
  providerForm.append("model_id", Deno.env.get("ELEVENLABS_STT_MODEL") ?? "scribe_v1");
  providerForm.append("tag_audio_events", "false");
  const language = incoming.get("language");
  if (language === "ko") providerForm.append("language_code", "kor");
  if (language === "en") providerForm.append("language_code", "eng");

  const response = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: providerForm,
  });
  if (!response.ok) {
    console.error("ElevenLabs STT failed", response.status, await response.text());
    return new Response(JSON.stringify({ error: "Speech transcription failed." }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const result = await response.json();
  if (typeof result.text !== "string" || !result.text.trim()) {
    return new Response(JSON.stringify({ error: "No speech was recognized." }), {
      status: 422,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  return new Response(JSON.stringify({ text: result.text.trim().slice(0, 1000) }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
