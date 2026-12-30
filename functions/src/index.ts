import { FieldValue } from "firebase-admin/firestore";
import { onRequest, type Request } from "firebase-functions/v2/https";
import {
  consumeTtsQuota,
  consumeTurnQuota,
  createStripeCheckout,
  createStripePortal,
  getUserSubscription,
  recordTurnUsage,
  stripeWebhook,
} from "./billing";
import { buildChatSystemPrompt, buildSummaryPrompt, getLocalizedCharacterField } from "./prompts";
import {
  auth,
  BUNDLED_PET_FALLBACKS,
  classifySafetyMessage,
  consumeGuestQuota,
  currentMonthKey,
  db,
  geminiApiKey,
  getGeminiClient,
  getTierLimits,
  isAdminUser,
  isVoiceEnabledForAll,
  LANGUAGE_BCP47,
  normalizeLanguage,
  REGION_PACKS,
  resolveGoogleVoice,
  SAFETY_REPLIES,
  verifyOptionalUser,
  type CharacterDoc,
  type Language,
  type RegionPack,
} from "./shared";

export { createStripeCheckout, createStripePortal, recordTurnUsage, stripeWebhook };

const REGION = "asia-northeast3";
const MAX_HISTORY = 20;
const TRIAL_LIMIT_SECONDS = 600;

type ChatMessage = { role: "user" | "assistant"; content: string };

function safeHistory(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-MAX_HISTORY)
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

function extractResponseText(interaction: { output_text?: string | null }): string {
  return (interaction.output_text ?? "").trim();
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

async function generateTextWithGemini(
  systemInstruction: string,
  messages: ChatMessage[],
  language: Language,
  modelOverride?: string,
  useMinimalThinking = false,
): Promise<string> {
  const steps = toInteractionSteps(messages);
  if (steps.length === 0) throw new Error("No user message to answer.");

  const model = modelOverride ?? process.env.GEMINI_CHAT_MODEL ?? "gemini-3.5-flash-lite";
  const client = getGeminiClient();
  const interaction = await client.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: steps,
    ...(useMinimalThinking ? { generation_config: { thinking_level: "minimal" } } : {}),
    store: false,
  });
  const text = extractResponseText(interaction);
  if (!text) return SAFETY_REPLIES[language].refusal;
  return text;
}

async function summarizeConversation(
  previousMemory: string,
  messages: ChatMessage[],
  language: Language,
): Promise<string> {
  const summaryModel = process.env.GEMINI_SUMMARY_MODEL ?? "gemini-3.1-flash-lite";
  const summary = await generateTextWithGemini(
    buildSummaryPrompt(language),
    [
      {
        role: "user",
        content: JSON.stringify({
          previousMemory,
          recentMessages: messages.slice(-40),
        }),
      },
    ],
    language,
    summaryModel,
    false,
  );
  return summary.slice(0, 3500);
}

function getBearerError(req: Request): boolean {
  return !req.headers.authorization?.startsWith("Bearer ");
}

async function getCharacterDoc(characterId: string, uid?: string): Promise<CharacterDoc | null> {
  if (characterId.startsWith("custom-") && uid) {
    const customSnap = await db
      .collection("users")
      .doc(uid)
      .collection("customFriends")
      .doc(characterId)
      .get();
    if (!customSnap.exists) return null;
    const data = customSnap.data() as Partial<CharacterDoc>;
    return {
      id: customSnap.id,
      name: data.name ?? customSnap.id,
      personality: data.personality ?? "",
      bio: data.bio ?? "",
      toneGuide: data.toneGuide ?? "",
      gender: data.gender === "male" ? "male" : "female",
      ageGroup:
        data.ageGroup === "teen" || data.ageGroup === "forties" ? data.ageGroup : "twenties",
      regionPack:
        data.regionPack && (REGION_PACKS as readonly string[]).includes(data.regionPack)
          ? data.regionPack
          : "kr",
      appearance: data.appearance,
      photoUrl: data.photoUrl ?? null,
      voiceId: data.voiceId,
      isPet: false,
      adminOnly: false,
    };
  }
  const snap = await db.collection("characters").doc(characterId).get();
  if (!snap.exists) return BUNDLED_PET_FALLBACKS[characterId] ?? null;
  const data = snap.data() as Partial<CharacterDoc>;
  return {
    id: snap.id,
    name: data.name ?? snap.id,
    personality: data.personality ?? "",
    bio: data.bio ?? "",
    toneGuide: data.toneGuide ?? "",
    gender: data.gender === "male" ? "male" : "female",
    ageGroup:
      data.ageGroup === "teen" || data.ageGroup === "forties" ? data.ageGroup : "twenties",
    regionPack:
      data.regionPack && (REGION_PACKS as readonly string[]).includes(data.regionPack)
        ? data.regionPack
        : "kr",
    appearance: data.appearance,
    supportedLangs: data.supportedLangs,
    translations: data.translations,
    photoUrl: data.photoUrl ?? null,
    voiceId: data.voiceId,
    isPet: data.isPet === true,
    adminOnly: data.adminOnly === true,
    safety: data.safety,
  };
}

function toMillis(value: unknown): number {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export const chat = onRequest(
  { region: REGION, cors: true, secrets: [geminiApiKey], timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    const body = (req.body ?? {}) as {
      action?: "chat" | "summarize";
      relationshipId?: string;
      characterId?: string;
      content?: string;
      guestId?: string;
      history?: unknown;
      memory?: string;
      nickname?: string;
      language?: string;
      uiLocale?: string;
      showTranslationHint?: boolean;
      userAgeGroup?: string | null;
      userGender?: string | null;
    };

    const chatLang = normalizeLanguage(body.language, "ko");
    const uiLocale = normalizeLanguage(body.uiLocale, chatLang);
    const user = await verifyOptionalUser(req);

    if (body.action === "summarize") {
      if (!body.relationshipId) {
        res.status(400).json({ error: "A relationship is required." });
        return;
      }
      let history = safeHistory(body.history);
      let previousMemory = typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";

      if (user) {
        const relRef = db
          .collection("users")
          .doc(user.uid)
          .collection("relationships")
          .doc(body.relationshipId);
        const relSnap = await relRef.get();
        if (!relSnap.exists) {
          res.status(404).json({ error: "Conversation not found." });
          return;
        }
        previousMemory = String(relSnap.data()?.memoryNote ?? "");
        const msgSnap = await relRef
          .collection("messages")
          .orderBy("createdAtMs", "desc")
          .limit(40)
          .get();
        history = safeHistory(
          msgSnap.docs
            .map((d) => ({ role: d.data().role, content: d.data().content }))
            .reverse(),
        );
      }

      if (!history.some((m) => m.role === "user")) {
        res.json({ memory: previousMemory });
        return;
      }
      try {
        const memory = await summarizeConversation(previousMemory, history, chatLang);
        if (user) {
          await db
            .collection("users")
            .doc(user.uid)
            .collection("relationships")
            .doc(body.relationshipId)
            .update({ memoryNote: memory, updatedAt: FieldValue.serverTimestamp() });
        }
        res.json({ memory });
      } catch (error) {
        console.error("Summary failed", error);
        res.status(502).json({ error: "Could not summarize the conversation." });
      }
      return;
    }

    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content || content.length > 1000) {
      res.status(400).json({ error: "Message must be between 1 and 1000 characters." });
      return;
    }
    if (!body.characterId || !body.relationshipId) {
      res.status(400).json({ error: "Character and relationship are required." });
      return;
    }

    const character =
      (await getCharacterDoc(body.characterId, user?.uid)) ??
      ({
        id: body.characterId,
        name: body.characterId,
        personality: "",
        bio: "",
        toneGuide: "",
        gender: "female",
        ageGroup: "twenties",
        regionPack: "kr",
      } as CharacterDoc);

    const isAdminFlag = user ? await isAdminUser(user) : false;
    if ((character.adminOnly || body.characterId.startsWith("pet-")) && !isAdminFlag) {
      res.status(403).json({ error: "Admin permission is required for this character." });
      return;
    }
    const effectiveChatLang: Language = character.isPet ? "ko" : chatLang;

    let history = safeHistory(body.history);
    let memory = typeof body.memory === "string" ? body.memory.slice(0, 3500) : "";
    let nickname = typeof body.nickname === "string" ? body.nickname.slice(0, 30) : "";
    let userAgeGroup: "teen" | "twenties" | "forties" | null =
      body.userAgeGroup === "teen" ||
      body.userAgeGroup === "twenties" ||
      body.userAgeGroup === "forties"
        ? body.userAgeGroup
        : null;
    let userGender: "female" | "male" | null =
      body.userGender === "female" || body.userGender === "male" ? body.userGender : null;
    let userMessageCount = 0;
    let allowLongTermMemory = true;
    let maxHistoryTurns = MAX_HISTORY;

    if (user) {
      const profileSnap = await db.collection("profiles").doc(user.uid).get();
      const profile = profileSnap.data();
      if (!profile?.consentedAt) {
        res.status(403).json({ error: "Required consent has not been recorded." });
        return;
      }
      if (typeof profile.nickname === "string") nickname = profile.nickname;
      if (
        profile.userAgeGroup === "teen" ||
        profile.userAgeGroup === "twenties" ||
        profile.userAgeGroup === "forties"
      ) {
        userAgeGroup = profile.userAgeGroup;
      }
      if (profile.userGender === "female" || profile.userGender === "male") {
        userGender = profile.userGender;
      }
      const admin = await isAdminUser(user);
      const sub = await getUserSubscription(user.uid);
      const limits = getTierLimits(sub.tier, sub.pricingRegion, admin);
      allowLongTermMemory = limits.longTermMemory;
      maxHistoryTurns = limits.maxHistoryTurns;

      const relRef = db
        .collection("users")
        .doc(user.uid)
        .collection("relationships")
        .doc(body.relationshipId);
      const relSnap = await relRef.get();
      if (!relSnap.exists || relSnap.data()?.characterId !== body.characterId) {
        res.status(404).json({ error: "Conversation not found." });
        return;
      }
      const rel = relSnap.data()!;
      if (rel.status === "trial" && !admin) {
        const confirmedSnap = await db
          .collection("users")
          .doc(user.uid)
          .collection("relationships")
          .where("status", "==", "confirmed")
          .get();
        if (confirmedSnap.size >= limits.maxActiveFriends) {
          res.status(409).json({ error: "friend_limit_reached" });
          return;
        }
        const activeSinceMs =
          typeof rel.trialActiveSinceMs === "number" ? rel.trialActiveSinceMs : null;
        const usedSeconds = typeof rel.trialSecondsUsed === "number" ? rel.trialSecondsUsed : 0;
        const elapsed =
          usedSeconds +
          (activeSinceMs === null ? 0 : Math.max(0, Math.floor((Date.now() - activeSinceMs) / 1000)));
        if (activeSinceMs === null || elapsed >= TRIAL_LIMIT_SECONDS) {
          res.status(409).json({ error: "The free trial has ended." });
          return;
        }
      }

      const turnQuota = await consumeTurnQuota(user.uid, sub.tier, sub.pricingRegion, admin);
      if (!turnQuota.allowed) {
        res.status(429).json({ error: "daily_turn_limit_reached", ...turnQuota });
        return;
      }

      memory = allowLongTermMemory && typeof rel.memoryNote === "string" ? rel.memoryNote : "";
      userMessageCount = (typeof rel.userMessageCount === "number" ? rel.userMessageCount : 0) + 1;
      const isCrisis = classifySafetyMessage(content) === "crisis";
      const nowMs = Date.now();
      await relRef.collection("messages").add({
        role: "user",
        content,
        isCrisis,
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
      });
      const recentSnap = await relRef
        .collection("messages")
        .orderBy("createdAtMs", "desc")
        .limit(maxHistoryTurns)
        .get();
      history = safeHistory(
        recentSnap.docs
          .map((d) => ({ role: d.data().role, content: d.data().content }))
          .reverse(),
      );
      await relRef.update({
        lastMessage: content,
        userMessageCount,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      const guestId = typeof body.guestId === "string" ? body.guestId : "";
      if (guestId.length < 8 || guestId.length > 100) {
        res.status(401).json({ error: "A valid guest session is required." });
        return;
      }
      const allowed = await consumeGuestQuota(guestId, 60);
      if (!allowed) {
        res.status(429).json({ error: "Guest message limit reached." });
        return;
      }
      allowLongTermMemory = false;
      memory = "";
      history = [...history, { role: "user" as const, content }].slice(-10);
    }

    const safety = classifySafetyMessage(content);
    const expectHint = Boolean(body.showTranslationHint && chatLang !== uiLocale);
    let reply = "";
    let hint: string | undefined;

    if (safety) {
      reply = SAFETY_REPLIES[chatLang][safety];
    } else {
      try {
        const recentAiReplies = history
          .filter((m) => m.role === "assistant")
          .slice(-6)
          .map((m) => m.content);
        const system = buildChatSystemPrompt({
          character,
          chatLang: effectiveChatLang,
          uiLocale,
          showTranslationHint: !character.isPet && expectHint,
          nickname,
          memory,
          recentAiReplies,
          userAgeGroup,
          userGender,
        });
        const raw = await generateTextWithGemini(system, history, effectiveChatLang, undefined, true);
        const parsed = splitReplyAndHint(raw, !character.isPet && expectHint);
        reply = parsed.reply;
        hint = parsed.hint;
      } catch (error) {
        console.error("Gemini chat failed", error);
        res.status(502).json({ error: "The AI could not reply. Please try again." });
        return;
      }
    }

    if (user) {
      const relRef = db
        .collection("users")
        .doc(user.uid)
        .collection("relationships")
        .doc(body.relationshipId);
      const nowMs = Date.now();
      await relRef.collection("messages").add({
        role: "assistant",
        content: reply,
        ...(hint ? { hint } : {}),
        isCrisis: safety === "crisis",
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
      });
      await relRef.update({
        lastMessage: reply,
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (allowLongTermMemory && userMessageCount > 0 && userMessageCount % 6 === 0) {
        try {
          const updatedMemory = await summarizeConversation(memory, history, chatLang);
          await relRef.update({
            memoryNote: updatedMemory,
            updatedAt: FieldValue.serverTimestamp(),
          });
        } catch (err) {
          console.error("Background summary failed", err);
        }
      }
    }

    res.json({ reply, ...(hint ? { hint } : {}) });
  },
);

export const startChat = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const body = (req.body ?? {}) as {
    characterId?: string;
    chatLanguage?: string;
    fallbackBio?: string;
  };
  if (!body.characterId || body.characterId.length > 100) {
    res.status(400).json({ error: "A character is required." });
    return;
  }
  const chatLang = normalizeLanguage(body.chatLanguage, "ko");
  const profileSnap = await db.collection("profiles").doc(user.uid).get();
  if (!profileSnap.data()?.consentedAt) {
    res.status(403).json({ error: "Complete the required consent before starting a chat." });
    return;
  }

  const character = await getCharacterDoc(body.characterId, user.uid);
  if (!character && !body.fallbackBio) {
    res.status(404).json({ error: "Friend not found." });
    return;
  }
  const admin = await isAdminUser(user);
  const sub = await getUserSubscription(user.uid);
  const limits = getTierLimits(sub.tier, sub.pricingRegion, admin);
  if ((character?.adminOnly || body.characterId.startsWith("pet-")) && !admin) {
    res.status(403).json({ error: "Admin permission is required for this character." });
    return;
  }
  const greetingText = character
    ? getLocalizedCharacterField(character, character.isPet ? "ko" : chatLang).bio
    : String(body.fallbackBio ?? "");

  const relCol = db.collection("users").doc(user.uid).collection("relationships");
  const existingSnap = await relCol.where("characterId", "==", body.characterId).limit(1).get();
  if (!existingSnap.empty) {
    const docSnap = existingSnap.docs[0];
    const relData = docSnap.data();
    const msgSnap = await docSnap.ref
      .collection("messages")
      .orderBy("createdAtMs", "asc")
      .limit(500)
      .get();
    res.json({
      relationship: {
        id: docSnap.id,
        characterId: relData.characterId,
        status: relData.status,
        startedAtMs: relData.startedAtMs ?? toMillis(relData.startedAt),
        trialSecondsUsed: relData.trialSecondsUsed ?? 0,
        trialActiveSinceMs: relData.trialActiveSinceMs ?? null,
        memoryNote: relData.memoryNote ?? "",
        userMessageCount: relData.userMessageCount ?? 0,
      },
      messages: msgSnap.docs.map((m) => ({
        id: m.id,
        role: m.data().role,
        content: m.data().content,
        ...(m.data().hint ? { hint: m.data().hint } : {}),
        createdAtMs: m.data().createdAtMs ?? toMillis(m.data().createdAt),
      })),
      existing: true,
    });
    return;
  }

  const nowMs = Date.now();
  try {
    const created = await db.runTransaction(async (tx) => {
      if (!admin) {
        const confirmedSnap = await tx.get(relCol.where("status", "==", "confirmed"));
        if (confirmedSnap.size >= limits.maxActiveFriends) {
          throw new Error("friend_limit_reached");
        }
      }
      const relRef = relCol.doc();
      tx.set(relRef, {
        characterId: body.characterId,
        status: "trial",
        startedAtMs: nowMs,
        startedAt: FieldValue.serverTimestamp(),
        trialSecondsUsed: 0,
        trialActiveSinceMs: nowMs,
        lastMessage: greetingText,
        memoryNote: "",
        userMessageCount: 0,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const msgRef = relRef.collection("messages").doc();
      tx.set(msgRef, {
        role: "assistant",
        content: greetingText,
        isCrisis: false,
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { relId: relRef.id, msgId: msgRef.id };
    });

    res.json({
      relationship: {
        id: created.relId,
        characterId: body.characterId,
        status: "trial",
        startedAtMs: nowMs,
        trialSecondsUsed: 0,
        trialActiveSinceMs: nowMs,
        memoryNote: "",
        userMessageCount: 0,
      },
      messages: [
        {
          id: created.msgId,
          role: "assistant",
          content: greetingText,
          createdAtMs: nowMs,
        },
      ],
      existing: false,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "friend_limit_reached") {
      res.status(409).json({ error: "friend_limit_reached" });
      return;
    }
    console.error("startChat failed", error);
    res.status(500).json({ error: "Could not start this chat." });
  }
});

export const confirmFriend = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const relationshipId = (req.body as { relationshipId?: string })?.relationshipId;
  if (!relationshipId) {
    res.status(400).json({ error: "A relationship is required." });
    return;
  }
  const admin = await isAdminUser(user);
  const sub = await getUserSubscription(user.uid);
  const limits = getTierLimits(sub.tier, sub.pricingRegion, admin);
  const relCol = db.collection("users").doc(user.uid).collection("relationships");
  const relRef = relCol.doc(relationshipId);
  try {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(relRef);
      if (!snap.exists) throw new Error("relationship_not_found");
      if (snap.data()?.status === "confirmed") return;
      if (!admin) {
        const confirmedSnap = await tx.get(relCol.where("status", "==", "confirmed"));
        if (confirmedSnap.size >= limits.maxActiveFriends) throw new Error("friend_limit_reached");
      }
      tx.update(relRef, {
        status: "confirmed",
        trialActiveSinceMs: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    res.json({ ok: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "unknown";
    if (msg === "friend_limit_reached") {
      res.status(409).json({ error: "friend_limit_reached" });
      return;
    }
    if (msg === "relationship_not_found") {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    res.status(500).json({ error: "Could not confirm friend." });
  }
});

export const pauseTrial = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const relationshipId = (req.body as { relationshipId?: string })?.relationshipId;
  if (!relationshipId) {
    res.status(400).json({ error: "A relationship is required." });
    return;
  }
  const relRef = db
    .collection("users")
    .doc(user.uid)
    .collection("relationships")
    .doc(relationshipId);
  try {
    const trialSecondsUsed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(relRef);
      if (!snap.exists) throw new Error("relationship_not_found");
      const data = snap.data()!;
      const used = typeof data.trialSecondsUsed === "number" ? data.trialSecondsUsed : 0;
      const activeSince =
        typeof data.trialActiveSinceMs === "number" ? data.trialActiveSinceMs : null;
      const nextUsed =
        activeSince === null
          ? used
          : Math.min(
              TRIAL_LIMIT_SECONDS,
              used + Math.max(0, Math.floor((Date.now() - activeSince) / 1000)),
            );
      tx.update(relRef, {
        trialSecondsUsed: nextUsed,
        trialActiveSinceMs: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return nextUsed;
    });
    res.json({ trialSecondsUsed });
  } catch (error) {
    if (error instanceof Error && error.message === "relationship_not_found") {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    res.status(500).json({ error: "Could not pause trial." });
  }
});

export const resumeTrial = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const relationshipId = (req.body as { relationshipId?: string })?.relationshipId;
  if (!relationshipId) {
    res.status(400).json({ error: "A relationship is required." });
    return;
  }
  const relRef = db
    .collection("users")
    .doc(user.uid)
    .collection("relationships")
    .doc(relationshipId);
  try {
    const trialActiveSinceMs = await db.runTransaction(async (tx) => {
      const snap = await tx.get(relRef);
      if (!snap.exists) throw new Error("relationship_not_found");
      const data = snap.data()!;
      const used = typeof data.trialSecondsUsed === "number" ? data.trialSecondsUsed : 0;
      if (used >= TRIAL_LIMIT_SECONDS) throw new Error("trial_expired");
      if (typeof data.trialActiveSinceMs === "number") return data.trialActiveSinceMs;
      const nowMs = Date.now();
      tx.update(relRef, {
        trialActiveSinceMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return nowMs;
    });
    res.json({ trialActiveSinceMs });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "unknown";
    if (msg === "trial_expired") {
      res.status(409).json({ error: "trial_expired" });
      return;
    }
    if (msg === "relationship_not_found") {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    res.status(500).json({ error: "Could not resume trial." });
  }
});

async function deleteRelationshipWithMessages(relRef: FirebaseFirestore.DocumentReference) {
  const msgSnap = await relRef.collection("messages").get();
  const batch = db.batch();
  for (const docSnap of msgSnap.docs) {
    batch.delete(docSnap.ref);
  }
  batch.delete(relRef);
  await batch.commit();
}

export const endChat = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const relationshipId = (req.body as { relationshipId?: string })?.relationshipId;
  if (!relationshipId) {
    res.status(400).json({ error: "A relationship is required." });
    return;
  }
  const relRef = db
    .collection("users")
    .doc(user.uid)
    .collection("relationships")
    .doc(relationshipId);
  const relSnap = await relRef.get();
  if (!relSnap.exists) {
    res.status(404).json({ error: "Conversation not found." });
    return;
  }
  const characterId = String(relSnap.data()?.characterId ?? "");
  if (characterId) {
    await db
      .collection("users")
      .doc(user.uid)
      .collection("pastFriends")
      .doc(characterId)
      .set({ characterId, leftAt: FieldValue.serverTimestamp() });
  }
  await deleteRelationshipWithMessages(relRef);
  res.json({ ok: true });
});

export const migrateGuest = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const body = (req.body ?? {}) as {
    guestId?: string;
    relationships?: Array<{
      characterId: string;
      status: "trial" | "confirmed";
      startedAt: number;
      trialSecondsUsed?: number;
      trialActiveSince?: number | null;
      memory: string;
      messages: Array<{ role: "user" | "assistant"; content: string; createdAt: number; hint?: string }>;
    }>;
    pastCharacterIds?: string[];
  };
  if (
    !body.guestId ||
    body.guestId.length < 8 ||
    body.guestId.length > 100 ||
    !Array.isArray(body.relationships) ||
    body.relationships.length > 2
  ) {
    res.status(400).json({ error: "Guest conversation data is invalid." });
    return;
  }
  const profileSnap = await db.collection("profiles").doc(user.uid).get();
  if (!profileSnap.data()?.consentedAt) {
    res.status(403).json({ error: "Required consent has not been recorded." });
    return;
  }
  const relCol = db.collection("users").doc(user.uid).collection("relationships");
  const existing = await relCol.limit(1).get();
  if (!existing.empty) {
    res.status(409).json({ error: "Account already has active conversations." });
    return;
  }
  const seen = new Set<string>();
  for (const item of body.relationships) {
    if (!item.characterId || seen.has(item.characterId)) continue;
    seen.add(item.characterId);
    const messages = (item.messages ?? [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && m.content?.trim())
      .slice(-500);
    const relRef = relCol.doc();
    await relRef.set({
      characterId: item.characterId,
      status: item.status === "confirmed" ? "confirmed" : "trial",
      startedAtMs: item.startedAt || Date.now(),
      startedAt: FieldValue.serverTimestamp(),
      trialSecondsUsed: item.trialSecondsUsed ?? 0,
      trialActiveSinceMs: item.trialActiveSince ?? null,
      memoryNote: (item.memory ?? "").slice(0, 3500),
      lastMessage: messages[messages.length - 1]?.content ?? "",
      userMessageCount: messages.filter((m) => m.role === "user").length,
      updatedAt: FieldValue.serverTimestamp(),
    });
    const batch = db.batch();
    for (const m of messages) {
      batch.set(relRef.collection("messages").doc(), {
        role: m.role,
        content: m.content.slice(0, 1000),
        ...(m.hint ? { hint: m.hint.slice(0, 1000) } : {}),
        isCrisis: false,
        createdAtMs: m.createdAt || Date.now(),
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    if (messages.length > 0) await batch.commit();
  }
  for (const id of (body.pastCharacterIds ?? []).slice(0, 64)) {
    if (typeof id === "string" && id.trim()) {
      await db
        .collection("users")
        .doc(user.uid)
        .collection("pastFriends")
        .doc(id)
        .set({ characterId: id, leftAt: FieldValue.serverTimestamp() });
    }
  }
  res.json({ ok: true, transferred: seen.size });
});

export const report = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const reasons = new Set(["inappropriate", "unsafe", "factual", "other"]);
  const body = (req.body ?? {}) as {
    relationshipId?: string;
    characterId?: string;
    messageId?: string;
    content?: string;
    reason?: string;
    guestId?: string;
  };
  if (
    !body.characterId ||
    !body.reason ||
    !reasons.has(body.reason) ||
    typeof body.content !== "string" ||
    body.content.length < 1 ||
    body.content.length > 1000
  ) {
    res.status(400).json({ error: "A valid message and report reason are required." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user && (!body.guestId || body.guestId.length < 8 || body.guestId.length > 100)) {
    res.status(401).json({ error: "A valid guest session is required." });
    return;
  }
  await db.collection("reports").add({
    reporterId: user?.uid ?? null,
    reporterEmail: user?.email ?? null,
    reporterGuestId: user ? null : body.guestId,
    relationshipId: body.relationshipId ?? null,
    messageId: body.messageId ?? null,
    characterId: body.characterId,
    messageContent: body.content,
    reason: body.reason,
    createdAt: FieldValue.serverTimestamp(),
  });
  res.json({ ok: true });
});

export const deleteAccount = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  try {
    const reportSnap = await db.collection("reports").where("reporterId", "==", user.uid).get();
    if (!reportSnap.empty) {
      const batch = db.batch();
      for (const d of reportSnap.docs) {
        batch.update(d.ref, { reporterId: null, reporterEmail: null });
      }
      await batch.commit();
    }
    const relSnap = await db.collection("users").doc(user.uid).collection("relationships").get();
    for (const r of relSnap.docs) {
      await deleteRelationshipWithMessages(r.ref);
    }
    const pastSnap = await db.collection("users").doc(user.uid).collection("pastFriends").get();
    if (!pastSnap.empty) {
      const batch = db.batch();
      for (const p of pastSnap.docs) batch.delete(p.ref);
      await batch.commit();
    }
    await db.collection("profiles").doc(user.uid).delete();
    await db.collection("userRoles").doc(user.uid).delete();
    await auth.deleteUser(user.uid);
    res.json({ ok: true });
  } catch (error) {
    console.error("deleteAccount failed", error);
    res.status(500).json({ error: "Could not delete the account." });
  }
});

/**
 * Google Voice TTS (Gemini 3.8 Flash-Lite TTS).
 * Enabled for admin accounts (kylieyoo55@gmail.com) by default so admins can test
 * voice playback while regular users stay text-only.
 */
export const voiceTts = onRequest(
  { region: REGION, cors: true, secrets: [geminiApiKey], timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== "POST" && req.method !== "GET") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    const user = await verifyOptionalUser(req);
    if (!user && !isVoiceEnabledForAll()) {
      res.status(401).json({ error: "tts_upgrade_required" });
      return;
    }
    const admin = user ? await isAdminUser(user) : false;

    const text =
      req.method === "GET"
        ? String(req.query.text ?? "").trim().slice(0, 600)
        : String((req.body as { text?: string })?.text ?? "").trim().slice(0, 600);
    const voiceId =
      req.method === "GET"
        ? String(req.query.voiceId ?? "")
        : String((req.body as { voiceId?: string })?.voiceId ?? "");
    if (!text) {
      res.status(400).json({ error: "Text is required." });
      return;
    }

    let charsUsed = 0;
    let charsLimit = 999999;
    if (user && !admin && !isVoiceEnabledForAll()) {
      const sub = await getUserSubscription(user.uid);
      const quota = await consumeTtsQuota(
        user.uid,
        text.length,
        sub.tier,
        sub.pricingRegion,
        false,
      );
      if (!quota.allowed) {
        const code = quota.reason === "tts_upgrade_required" ? 402 : 429;
        res.status(code).json({
          error: quota.reason ?? "tts_daily_limit_reached",
          charsUsed: quota.dailyTtsChars,
          charsLimit: quota.ttsDailyCharLimit,
        });
        return;
      }
      charsUsed = quota.dailyTtsChars;
      charsLimit = quota.ttsDailyCharLimit;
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
                text,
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
        res.status(502).json({ error: "Google Voice TTS returned empty audio." });
        return;
      }
      const audioBuffer = Buffer.from(base64Audio, "base64");
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.setHeader("X-TTS-Chars-Used", String(charsUsed));
      res.setHeader("X-TTS-Chars-Limit", String(charsLimit));
      res.setHeader("Access-Control-Expose-Headers", "X-TTS-Chars-Used, X-TTS-Chars-Limit");
      res.status(200).send(audioBuffer);
    } catch (error) {
      console.error("Google Voice TTS failed", error);
      res.status(502).json({ error: "Voice generation failed." });
    }
  },
);

/**
 * Google Gemini Speech-to-Text (gemini-transcribe-1).
 * Enabled for admin accounts (kylieyoo55@gmail.com) by default for testing.
 */
export const voiceStt = onRequest(
  { region: REGION, cors: true, secrets: [geminiApiKey], timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }
    if (getBearerError(req)) {
      res.status(401).json({ error: "Authentication is required." });
      return;
    }
    const user = await verifyOptionalUser(req);
    const admin = await isAdminUser(user);
    if (!admin && !isVoiceEnabledForAll()) {
      res.status(403).json({ error: "Voice input is enabled for admin testing only." });
      return;
    }

    const body = (req.body ?? {}) as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };
    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
    if (!audioBase64) {
      res.status(400).json({ error: "Audio data is required." });
      return;
    }
    const decodedSize = Math.floor((audioBase64.length * 3) / 4);
    if (decodedSize > 10 * 1024 * 1024) {
      res.status(400).json({ error: "Audio must be under 10 MB." });
      return;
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
      const text = extractResponseText(interaction);
      if (!text) {
        res.status(422).json({ error: "No speech was recognized." });
        return;
      }
      res.json({ text: text.slice(0, 1000) });
    } catch (error) {
      console.error("Google STT failed", error);
      res.status(502).json({ error: "Speech transcription failed." });
    }
  },
);

export const seedCharacters = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!(await isAdminUser(user))) {
    res.status(403).json({ error: "Admin permission is required." });
    return;
  }
  const body = (req.body ?? {}) as { characters?: Array<Partial<CharacterDoc>> };
  if (!Array.isArray(body.characters) || body.characters.length === 0 || body.characters.length > 100) {
    res.status(400).json({ error: "Provide between 1 and 100 characters." });
    return;
  }
  const batch = db.batch();
  let count = 0;
  for (const item of body.characters) {
    if (!item.id || !item.name) continue;
    const regionPack: RegionPack =
      item.regionPack && (REGION_PACKS as readonly string[]).includes(item.regionPack)
        ? item.regionPack
        : "kr";
    const ref = db.collection("characters").doc(item.id);
    batch.set(
      ref,
      {
        name: String(item.name).slice(0, 40),
        personality: String(item.personality ?? "").slice(0, 200),
        bio: String(item.bio ?? "").slice(0, 500),
        toneGuide: String(item.toneGuide ?? "").slice(0, 1000),
        gender: item.gender === "male" ? "male" : "female",
        ageGroup:
          item.ageGroup === "teen" || item.ageGroup === "forties" ? item.ageGroup : "twenties",
        regionPack,
        appearance: item.appearance ? String(item.appearance).slice(0, 500) : "",
        supportedLangs: Array.isArray(item.supportedLangs)
          ? item.supportedLangs.slice(0, 10)
          : ["ko", "en", "ja", "zh-CN", "id", "es"],
        translations: item.translations ?? {},
        voiceId: String(item.voiceId ?? `${item.gender === "male" ? "male" : "female"}-${item.ageGroup ?? "twenties"}`).slice(0, 100),
        photoUrl: item.photoUrl ?? null,
        isPet: item.isPet === true,
        adminOnly: item.adminOnly === true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    count += 1;
  }
  await batch.commit();
  res.json({ ok: true, count });
});

export const saveCustomFriend = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }

  const body = (req.body ?? {}) as {
    id?: string;
    name?: string;
    personality?: string;
    bio?: string;
    toneGuide?: string;
    gender?: string;
    ageGroup?: string;
    regionPack?: string;
    photoUrl?: string | null;
  };
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 30) : "";
  if (!name) {
    res.status(400).json({ error: "Friend name is required." });
    return;
  }
  const personality = typeof body.personality === "string" ? body.personality.trim().slice(0, 120) : "";
  const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 300) : "";
  const toneGuide = typeof body.toneGuide === "string" ? body.toneGuide.trim().slice(0, 800) : "";
  const gender: "female" | "male" = body.gender === "male" ? "male" : "female";
  const ageGroup: "teen" | "twenties" | "forties" =
    body.ageGroup === "teen" || body.ageGroup === "forties" ? body.ageGroup : "twenties";
  const regionPack: RegionPack =
    body.regionPack && (REGION_PACKS as readonly string[]).includes(body.regionPack)
      ? (body.regionPack as RegionPack)
      : "kr";
  const photoUrl =
    typeof body.photoUrl === "string" && body.photoUrl.trim()
      ? body.photoUrl.trim().slice(0, 2000)
      : null;

  const admin = await isAdminUser(user);
  const sub = await getUserSubscription(user.uid);
  const limits = getTierLimits(sub.tier, sub.pricingRegion, admin);

  if (limits.customCharacterLimit <= 0) {
    res.status(402).json({ error: "custom_friend_upgrade_required" });
    return;
  }

  const colRef = db.collection("users").doc(user.uid).collection("customFriends");
  const monthKey = currentMonthKey();
  const isEdit = typeof body.id === "string" && body.id.startsWith("custom-");
  const friendId = isEdit
    ? body.id!
    : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const docRef = colRef.doc(friendId);

  try {
    const saved = await db.runTransaction(async (tx) => {
      if (isEdit) {
        const snap = await tx.get(docRef);
        if (!snap.exists) throw new Error("custom_friend_not_found");
        const prev = snap.data() ?? {};
        const prevMonth = typeof prev.editMonthKey === "string" ? prev.editMonthKey : "";
        const prevCount =
          prevMonth === monthKey && typeof prev.editCountThisMonth === "number"
            ? prev.editCountThisMonth
            : 0;
        if (!admin && limits.customEditsPerMonth < 999 && prevCount >= limits.customEditsPerMonth) {
          throw new Error("custom_friend_edit_limit_reached");
        }
        const nextCount = prevCount + 1;
        const record = {
          name,
          personality,
          bio,
          toneGuide,
          gender,
          ageGroup,
          regionPack,
          photoUrl,
          voiceId: `${gender}-${ageGroup}`,
          isCustom: true,
          ownerUserId: user.uid,
          editMonthKey: monthKey,
          editCountThisMonth: nextCount,
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(docRef, record, { merge: true });
        return {
          id: friendId,
          ...record,
          createdAt: typeof prev.createdAtMs === "number" ? prev.createdAtMs : Date.now(),
        };
      }

      const existingSnap = await tx.get(colRef);
      if (!admin && existingSnap.size >= limits.customCharacterLimit) {
        throw new Error("custom_friend_limit_reached");
      }
      const nowMs = Date.now();
      const record = {
        name,
        personality,
        bio,
        toneGuide,
        gender,
        ageGroup,
        regionPack,
        photoUrl,
        voiceId: `${gender}-${ageGroup}`,
        isCustom: true,
        ownerUserId: user.uid,
        editMonthKey: monthKey,
        editCountThisMonth: 0,
        createdAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      tx.set(docRef, record);
      return {
        id: friendId,
        name,
        personality,
        bio,
        toneGuide,
        gender,
        ageGroup,
        regionPack,
        photoUrl,
        voiceId: `${gender}-${ageGroup}`,
        isCustom: true,
        ownerUserId: user.uid,
        editMonthKey: monthKey,
        editCountThisMonth: 0,
        createdAt: nowMs,
      };
    });
    res.json({ ok: true, friend: saved });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "unknown";
    if (msg === "custom_friend_limit_reached") {
      res.status(402).json({ error: msg });
      return;
    }
    if (msg === "custom_friend_edit_limit_reached") {
      res.status(403).json({ error: msg });
      return;
    }
    if (msg === "custom_friend_not_found") {
      res.status(404).json({ error: msg });
      return;
    }
    console.error("saveCustomFriend failed", error);
    res.status(500).json({ error: "Could not save custom friend." });
  }
});

export const deleteCustomFriend = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!user) {
    res.status(401).json({ error: "Authentication is required." });
    return;
  }
  const friendId = typeof (req.body as { friendId?: string })?.friendId === "string"
    ? (req.body as { friendId?: string }).friendId!.trim()
    : "";
  if (!friendId || !friendId.startsWith("custom-")) {
    res.status(400).json({ error: "A valid custom friend id is required." });
    return;
  }
  await db.collection("users").doc(user.uid).collection("customFriends").doc(friendId).delete();
  res.json({ ok: true });
});

export const syncAdmin = onRequest({ region: REGION, cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }
  const user = await verifyOptionalUser(req);
  if (!(await isAdminUser(user))) {
    res.status(403).json({ error: "Admin permission is required." });
    return;
  }
  try {
    const authUser = await auth.getUser(user!.uid);
    await auth.setCustomUserClaims(user!.uid, {
      ...(authUser.customClaims ?? {}),
      admin: true,
    });
    await db.collection("userRoles").doc(user!.uid).set(
      {
        role: "admin",
        email: user!.email ?? "",
        syncedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    const [charSnap, reportSnap, subSnap, profileSnap] = await Promise.all([
      db.collection("characters").get(),
      db.collection("reports").get(),
      db.collection("adminSubscriptions").get(),
      db.collection("profiles").get(),
    ]);
    let activePro = 0;
    let activePlus = 0;
    for (const d of subSnap.docs) {
      const sd = d.data();
      if (sd.status === "active" || sd.status === "trialing") {
        if (sd.tier === "pro") activePro += 1;
        else if (sd.tier === "plus") activePlus += 1;
      }
    }
    const ageCounts = { teen: 0, twenties: 0, forties: 0, unset: 0 };
    const genderCounts = { female: 0, male: 0, unset: 0 };
    for (const d of profileSnap.docs) {
      const pd = d.data();
      if (pd.userAgeGroup === "teen") ageCounts.teen += 1;
      else if (pd.userAgeGroup === "twenties") ageCounts.twenties += 1;
      else if (pd.userAgeGroup === "forties") ageCounts.forties += 1;
      else ageCounts.unset += 1;

      if (pd.userGender === "female") genderCounts.female += 1;
      else if (pd.userGender === "male") genderCounts.male += 1;
      else genderCounts.unset += 1;
    }
    res.json({
      ok: true,
      claimsSynced: true,
      stats: {
        characterCount: charSnap.size,
        reportCount: reportSnap.size,
        activePro,
        activePlus,
        memberStats: {
          totalProfiles: profileSnap.size,
          ageCounts,
          genderCounts,
        },
      },
    });
  } catch (error) {
    console.error("syncAdmin failed", error);
    res.status(500).json({ error: "Could not sync admin account." });
  }
});
