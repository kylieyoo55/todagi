import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// ElevenLabs Korean conversational voices, chosen per character gender/age.
// Override any of them with a Supabase secret, e.g. ELEVENLABS_VOICE_FEMALE_TEEN.
const defaultVoices: Record<string, string> = {
  "female-teen": "rktThUwWbbFcs6j3LkWs", // Sol - sweet, cute
  "female-twenties": "SHt87DP7rKJoRNm29nWa", // Jina - friendly
  "female-forties": "o2pS1Iido98yuDF3M9ij", // Silver - warm, playful
  "male-teen": "QUnH40T1R0bGHQbtG5TH", // JAY - calm, friendly
  "male-twenties": "j4Ulam0ZaAHvnWM1unMJ", // Yongkwang - friendly, natural
  "male-forties": "CxErO97xpQgQXYmapDKX", // Theo - warm, soft
};
const legacyKeys: Record<string, string> = {
  "warm-female": "female-twenties",
  "calm-male": "male-forties",
};

function resolveVoice(key: string | undefined): string {
  const normalized = legacyKeys[key ?? ""] ?? key ?? "";
  const override = Deno.env.get(
    `ELEVENLABS_VOICE_${normalized.toUpperCase().replace(/-/g, "_")}`,
  );
  if (override) return override;
  if (defaultVoices[normalized]) return defaultVoices[normalized];
  // Allow a raw ElevenLabs voice id (e.g. stored in characters.voice_id).
  if (key && /^[A-Za-z0-9]{20}$/.test(key)) return key;
  return Deno.env.get("ELEVENLABS_DEFAULT_VOICE") ?? defaultVoices["female-twenties"];
}

function jsonError(error: string, status: number) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // POST (JSON body) for web; GET (query string) so native audio players can stream the URL.
  if (request.method !== "POST" && request.method !== "GET") {
    return jsonError("Method not allowed.", 405);
  }

  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) return jsonError("ELEVENLABS_API_KEY is not configured.", 503);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return jsonError("Server is not configured.", 503);

  let body: { text?: string; voiceId?: string; guestId?: string };
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    body = {
      text: params.get("text") ?? undefined,
      voiceId: params.get("voiceId") ?? undefined,
      guestId: params.get("guestId") ?? undefined,
    };
  } else {
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON request.", 400);
    }
  }
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) return jsonError("Text is required.", 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: authData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!authData?.user) {
    if (!body.guestId || body.guestId.length < 8 || body.guestId.length > 100) {
      return jsonError("A valid guest session is required.", 401);
    }
    const { data: allowed, error } = await admin.rpc("consume_guest_quota", {
      _guest_id: body.guestId,
      _limit: 60,
    });
    if (error) return jsonError("Could not verify request limit.", 503);
    if (!allowed) return jsonError("Guest voice limit reached.", 429);
  }

  const voiceId = resolveVoice(body.voiceId);
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: Deno.env.get("ELEVENLABS_TTS_MODEL") ?? "eleven_multilingual_v2",
      }),
    },
  );
  if (!response.ok) {
    console.error("ElevenLabs TTS failed", response.status, await response.text());
    return jsonError("Voice generation failed.", 502);
  }
  return new Response(await response.arrayBuffer(), {
    headers: {
      ...corsHeaders,
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=3600",
    },
  });
});
