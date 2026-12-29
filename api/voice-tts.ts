import {
  corsHeaders,
  describeGeminiError,
  getGeminiClient,
  isAdminUser,
  isVoiceEnabledForAll,
  jsonResponse,
  resolveGoogleVoice,
  verifyFirebaseToken,
} from "./_shared";

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

async function handleTts(request: Request, text: string, voiceId: string): Promise<Response> {
  const user = await verifyFirebaseToken(request);
  if (!isAdminUser(user) && !isVoiceEnabledForAll()) {
    return jsonResponse(
      { error: "Voice output is enabled for admin testing only." },
      403,
      request,
    );
  }
  const cleanText = text.trim().slice(0, 600);
  if (!cleanText) {
    return jsonResponse({ error: "Text is required." }, 400, request);
  }
  try {
    const voice = resolveGoogleVoice(voiceId);
    const model = process.env.GEMINI_TTS_MODEL ?? "gemini-3.8-flash-lite-tts";
    const client = getGeminiClient("v1beta");
    const interaction = await client.interactions.create({
      model,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: cleanText,
              annotations: [
                {
                  type: "speech_metadata",
                  style: "warm, friendly, natural conversational tone",
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice }],
      },
      store: false,
    });
    const base64Audio = interaction.output_audio?.data;
    if (!base64Audio) {
      return jsonResponse({ error: "Google Voice TTS returned empty audio." }, 502, request);
    }
    const audioBuffer = Buffer.from(base64Audio, "base64");
    return new Response(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "private, max-age=3600",
        ...corsHeaders(request),
      },
    });
  } catch (error) {
    const detail = await describeGeminiError(error);
    console.error("Vercel /api/voice-tts failed:", detail);
    return jsonResponse({ error: "Voice generation failed." }, 502, request);
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: { text?: string; voiceId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400, request);
  }
  return handleTts(request, String(body.text ?? ""), String(body.voiceId ?? ""));
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  return handleTts(
    request,
    url.searchParams.get("text") ?? "",
    url.searchParams.get("voiceId") ?? "",
  );
}
