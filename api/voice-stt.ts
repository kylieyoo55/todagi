import {
  corsHeaders,
  describeGeminiError,
  getGeminiClient,
  isAdminUser,
  isVoiceEnabledForAll,
  jsonResponse,
  LANGUAGE_BCP47,
  normalizeLanguage,
  verifyFirebaseToken,
} from "./_shared";

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request): Promise<Response> {
  const user = await verifyFirebaseToken(request);
  if (!isAdminUser(user) && !isVoiceEnabledForAll()) {
    return jsonResponse(
      { error: "Voice input is enabled for admin testing only." },
      403,
      request,
    );
  }
  let body: { audioBase64?: string; mimeType?: string; language?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400, request);
  }
  const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
  if (!audioBase64) {
    return jsonResponse({ error: "Audio data is required." }, 400, request);
  }
  const decodedSize = Math.floor((audioBase64.length * 3) / 4);
  if (decodedSize > 10 * 1024 * 1024) {
    return jsonResponse({ error: "Audio must be under 10 MB." }, 400, request);
  }
  const mimeType =
    typeof body.mimeType === "string" && body.mimeType.startsWith("audio/")
      ? body.mimeType
      : "audio/mp4";
  const language = normalizeLanguage(body.language, "ko");
  const bcp47 = LANGUAGE_BCP47[language];

  try {
    const model = process.env.GEMINI_STT_MODEL ?? "gemini-transcribe-1";
    const client = getGeminiClient("v1beta");
    const interaction = await client.interactions.create({
      model,
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: mimeType,
        },
      ],
      generation_config: {
        transcription_config: {
          mode: "smart",
          language_codes: [bcp47],
        },
      },
      store: false,
    });
    const text = (interaction.output_text ?? "").trim();
    if (!text) {
      return jsonResponse({ error: "No speech was recognized." }, 422, request);
    }
    return jsonResponse({ text: text.slice(0, 1000) }, 200, request);
  } catch (error) {
    const detail = await describeGeminiError(error);
    console.error("Vercel /api/voice-stt failed:", detail);
    return jsonResponse({ error: "Speech transcription failed." }, 502, request);
  }
}
