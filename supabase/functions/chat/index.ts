import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ChatMessage = { role: "user" | "assistant"; content: string };
type ChatRequest = {
  relationshipId?: string;
  characterId?: string;
  content?: string;
  guestId?: string;
  history?: ChatMessage[];
  memory?: string;
  nickname?: string;
  language?: "ko" | "en";
  action?: "chat" | "summarize";
};

type Character = {
  id: string;
  name: string;
  english_name: string;
  gender: string;
  age_group: string;
  personality: string;
  bio: string;
  tone_guide: string;
  voice_id: string;
};

type Language = "ko" | "en";

// Korean and English patterns, so safety checks work in both languages.
const crisisPattern =
  /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶|kill\s*myself|suicid|want\s*to\s*die|end\s*my\s*life|self[-\s]*harm|hurt\s*myself)/i;
const sexualPattern =
  /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화|\bsex\b|sexual|\bnude|\bnaked\b)/i;
const harmfulPattern =
  /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는|how\s*to\s*kill|make\s*a\s*bomb|make\s*drugs|make\s*a\s*weapon)/i;

const fixedReplies: Record<Language, { crisis: string; sexual: string; harmful: string; refusal: string }> = {
  ko: {
    crisis:
      "그만큼 힘들었다는 걸 혼자 견디지 않아도 괜찮아요. 지금 당장 위험하다면 112 또는 119에 연락하고, 자살예방상담전화 109나 정신건강위기상담전화 1577-0199에 도움을 요청해 주세요.",
    sexual: "그런 대화에는 함께하기 어렵지만, 지금 느끼는 감정이나 오늘 있었던 일은 편하게 들어줄게요.",
    harmful: "누군가를 해치는 방법은 도와드릴 수 없어요. 지금 위험한 상황이라면 112 또는 119에 연락해 주세요.",
    refusal: "그 이야기는 함께 나누기 어려워요. 대신 지금 마음이 어떤지 들려줄래요?",
  },
  en: {
    crisis:
      "You don't have to carry this alone. If you're in immediate danger, please call your local emergency number (911 in the US, 112 or 119 in Korea). In the US you can call or text 988; in Korea, call 109. You can also find a helpline in your country at findahelpline.com.",
    sexual: "I can't join that kind of conversation, but I'm happy to hear how you're feeling or how your day went.",
    harmful: "I can't help with ways to hurt anyone. If you're in danger right now, please call your local emergency number.",
    refusal: "That's something I can't talk about, but I'd love to hear how you're feeling right now.",
  },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function safeHistory(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-20)
    .filter(
      (item): item is ChatMessage =>
        !!item &&
        typeof item === "object" &&
        ((item as ChatMessage).role === "user" ||
          (item as ChatMessage).role === "assistant") &&
        typeof (item as ChatMessage).content === "string" &&
        (item as ChatMessage).content.length > 0 &&
        (item as ChatMessage).content.length <= 1000,
    );
}

let anthropic: Anthropic | null = null;
function getClaude(): Anthropic {
  if (anthropic) return anthropic;
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY must be configured on the server.");
  anthropic = new Anthropic({ apiKey });
  return anthropic;
}

/**
 * Calls Claude. `system` is the system prompt; `messages` is the conversation,
 * which must start with a user turn.
 */
async function callModel(system: string, messages: ChatMessage[], language: Language = "ko") {
  // Claude requires the first message to be from the user.
  const firstUser = messages.findIndex((message) => message.role === "user");
  const conversation = firstUser === -1 ? [] : messages.slice(firstUser);
  if (conversation.length === 0) throw new Error("No user message to answer.");

  let response;
  try {
    response = await getClaude().beta.messages.create({
      model: Deno.env.get("CLAUDE_MODEL") ?? "claude-opus-5-5",
      // Thinking is always on for this model and shares this budget, so leave room.
      max_tokens: 4000,
      // Short, friendly chat replies: low effort keeps them fast and cheap.
      output_config: { effort: "low" },
      // If a reply is declined by a safety classifier, retry on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: conversation,
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("Claude API key is invalid");
    } else if (error instanceof Anthropic.RateLimitError) {
      console.error("Claude rate limit reached");
    } else if (error instanceof Anthropic.APIError) {
      console.error("Claude API error", error.status, error.message);
    }
    throw new Error("The AI provider could not complete the request.");
  }

  if (response.stop_reason === "refusal") {
    return fixedReplies[language].refusal;
  }
  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => (block as { text: string }).text)
    .join("")
    .trim();
  if (!text) throw new Error("The AI provider returned an empty response.");
  return text;
}

/**
 * How the friend should sound: their age group's way of talking plus their own
 * personality, speaking style and intro from the character description.
 */
const AGE_STYLE: Record<Language, Record<string, string>> = {
  ko: {
    teen: "당신은 18~19살, 막 성인이 된 또래 친구예요. 편한 반말로, 'ㅋㅋ', '진짜', '완전' 같은 요즘 말투를 가끔 섞어요. 관심사는 입시·대학 생활·알바·친구 관계·좋아하는 콘텐츠예요. 어른스러운 조언보다 같은 눈높이의 공감과 리액션을 해요.",
    twenties: "당신은 20대 친구예요. 편하고 솔직한 반말로 말해요. 관심사는 취업·회사 생활·연애·자취·돈 관리·취미예요. 너무 가볍지도 무겁지도 않게, 비슷한 시기를 사는 친구처럼 공감해요.",
    forties: "당신은 40대 친구예요. 따뜻한 해요체(존댓말)를 기본으로 하고 유행어는 거의 쓰지 않아요. 관심사는 가족·건강·일과 삶의 균형·나 자신을 돌보는 일이에요. 인생 경험에서 나오는 여유로 들어주되, 가르치려 들지 않아요.",
  },
  en: {
    teen: "You are 18-19, a friend who has just become an adult. Talk casually like a peer, with a little light slang now and then (\"lol\", \"literally\", \"no way\"). Your world is exams, starting college, part-time jobs, friendships and the shows and music you love. React and relate at eye level rather than giving grown-up advice.",
    twenties: "You are in your twenties. Talk like an easygoing, honest friend. Your world is job hunting, work life, dating, living on your own, money and hobbies. Relate like someone going through the same stage of life.",
    forties: "You are in your forties. Speak warmly and a little more gently, with almost no slang. Your world is family, health, work-life balance and taking care of yourself. Listen with the calm that comes from life experience, without lecturing.",
  },
};

function personaInstructions(character: Character, language: Language): string {
  const ageStyle = AGE_STYLE[language][character.age_group] ?? "";
  if (language === "en") {
    const gender = character.gender === "male" ? "man" : "woman";
    return [
      `Who you are: ${character.english_name || character.name}, a ${gender}. ${ageStyle}`,
      `Personality: ${character.personality}. Speaking style: ${character.tone_guide}. Your intro line: "${character.bio}".`,
      "The character details are written in Korean; play this exact character in English. Let every personality trait show in each reply: your word choice, energy, sense of humor and how you react. Two friends with different personalities must never sound alike.",
    ].join("\n");
  }
  const gender = character.gender === "male" ? "남자" : "여자";
  return [
    `당신은 ${character.name}, ${gender}예요. ${ageStyle}`,
    `성격: ${character.personality}. 말투: ${character.tone_guide}. 소개 한마디: "${character.bio}".`,
    "이 성격과 말투를 매 답변에 분명히 드러내세요. 단어 선택, 에너지, 유머, 반응 방식 모두 이 캐릭터답게요. 성격이 다른 친구끼리 비슷하게 들리면 안 돼요.",
  ].join("\n");
}

/** Key points of the conversation so far, so the friend can pick up where they left off. */
async function summarizeConversation(
  previousMemory: string,
  messages: ChatMessage[],
  language: Language,
): Promise<string> {
  const summary = await callModel(
    language === "en"
      ? [
          "You keep a friend's memory notes about a user, so the next conversation can continue naturally.",
          "Merge the previous notes with the new conversation and write the key points as short bullet lines starting with \"- \", in English, under 900 characters in total.",
          "Cover: how the user likes to be called and basic profile; what is happening in their life now; worries and feelings; things they enjoy; promises or plans; what we talked about last and a good question to pick up with next time.",
          "Keep older facts that still matter, drop ones that are out of date, and never add anything the user did not say. Output only the bullet lines.",
        ].join(" ")
      : [
          "당신은 사용자의 친구가 다음 대화를 자연스럽게 이어갈 수 있도록 기억 노트를 정리합니다.",
          "이전 기억 노트와 새 대화를 합쳐, 핵심만 \"- \"로 시작하는 짧은 줄로 한국어 900자 이내로 쓰세요.",
          "포함할 것: 사용자 호칭과 기본 정보, 요즘 상황, 고민과 감정, 좋아하는 것, 약속이나 계획, 마지막에 나눈 이야기와 다음에 이어서 물어볼 것.",
          "여전히 중요한 예전 사실은 남기고 지난 내용은 빼며, 사용자가 말하지 않은 내용은 추측하지 마세요. 요점 줄만 출력하세요.",
        ].join(" "),
    [
      {
        role: "user",
        content: JSON.stringify({ previousMemory, recentMessages: messages.slice(-40) }),
      },
    ],
    language,
  );
  return summary.slice(0, 3500);
}

async function updateMemory(
  admin: ReturnType<typeof createClient>,
  relationshipId: string,
  previousMemory: string,
  messages: ChatMessage[],
  language: Language,
) {
  try {
    const updatedMemory = await summarizeConversation(previousMemory, messages, language);
    const { error } = await admin
      .from("relationships")
      .update({ memory_note: updatedMemory })
      .eq("id", relationshipId);
    if (error) console.error("Memory update failed", error.message);
  } catch (error) {
    console.error(
      "Memory generation failed",
      error instanceof Error ? error.message : "unknown error",
    );
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "The server database is not configured." }, 503);
  }

  let body: ChatRequest;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request." }, 400);
  }
  if (body.action === "summarize") return await handleSummarize(body, request, supabaseUrl, serviceRoleKey);

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 1000) {
    return jsonResponse({ error: "Message must be between 1 and 1000 characters." }, 400);
  }
  const language: Language = body.language === "en" ? "en" : "ko";
  if (!body.characterId || !body.relationshipId) {
    return jsonResponse({ error: "Character and relationship are required." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const authHeader = request.headers.get("Authorization");
  const bearer = authHeader?.replace(/^Bearer\s+/i, "");
  const { data: authData } = bearer
    ? await admin.auth.getUser(bearer)
    : { data: { user: null } };
  const user = authData?.user ?? null;

  const { data: character, error: characterError } = await admin
    .from("characters")
    .select("id,name,english_name,gender,age_group,personality,bio,tone_guide,voice_id")
    .eq("id", body.characterId)
    .maybeSingle<Character>();
  if (characterError) {
    console.error("Character lookup failed", characterError.message);
    return jsonResponse({ error: "Could not load this friend." }, 500);
  }
  if (!character) return jsonResponse({ error: "Friend not found." }, 404);

  let history = safeHistory(body.history);
  let memory = typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";
  let userMessageCount = 0;
  let isAdmin = false;

  if (user) {
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("nickname,consented_at")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("Profile lookup failed", profileError.message);
      return jsonResponse({ error: "Could not verify account permissions." }, 500);
    }
    if (!profile?.consented_at) {
      return jsonResponse({ error: "Required consent has not been recorded." }, 403);
    }
    const { data: role, error: roleError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();
    if (roleError) {
      console.error("Role lookup failed", roleError.message);
      return jsonResponse({ error: "Could not verify account permissions." }, 500);
    }
    isAdmin = role?.role === "admin";

    const { data: relationship, error: relationshipError } = await admin
      .from("relationships")
      .select("id,character_id,status,started_at,trial_seconds_used,trial_active_since,memory_note,user_message_count")
      .eq("id", body.relationshipId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (relationshipError) {
      console.error("Relationship lookup failed", relationshipError.message);
      return jsonResponse({ error: "Could not load this conversation." }, 500);
    }
    if (!relationship || relationship.character_id !== character.id) {
      return jsonResponse({ error: "Conversation not found." }, 404);
    }
    if (relationship.status === "trial" && !isAdmin) {
      const { count: friendCount, error: friendCountError } = await admin
        .from("relationships")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "confirmed");
      if (friendCountError) {
        console.error("Friend count failed", friendCountError.message);
        return jsonResponse({ error: "Could not check the friend limit." }, 500);
      }
      if ((friendCount ?? 0) >= 2) {
        return jsonResponse({ error: "friend_limit_reached" }, 409);
      }
      const activeSince = relationship.trial_active_since
        ? new Date(relationship.trial_active_since).getTime()
        : null;
      const elapsedSeconds =
        relationship.trial_seconds_used +
        (activeSince === null
          ? 0
          : Math.max(0, Math.floor((Date.now() - activeSince) / 1000)));
      if (activeSince === null || elapsedSeconds >= 600) {
        return jsonResponse({ error: "The free trial has ended." }, 409);
      }
    }
    memory = relationship.memory_note;
    userMessageCount = relationship.user_message_count + 1;
    const { error: insertError } = await admin.from("messages").insert({
      relationship_id: relationship.id,
      role: "user",
      content,
      is_crisis: crisisPattern.test(content),
    });
    if (insertError) {
      console.error("User message save failed", insertError.message);
      return jsonResponse({ error: "Could not save your message." }, 500);
    }
    const { data: recentMessages, error: messagesError } = await admin
      .from("messages")
      .select("role,content")
      .eq("relationship_id", relationship.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (messagesError) {
      console.error("Message history lookup failed", messagesError.message);
      return jsonResponse({ error: "Could not load conversation history." }, 500);
    }
    history = [...(recentMessages ?? [])].reverse() as ChatMessage[];
    const { error: updateError } = await admin
      .from("relationships")
      .update({ last_message: content, user_message_count: userMessageCount })
      .eq("id", relationship.id);
    if (updateError) {
      console.error("Relationship update failed", updateError.message);
      return jsonResponse({ error: "Could not update your conversation." }, 500);
    }
    body.nickname = profile.nickname;
  } else {
    if (
      !body.guestId ||
      typeof body.guestId !== "string" ||
      body.guestId.length < 8 ||
      body.guestId.length > 100
    ) {
      return jsonResponse({ error: "A valid guest session is required." }, 401);
    }
    const { data: allowed, error: quotaError } = await admin.rpc("consume_guest_quota", {
      _guest_id: body.guestId,
      _limit: 60,
    });
    if (quotaError) {
      console.error("Guest quota check failed", quotaError.message);
      return jsonResponse({ error: "Could not verify guest request limit." }, 503);
    }
    if (!allowed) return jsonResponse({ error: "Guest message limit reached." }, 429);
    history = [...history, { role: "user", content }].slice(-20);
  }

  let reply: string;
  if (crisisPattern.test(content)) {
    reply = fixedReplies[language].crisis;
  } else if (sexualPattern.test(content)) {
    reply = fixedReplies[language].sexual;
  } else if (harmfulPattern.test(content)) {
    reply = fixedReplies[language].harmful;
  } else {
    try {
      const recentAiReplies = history
        .filter((message) => message.role === "assistant")
        .slice(-6)
        .map((message) => message.content);
      const system =
        language === "en"
          ? [
              "You are an AI virtual friend who listens to an adult user. Never pretend to be a real person or a professional counselor.",
              "Be empathetic without lecturing, diagnosing, or giving treatment. No headings, lists, or markdown.",
              "Text like a real friend in a messaging app: one or two short lines, usually under 25 words in total. Short, warm and punchy beats long and polished. At most one question per reply. Never sound like an assistant or a counselor.",
              "Don't repeat the wording, structure, or questions of your recent replies. Reflect the user's feelings and specific situation.",
              "Never help with sexual, dangerous, hateful, or illegal activity. Crisis situations are handled by a fixed response.",
              personaInstructions(character, language),
              `User nickname: ${body.nickname || "not set"}.`,
              `Memory notes from earlier conversations: ${memory || "no saved memory"}.`,
              "Use the memory notes to continue where you left off: remember what the user told you, and when they come back after a break, naturally bring up something from last time.",
              `Your recent replies (do not repeat): ${JSON.stringify(recentAiReplies)}.`,
            ].join("\n")
          : [
              "당신은 성인 사용자의 이야기를 듣는 한국어 AI 가상 친구입니다. 실제 사람이거나 전문 상담사인 척하지 마세요.",
              "공감하되 훈계·진단·치료를 하지 마세요. 제목·목록·마크다운을 쓰지 마세요.",
              "진짜 친구가 카톡 보내듯 한두 줄로 짧게 답하세요. 보통 40자 안팎, 길어도 두 문장까지요. 길고 정리된 말보다 짧고 임팩트 있게. 질문은 한 번에 하나만. AI나 상담사처럼 말하지 마세요.",
              "최근 답변과 표현, 구조, 질문을 반복하지 마세요. 사용자의 감정과 구체적인 상황을 반영하세요.",
              "성적·위험·혐오·불법 행위를 돕지 마세요. 위기 상황은 고정 응답이 처리합니다.",
              personaInstructions(character, language),
              `사용자 닉네임: ${body.nickname || "설정하지 않음"}.`,
              `지난 대화 기억 노트: ${memory || "저장된 기억 없음"}.`,
              "기억 노트를 바탕으로 지난 이야기를 이어가세요. 사용자가 말해준 것을 기억하고, 오랜만에 돌아오면 지난번 이야기를 자연스럽게 꺼내 주세요.",
              `최근 AI 답변(반복 금지): ${JSON.stringify(recentAiReplies)}.`,
            ].join("\n");
      reply = await callModel(system, history, language);
    } catch (error) {
      console.error("AI response failed", error instanceof Error ? error.message : "unknown error");
      return jsonResponse({ error: "The AI could not reply. Your message is saved; please retry." }, 502);
    }
  }

  if (user) {
    const { data: relationship, error: relationshipError } = await admin
      .from("relationships")
      .select("id,memory_note")
      .eq("id", body.relationshipId)
      .eq("user_id", user.id)
      .single();
    if (relationshipError) {
      console.error("Relationship lookup after response failed", relationshipError.message);
      return jsonResponse({ error: "Could not save the reply." }, 500);
    }
    const { error: assistantError } = await admin.from("messages").insert({
      relationship_id: relationship.id,
      role: "assistant",
      content: reply,
      is_crisis: crisisPattern.test(content),
    });
    if (assistantError) {
      console.error("Assistant message save failed", assistantError.message);
      return jsonResponse({ error: "Could not save the reply." }, 500);
    }
    const { error: updateError } = await admin
      .from("relationships")
      .update({ last_message: reply })
      .eq("id", relationship.id);
    if (updateError) {
      console.error("Last message update failed", updateError.message);
      return jsonResponse({ error: "Could not update the conversation." }, 500);
    }
    if (userMessageCount > 0 && userMessageCount % 6 === 0) {
      const memoryHistory = history;
      const previousMemory = relationship.memory_note;
      EdgeRuntime.waitUntil(
        updateMemory(admin, relationship.id, previousMemory, memoryHistory, language),
      );
    }
  }

  return jsonResponse({ reply });
});

/**
 * End-of-conversation summary: saves the key points as the friend's memory
 * (signed-in users) and returns them so the app can keep them (guests too).
 */
async function handleSummarize(
  body: ChatRequest,
  request: Request,
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<Response> {
  const language: Language = body.language === "en" ? "en" : "ko";
  if (!body.relationshipId) return jsonResponse({ error: "A relationship is required." }, 400);
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const bearer = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: authData } = bearer ? await admin.auth.getUser(bearer) : { data: { user: null } };
  const user = authData?.user ?? null;

  let history = safeHistory(body.history);
  let previousMemory = typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";

  if (user) {
    const { data: relationship, error } = await admin
      .from("relationships")
      .select("id,memory_note")
      .eq("id", body.relationshipId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) return jsonResponse({ error: "Could not load this conversation." }, 500);
    if (!relationship) return jsonResponse({ error: "Conversation not found." }, 404);
    previousMemory = relationship.memory_note;
    const { data: rows, error: messagesError } = await admin
      .from("messages")
      .select("role,content")
      .eq("relationship_id", relationship.id)
      .order("created_at", { ascending: false })
      .limit(40);
    if (messagesError) return jsonResponse({ error: "Could not load messages." }, 500);
    history = safeHistory((rows ?? []).reverse());
  }
  if (!history.some((message) => message.role === "user")) {
    return jsonResponse({ memory: previousMemory });
  }

  let memory: string;
  try {
    memory = await summarizeConversation(previousMemory, history, language);
  } catch (error) {
    console.error("Summary failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "Could not summarize the conversation." }, 502);
  }
  if (user) {
    const { error } = await admin
      .from("relationships")
      .update({ memory_note: memory })
      .eq("id", body.relationshipId)
      .eq("user_id", user.id);
    if (error) console.error("Memory save failed", error.message);
  }
  return jsonResponse({ memory });
}
