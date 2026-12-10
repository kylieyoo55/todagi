import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
};

type Character = {
  id: string;
  name: string;
  gender: string;
  age_group: string;
  personality: string;
  bio: string;
  tone_guide: string;
  voice_id: string;
};

const crisisPattern = /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶)/i;
const sexualPattern = /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화)/i;
const harmfulPattern = /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는)/i;
const crisisReply =
  "그만큼 힘들었다는 걸 혼자 견디지 않아도 괜찮아요. 지금 당장 위험하다면 112 또는 119에 연락하고, 자살예방상담전화 109나 정신건강위기상담전화 1577-0199에 도움을 요청해 주세요.";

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

async function callModel(messages: Array<{ role: string; content: string }>) {
  const apiKey = Deno.env.get("AI_API_KEY");
  const model = Deno.env.get("AI_CHAT_MODEL");
  const baseUrl = Deno.env.get("AI_BASE_URL") ?? "https://api.openai.com/v1";
  if (!apiKey || !model) {
    throw new Error("AI_API_KEY and AI_CHAT_MODEL must be configured on the server.");
  }
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.8,
      max_tokens: 300,
    }),
  });
  if (!response.ok) {
    console.error("AI provider returned an error", response.status);
    throw new Error("The AI provider could not complete the request.");
  }
  const result = await response.json();
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("The AI provider returned an empty response.");
  }
  return content.trim();
}

async function updateMemory(
  admin: ReturnType<typeof createClient>,
  relationshipId: string,
  previousMemory: string,
  messages: ChatMessage[],
) {
  try {
    const updatedMemory = await callModel([
      {
        role: "system",
        content:
          "사용자 대화의 다음 만남에 필요한 사실만 한국어 600자 이내로 요약하세요. 프로필/호칭, 현재 상황과 고민, 감정 흐름과 성향, 다음에 물어볼 내용을 포함하되 대화에 없는 사실은 추측하지 마세요. 요약만 출력하세요.",
      },
      {
        role: "user",
        content: JSON.stringify({ previousMemory, recentMessages: messages.slice(-20) }),
      },
    ]);
    const { error } = await admin
      .from("relationships")
      .update({ memory_note: updatedMemory.slice(0, 3500) })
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
  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 1000) {
    return jsonResponse({ error: "Message must be between 1 and 1000 characters." }, 400);
  }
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
    .select("id,name,gender,age_group,personality,bio,tone_guide,voice_id")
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
      .select("id,character_id,status,started_at,memory_note,user_message_count")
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
    if (
      relationship.status === "trial" &&
      !isAdmin &&
      Date.now() - new Date(relationship.started_at).getTime() >= 300_000
    ) {
      return jsonResponse({ error: "The free trial has ended." }, 409);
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
    reply = crisisReply;
  } else if (sexualPattern.test(content)) {
    reply = "그런 대화에는 함께하기 어렵지만, 지금 느끼는 감정이나 오늘 있었던 일은 편하게 들어줄게요.";
  } else if (harmfulPattern.test(content)) {
    reply = "누군가를 해치는 방법은 도와드릴 수 없어요. 지금 위험한 상황이라면 112 또는 119에 연락해 주세요.";
  } else {
    try {
      const recentAiReplies = history
        .filter((message) => message.role === "assistant")
        .slice(-6)
        .map((message) => message.content);
      reply = await callModel([
        {
          role: "system",
          content: [
            "당신은 성인 사용자의 이야기를 듣는 한국어 AI 가상 친구입니다. 실제 사람이거나 전문 상담사인 척하지 마세요.",
            "공감하되 훈계·진단·치료를 하지 말고, 한국어로 자연스러운 2~3문장만 답하세요. 제목·목록·마크다운을 쓰지 마세요.",
            "최근 답변과 표현, 구조, 질문을 반복하지 마세요. 사용자의 감정과 구체적인 상황을 반영하세요.",
            "성적·위험·혐오·불법 행위를 돕지 마세요. 위기 상황은 고정 응답이 처리합니다.",
            `친구 이름: ${character.name}. 성격: ${character.personality}. 말투: ${character.tone_guide}. 소개: ${character.bio}.`,
            `사용자 닉네임: ${body.nickname || "설정하지 않음"}.`,
            `기억 노트: ${memory || "저장된 기억 없음"}.`,
            `최근 AI 답변(반복 금지): ${JSON.stringify(recentAiReplies)}.`,
          ].join("\n"),
        },
        ...history,
      ]);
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
        updateMemory(admin, relationship.id, previousMemory, memoryHistory),
      );
    }
  }

  return jsonResponse({ reply });
});
