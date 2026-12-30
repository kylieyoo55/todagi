import {
  buildChatSystemPrompt,
  buildSummaryPrompt,
  BUNDLED_PET_FALLBACKS,
  classifySafetyMessage,
  corsHeaders,
  describeGeminiError,
  getGeminiClient,
  isAdminUser,
  jsonResponse,
  normalizeLanguage,
  REGION_PACKS,
  SAFETY_REPLIES,
  verifyFirebaseToken,
  type CharacterDoc,
  type Language,
  type RegionPack,
} from "./_shared";

const MAX_HISTORY = 30;

type ChatMessage = { role: "user" | "assistant"; content: string };

interface IncomingCharacter {
  id?: string;
  name?: string;
  personality?: string;
  bio?: string;
  toneGuide?: string;
  gender?: string;
  ageGroup?: string;
  regionPack?: string;
  appearance?: string;
  translations?: CharacterDoc["translations"];
  isPet?: boolean;
  adminOnly?: boolean;
}

function safeHistory(value: unknown, limit = MAX_HISTORY): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-limit)
    .filter(
      (item): item is ChatMessage =>
        !!item &&
        typeof item === "object" &&
        ((item as ChatMessage).role === "user" || (item as ChatMessage).role === "assistant") &&
        typeof (item as ChatMessage).content === "string" &&
        (item as ChatMessage).content.trim().length > 0 &&
        (item as ChatMessage).content.length <= 1000,
    );
}

function toInteractionSteps(messages: ChatMessage[]) {
  const firstUser = messages.findIndex((m) => m.role === "user");
  const trimmed = firstUser === -1 ? [] : messages.slice(firstUser);
  const steps: Array<{
    type: "user_input" | "model_output";
    content: Array<{ type: "text"; text: string }>;
  }> = [];
  for (const m of trimmed) {
    const stepType = m.role === "user" ? "user_input" : "model_output";
    const last = steps[steps.length - 1];
    if (last && last.type === stepType) {
      last.content[0].text += `\n${m.content}`;
    } else {
      steps.push({ type: stepType, content: [{ type: "text", text: m.content }] });
    }
  }
  return steps;
}

function splitReplyAndHint(raw: string, expectHint: boolean): { reply: string; hint?: string } {
  const cleaned = raw.trim();
  if (!expectHint) return { reply: cleaned };
  const marker = "---HINT---";
  const index = cleaned.indexOf(marker);
  if (index === -1) return { reply: cleaned };
  const reply = cleaned.slice(0, index).trim();
  const hint = cleaned.slice(index + marker.length).trim();
  return {
    reply: reply || cleaned,
    ...(hint ? { hint } : {}),
  };
}

function sanitizeCharacter(characterId: string, incoming?: IncomingCharacter): CharacterDoc {
  const regionPack: RegionPack =
    incoming?.regionPack && (REGION_PACKS as readonly string[]).includes(incoming.regionPack)
      ? (incoming.regionPack as RegionPack)
      : "kr";
  return {
    id: characterId,
    name: String(incoming?.name ?? characterId).slice(0, 40),
    personality: String(incoming?.personality ?? "").slice(0, 200),
    bio: String(incoming?.bio ?? "").slice(0, 500),
    toneGuide: String(incoming?.toneGuide ?? "").slice(0, 1000),
    gender: incoming?.gender === "male" ? "male" : "female",
    ageGroup:
      incoming?.ageGroup === "teen" || incoming?.ageGroup === "forties"
        ? incoming.ageGroup
        : "twenties",
    regionPack,
    appearance: incoming?.appearance ? String(incoming.appearance).slice(0, 500) : undefined,
    translations:
      incoming?.translations && typeof incoming.translations === "object"
        ? incoming.translations
        : undefined,
    isPet: incoming?.isPet === true,
    adminOnly: incoming?.adminOnly === true,
  };
}

async function generateTextWithGemini(
  systemInstruction: string,
  messages: ChatMessage[],
  language: Language,
  modelOverride?: string,
): Promise<string> {
  const steps = toInteractionSteps(messages);
  if (steps.length === 0) throw new Error("No user message to answer.");

  const model = modelOverride ?? process.env.GEMINI_CHAT_MODEL ?? "gemini-3.5-flash-lite";
  const client = getGeminiClient();
  const interaction = await client.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: steps,
    store: false,
  });
  const text = (interaction.output_text ?? "").trim();
  if (!text) return SAFETY_REPLIES[language].refusal;
  return text;
}

export function OPTIONS(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function POST(request: Request): Promise<Response> {
  let body: {
    action?: "chat" | "summarize";
    characterId?: string;
    character?: IncomingCharacter;
    content?: string;
    guestId?: string;
    history?: unknown;
    memory?: string;
    nickname?: string;
    language?: string;
    uiLocale?: string;
    showTranslationHint?: boolean;
    tier?: "free" | "pro" | "plus";
    longTermMemory?: boolean;
    userAgeGroup?: string | null;
    userGender?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400, request);
  }

  const chatLang = normalizeLanguage(body.language, "ko");
  const uiLocale = normalizeLanguage(body.uiLocale, chatLang);

  if (body.action === "summarize") {
    const history = safeHistory(body.history);
    const previousMemory = typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";
    if (!history.some((m) => m.role === "user")) {
      return jsonResponse({ memory: previousMemory }, 200, request);
    }
    try {
      const summaryModel = process.env.GEMINI_SUMMARY_MODEL ?? "gemini-3.1-flash-lite";
      const memory = await generateTextWithGemini(
        buildSummaryPrompt(chatLang),
        [
          {
            role: "user",
            content: JSON.stringify({
              previousMemory,
              recentMessages: history.slice(-40),
            }),
          },
        ],
        chatLang,
        summaryModel,
      );
      return jsonResponse({ memory: memory.slice(0, 3500) }, 200, request);
    } catch (error) {
      const detail = await describeGeminiError(error);
      console.error("Vercel /api/chat failed:", detail);
      return jsonResponse({ error: "Could not summarize the conversation." }, 502, request);
    }
  }

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 1000) {
    return jsonResponse({ error: "Message must be between 1 and 1000 characters." }, 400, request);
  }
  const characterId = typeof body.characterId === "string" ? body.characterId.trim() : "";
  if (!characterId || characterId.length > 100) {
    return jsonResponse({ error: "A character is required." }, 400, request);
  }

  const user = await verifyFirebaseToken(request);
  const isPetRequest =
    Boolean(BUNDLED_PET_FALLBACKS[characterId]) ||
    characterId.startsWith("pet-") ||
    body.character?.isPet === true;
  if ((isPetRequest || body.character?.adminOnly === true) && !isAdminUser(user)) {
    return jsonResponse(
      { error: "Admin permission is required for this character." },
      403,
      request,
    );
  }

  const character =
    BUNDLED_PET_FALLBACKS[characterId] ?? sanitizeCharacter(characterId, body.character);
  const effectiveChatLang: Language = character.isPet ? "ko" : chatLang;

  const safety = classifySafetyMessage(content);
  if (safety) {
    return jsonResponse({ reply: SAFETY_REPLIES[effectiveChatLang][safety] }, 200, request);
  }

  const tierLimit =
    body.tier === "plus" ? 30 : body.tier === "pro" ? 20 : 10;
  const allowLongTermMemory = body.longTermMemory !== false && body.tier !== "free";
  const history = [...safeHistory(body.history, tierLimit), { role: "user" as const, content }].slice(
    -tierLimit,
  );
  const memory =
    allowLongTermMemory && typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";
  const nickname = typeof body.nickname === "string" ? body.nickname.slice(0, 30) : "";
  const userAgeGroup =
    body.userAgeGroup === "teen" ||
    body.userAgeGroup === "twenties" ||
    body.userAgeGroup === "forties"
      ? body.userAgeGroup
      : null;
  const userGender =
    body.userGender === "female" || body.userGender === "male" ? body.userGender : null;
  const expectHint = Boolean(
    body.showTranslationHint && !character.isPet && effectiveChatLang !== uiLocale,
  );

  try {
    const recentAiReplies = history
      .filter((m) => m.role === "assistant")
      .slice(-6)
      .map((m) => m.content);
    const system = buildChatSystemPrompt({
      character,
      chatLang: effectiveChatLang,
      uiLocale,
      showTranslationHint: expectHint,
      nickname,
      memory,
      recentAiReplies,
      userAgeGroup,
      userGender,
    });
    const raw = await generateTextWithGemini(system, history, effectiveChatLang);
    const parsed = splitReplyAndHint(raw, expectHint);
    return jsonResponse(
      { reply: parsed.reply, ...(parsed.hint ? { hint: parsed.hint } : {}) },
      200,
      request,
    );
  } catch (error) {
    const detail = await describeGeminiError(error);
    console.error("Vercel /api/chat failed:", detail);
    return jsonResponse({ error: "The AI could not reply. Please try again." }, 502, request);
  }
}
