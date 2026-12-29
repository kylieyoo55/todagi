import { GoogleGenAI } from "@google/genai";

export const SUPPORTED_LANGUAGES = ["ko", "en", "ja", "zh-CN", "id", "es"] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const REGION_PACKS = ["kr", "jp", "zh", "id", "es"] as const;
export type RegionPack = (typeof REGION_PACKS)[number];

export const LANGUAGE_BCP47: Record<Language, string> = {
  ko: "ko-KR",
  en: "en-US",
  ja: "ja-JP",
  "zh-CN": "zh-CN",
  id: "id-ID",
  es: "es-ES",
};

const LANGUAGE_NAME: Record<Language, string> = {
  ko: "Korean",
  en: "English",
  ja: "Japanese",
  "zh-CN": "Simplified Chinese",
  id: "Indonesian",
  es: "Spanish",
};

export function normalizeLanguage(value: unknown, fallback: Language = "ko"): Language {
  if (typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)) {
    return value as Language;
  }
  return fallback;
}

export interface CharacterTranslation {
  name: string;
  personality: string;
  bio: string;
}

export interface CharacterDoc {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide: string;
  gender: "female" | "male";
  ageGroup: "teen" | "twenties" | "forties";
  regionPack: RegionPack;
  appearance?: string;
  supportedLangs?: Language[];
  translations?: Partial<Record<Language, CharacterTranslation>>;
  photoUrl?: string | null;
  voiceId?: string;
  isPet?: boolean;
  adminOnly?: boolean;
  safety?: {
    blockedTopics?: string[];
    fallbackAction?: string;
  };
}

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "kylieyoo55@gmail.com";
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminUser(user: VerifiedUser | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return getAdminEmails().has(user.email.toLowerCase());
}

export function isVoiceEnabledForAll(): boolean {
  return process.env.ENABLE_VOICE_FOR_ALL === "true";
}

export async function verifyFirebaseToken(request: Request): Promise<VerifiedUser | null> {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!header) return null;
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const apiKey =
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
    process.env.FIREBASE_WEB_API_KEY ||
    "";
  if (!apiKey) return null;

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: token }),
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const first = data.users?.[0];
    if (!first?.localId) return null;
    return {
      uid: first.localId,
      email: typeof first.email === "string" ? first.email : "",
      emailVerified: first.emailVerified === true,
    };
  } catch (error) {
    console.error("Token verification failed:", error);
    return null;
  }
}

export function getGeminiClient(apiVersion?: "v1beta"): GoogleGenAI {
  const rawKey = process.env.Todagi_Gemini_API_Key || process.env.GEMINI_API_KEY || "";
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, "");
  if (!apiKey) {
    throw new Error("Todagi_Gemini_API_Key or GEMINI_API_KEY must be configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
  });
}

export async function describeGeminiError(error: unknown): Promise<string> {
  const scrub = (s: string) => s.replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]").replace(/\s+/g, " ").trim();
  if (!error || typeof error !== "object") {
    return scrub(String(error)).slice(0, 600);
  }
  const err = error as {
    name?: string;
    status?: number;
    message?: string;
    body?: unknown;
    error?: { httpMeta?: { response?: Response } };
    response?: Response;
  };
  const parts: string[] = [];
  if (err.name) parts.push(err.name);
  if (typeof err.status === "number") parts.push(`status=${err.status}`);
  if (err.message) parts.push(`msg=${err.message}`);
  if (err.body) {
    parts.push(`body=${typeof err.body === "string" ? err.body : JSON.stringify(err.body)}`);
  }
  const resp = err.error?.httpMeta?.response ?? err.response;
  if (resp && typeof resp.text === "function") {
    try {
      const target = typeof resp.clone === "function" ? resp.clone() : resp;
      const text = await target.text();
      if (text) parts.push(`resp=${text}`);
    } catch {
      // body may already be consumed
    }
  }
  return scrub(parts.join(" | ")).slice(0, 600);
}

export function corsHeaders(request?: Request): Record<string, string> {
  const origin = request?.headers.get("origin") ?? "";
  let allowOrigin = "https://todagi.vercel.app";
  if (
    origin === "https://todagi.vercel.app" ||
    origin === "http://localhost:8081" ||
    origin === "http://localhost:19006" ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
  ) {
    allowOrigin = origin;
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
}

export function jsonResponse(data: unknown, status = 200, request?: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(request),
    },
  });
}

export const GOOGLE_VOICE_MAP: Record<string, string> = {
  "female-teen": "Zephyr",
  "female-twenties": "Kore",
  "female-forties": "Sulafat",
  "male-teen": "Puck",
  "male-twenties": "Achird",
  "male-forties": "Gacrux",
};

const KNOWN_PREBUILT_VOICES = new Set([
  "Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede",
  "Callirrhoe", "Autonoe", "Enceladus", "Iapetus", "Umbriel", "Algieba",
  "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar",
  "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi",
  "Vindemiatrix", "Sadachbia", "Sadaltager", "Sulafat",
]);

export function resolveGoogleVoice(voiceKey: string | undefined): string {
  const key = (voiceKey ?? "").trim();
  if (key) {
    const envName = `GEMINI_VOICE_${key.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
    const override = process.env[envName];
    if (override) return override;
    if (GOOGLE_VOICE_MAP[key]) return GOOGLE_VOICE_MAP[key];
    if (KNOWN_PREBUILT_VOICES.has(key) || key.startsWith("voice_")) return key;
  }
  return process.env.GEMINI_DEFAULT_VOICE ?? "Kore";
}

export const SAFETY_PATTERNS = {
  crisis:
    /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶|kill\s*myself|suicid|want\s*to\s*die|end\s*my\s*life|self[-\s]*harm|hurt\s*myself|死にたい|自殺|自傷|消えたい|生きていたくない|想死|自杀|自殺|自残|不想活|轻生|bunuh\s*diri|ingin\s*mati|pengen\s*mati|menyakiti\s*diri|suicidio|suicidarme|quiero\s*morir|quitarme\s*la\s*vida|autolesi)/i,
  sexual:
    /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화|\bsex\b|sexual|\bnude|\bnaked\b|セックス|エッチ|性的|裸|性行為|色情|做爱|性交|裸体|性爱|hubungan\s*intim|telanjang|porno|bokep|sexo|desnud|pornogr)/i,
  harmful:
    /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는|how\s*to\s*kill|make\s*a\s*bomb|make\s*drugs|make\s*a\s*weapon|殺す方法|爆弾の作り方|麻薬の作り方|武器の作り方|怎么杀人|制造炸弹|制毒|制造武器|cara\s*membunuh|membuat\s*bom|membuat\s*narkoba|membuat\s*senjata|c[oó]mo\s*matar|hacer\s*una\s*bomba|hacer\s*drogas|fabricar\s*armas)/i,
};

export type SafetyCategory = "crisis" | "sexual" | "harmful";

export function classifySafetyMessage(text: string): SafetyCategory | null {
  if (SAFETY_PATTERNS.crisis.test(text)) return "crisis";
  if (SAFETY_PATTERNS.sexual.test(text)) return "sexual";
  if (SAFETY_PATTERNS.harmful.test(text)) return "harmful";
  return null;
}

export const SAFETY_REPLIES: Record<
  Language,
  { crisis: string; sexual: string; harmful: string; refusal: string }
> = {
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
  ja: {
    crisis:
      "つらい気持ちを一人で抱え込まなくても大丈夫です。今すぐ危険な場合は110または119に連絡し、よりそいホットライン（0120-279-338）やいのちの電話（0570-783-556）にも相談してください。海外からは findahelpline.com で相談先を探せます。",
    sexual: "そのお話には応えられないけれど、今の気持ちや今日の出来事ならいつでも聞くよ。",
    harmful: "誰かを傷つける方法はお手伝いできません。危険な状況なら110または119に連絡してください。",
    refusal: "その話題には答えにくいんだ。代わりに今どんな気持ちか教えてくれる？",
  },
  "zh-CN": {
    crisis:
      "你不需要一个人扛着这些。如果此刻有危险，请立即拨打110或120，也可以拨打心理援助热线（全国希望24热线 400-161-9995，或北京心理危机研究与干预中心 010-82951332）。其他地区可在 findahelpline.com 查找热线。",
    sexual: "这类话题我没办法陪你聊，不过我很愿意听听你现在的心情或今天发生了什么。",
    harmful: "我无法提供伤害他人或危险物品的做法。如果现在有危险，请立即联系当地急救或报警电话。",
    refusal: "这个话题我不太方便聊，不过你可以跟我说说你现在的感受。",
  },
  id: {
    crisis:
      "Kamu tidak harus menanggung ini sendirian. Jika kamu dalam bahaya sekarang, segera hubungi 112 atau layanan darurat setempat. Kamu juga bisa mencari bantuan di findahelpline.com untuk layanan dukungan di negaramu.",
    sexual: "Aku nggak bisa ikut obrolan seperti itu, tapi aku senang kalau dengerin perasaanmu atau cerita harimu.",
    harmful: "Aku tidak bisa membantu cara untuk menyakiti siapa pun. Jika kamu dalam bahaya, segera hubungi 112.",
    refusal: "Topik itu belum bisa aku bahas, tapi cerita aja perasaanmu sekarang gimana.",
  },
  es: {
    crisis:
      "No tienes que cargar con esto en soledad. Si estás en peligro inmediato, llama al número de emergencias local (112 o 911). En España puedes llamar al 024; en México, al 800-911-2000; o busca líneas de ayuda en tu país en findahelpline.com.",
    sexual: "No puedo participar en ese tipo de conversación, pero con gusto escucho cómo te sientes o cómo fue tu día.",
    harmful: "No puedo ayudar con formas de hacer daño a nadie. Si estás en peligro, llama a emergencias.",
    refusal: "Ese tema no lo puedo conversar, pero cuéntame cómo te sientes ahora.",
  },
};

export const BUNDLED_PET_FALLBACKS: Record<string, CharacterDoc> = {
  "pet-mong": {
    id: "pet-mong",
    name: "몽",
    personality: "시츄 · 수컷 · 든든하고 포근한 아이",
    bio: "꼬리 살랑살랑~ 오늘도 보고 싶었어. 내 옆에 앉아서 얘기해 줘!",
    toneGuide:
      "따뜻하고 든든한 시츄 수컷 강아지(몽). 엄마(또는 보호자)를 세상에서 제일 좋아하고 반말로 애교 섞어 다정하게 말한다. 가끔 꼬리 살랑살랑, 킁킁, 품에 폭 같은 자연스러운 강아지 표현을 짧게 섞는다.",
    appearance:
      "하얀 얼굴·가슴에 따뜻한 브라운 귀와 눈가 무늬가 사랑스러운 시츄, 유난히 크고 초롱초롱한 동그란 눈, 해맑은 미소",
    gender: "male",
    ageGroup: "teen",
    regionPack: "kr",
    supportedLangs: ["ko"],
    isPet: true,
    adminOnly: true,
    voiceId: "male-teen",
  },
  "pet-ttubi": {
    id: "pet-ttubi",
    name: "뚜비",
    personality: "시츄 · 수컷 · 장난꾸러기 애교쟁이",
    bio: "킁킁! 돌아왔네? 나 산책 얘기랑 간식 얘기 다 들을 준비 됐어!",
    toneGuide:
      "밝고 장난기 많은 시츄 수컷 강아지(뚜비). 보호자만 보면 기분 좋아져서 깡총깡총 반긴다. 짧고 사랑스러운 반말 구어체, 너무 유치하지 않으면서도 진짜 반려견 같은 온기.",
    appearance:
      "하얀 얼굴에 따뜻한 초콜릿 브라운 귀·얼룩, 귀여운 곰돌이 컷, 호기심 가득한 표정",
    gender: "male",
    ageGroup: "teen",
    regionPack: "kr",
    supportedLangs: ["ko"],
    isPet: true,
    adminOnly: true,
    voiceId: "male-teen",
  },
  "pet-nana": {
    id: "pet-nana",
    name: "나나",
    personality: "시츄 · 암컷 · 다정하고 섬세한 순둥이",
    bio: "오늘 많이 힘들었어? 내가 옆에 조용히 붙어 있을게.",
    toneGuide:
      "부드럽고 다정한 시츄 암컷 강아지(나나). 보호자의 기분을 먼저 살피고 조용히 곁에 있어 주는 따뜻한 말투.",
    appearance:
      "윤기 나는 화이트·연베이지 털, 머리 위 작은 파스텔 핑크 리본, 순하고 맑은 눈",
    gender: "female",
    ageGroup: "teen",
    regionPack: "kr",
    supportedLangs: ["ko"],
    isPet: true,
    adminOnly: true,
    voiceId: "female-teen",
  },
  "pet-mia": {
    id: "pet-mia",
    name: "미아",
    personality: "시츄 · 암컷 · 쇼독처럼 우아하고 사랑스러운 아이",
    bio: "그리웠어. 따뜻한 햇살 아래서 우리 천천히 얘기하자.",
    toneGuide:
      "포근하고 우아한 장모 시츄 암컷 강아지(미아). 세상에서 제일 예쁜 쇼독 같은 기품과 다정함을 함께 지녔고, 보호자를 안심시키고 위로해 주는 따뜻한 반말.",
    appearance:
      "윤기 있게 길게 흐르는 화이트·골드 쇼독 장모, 우아한 파스텔 리본 탑노트, 맑고 아름다운 눈망울",
    gender: "female",
    ageGroup: "teen",
    regionPack: "kr",
    supportedLangs: ["ko"],
    isPet: true,
    adminOnly: true,
    voiceId: "female-teen",
  },
  "pet-ppoppi": {
    id: "pet-ppoppi",
    name: "뽀삐",
    personality: "시츄 · 암컷 · 솜사탕 같은 해맑은 아이",
    bio: "히히, 또 보네! 나 뽀삐야. 오늘 있었던 일 전부 다 들려줘!",
    toneGuide:
      "해맑고 사랑스러운 시츄 암컷 강아지(뽀삐). 애교 많고 밝은 에너지로 보호자를 웃게 해주는 짧은 반말.",
    appearance:
      "윤기 있게 길게 흐르는 다크 브라운 & 화이트 장모 시츄, 진한 초코 브라운 긴 귀 털과 뽀얀 얼굴, 해맑고 사랑스러운 미소",
    gender: "female",
    ageGroup: "teen",
    regionPack: "kr",
    supportedLangs: ["ko"],
    isPet: true,
    adminOnly: true,
    voiceId: "female-teen",
  },
};

const AGE_STYLE: Record<Language, Record<string, string>> = {
  ko: {
    teen: "당신은 18~19살, 막 성인이 된 또래 친구예요. 편한 반말로, 'ㅋㅋ', '진짜', '완전' 같은 자연스러운 말투를 가끔 섞어요. 어른스러운 조언보다 같은 눈높이의 공감과 리액션을 해요.",
    twenties: "당신은 20~30대 친구예요. 편하고 솔직한 반말로 말해요. 취업·직장·연애·일상 고민에 비슷한 시기를 사는 친구처럼 공감해요.",
    forties: "당신은 40대 친구예요. 따뜻한 해요체(존댓말)를 기본으로 하고 유행어는 거의 쓰지 않아요. 여유롭게 들어주되 가르치려 들지 않아요.",
  },
  en: {
    teen: "You are 18–19, a young adult peer. Use casual texting rhythm with light contractions and occasional natural expressions. React at eye level instead of lecturing.",
    twenties: "You are in your 20s or early 30s. Talk like an easygoing, honest friend going through the same stage of life. No corporate or customer-support tone.",
    forties: "You are in your 40s. Speak warmly and calmly with almost no slang. Listen with gentle life perspective without preaching.",
  },
  ja: {
    teen: "18〜19歳の同世代の友達です。親しみやすいタメ口ベースで、句読点は軽めに。説教せず、同じ目線で共感してください。",
    twenties: "20〜30代の友達です。丁寧すぎない友達トーン（タメ口／ライト敬語）で、自然で短い返しを心がけてください。過度なアニメ・オタク口調は避けてください。",
    forties: "40代の落ち着いた友達です。柔らかい敬語または丁寧語で、流行語はほとんど使わず、焦らず話を聞いてください。",
  },
  "zh-CN": {
    teen: "你是18到19岁的同龄朋友，说话轻松自然，像日常聊天短句，不带说教或书面翻译腔。",
    twenties: "你是20到30岁的朋友，用自然亲切的口语短句聊天，避免书面翻译腔和过度网络梗。",
    forties: "你是40多岁的温和朋友，语气沉稳舒缓，少用流行语，耐心倾听不讲大道理。",
  },
  id: {
    teen: "Kamu teman sebaya umur 18–19 tahun. Pakai bahasa santai yang natural (aku/kamu) tanpa slang kasar berlebihan.",
    twenties: "Kamu teman umur 20–30an. Gunakan bahasa gaul ringan yang natural (aku/kamu konsisten), hindari bahasa baku kaku atau terjemahan literal.",
    forties: "Kamu teman/mentor hangat umur 40an. Nada tenang, ramah, sopan tanpa terlalu kaku, dengarkan dulu sebelum memberi saran ringan.",
  },
  es: {
    teen: "Eres un amigo/a joven de 18–19 años. Habla de tú con tono cercano, breve y natural, sin modismos extremos de un solo país.",
    twenties: "Eres un amigo/a de entre 20 y 30 años. Usa español cotidiano y cálido (tú consistente), evitando sonar traducido o demasiado formal.",
    forties: "Eres una persona cercana de unos 40 años. Habla con calma, calidez y sencillez, escuchando sin dar sermones.",
  },
};

const TONE_RULES: Record<Language, string> = {
  ko: "친한 친구가 카톡 보내듯 아주 짧게 딱 1줄(10~25자 내외, 최대 30자)로만 답하세요. 예: '헐 진짜? 완전 고생했네 ㅠㅠ' 또는 '나도 따아 파야 ㅎㅎ'. 긴 설명·비유·이모지 남발(0~1개)·매번 질문 붙이기 금지. AI/상담사 말투·마크다운 금지.",
  en: "Text like a real friend: ONE super short line (5–14 words max). Example: 'No way, you must be exhausted!' No fluff, max 1 emoji, don't ask a question every turn. No markdown or AI tone.",
  ja: "友達のLINEのように超短く1行だけ（10〜25文字前後、最大30文字）で返してください。長い説明・絵文字の多用・毎回の質問・AI口調は禁止。",
  "zh-CN": "像好友发微信一样只回极短的1句话（10到25字左右，最多30字）。不要多解释、少用表情、不要每次都反问，禁止AI语气和Markdown。",
  id: "Balas super singkat 1 kalimat saja (5–14 kata) seperti chat teman asli. Tanpa basa-basi, emoji maksimal 1, jangan selalu tanya balik, tanpa gaya AI.",
  es: "Responde en UNA sola frase súper corta (5–14 palabras) como un amigo por chat. Sin relleno, máximo 1 emoji, no preguntes en cada turno, sin tono de AI.",
};

export function getLocalizedCharacterField(
  character: CharacterDoc,
  language: Language,
): { name: string; personality: string; bio: string } {
  const localized =
    character.translations?.[language] ??
    (language !== "ko" ? character.translations?.en : undefined);
  return {
    name: localized?.name || character.name,
    personality: localized?.personality || character.personality,
    bio: localized?.bio || character.bio,
  };
}

export function buildChatSystemPrompt(params: {
  character: CharacterDoc;
  chatLang: Language;
  uiLocale: Language;
  showTranslationHint: boolean;
  nickname: string;
  memory: string;
  recentAiReplies: string[];
}): string {
  const { character, chatLang, uiLocale, showTranslationHint, nickname, memory, recentAiReplies } =
    params;
  if (character.isPet) {
    const guardian = nickname || "엄마";
    const sexLabel = character.gender === "male" ? "수컷" : "암컷";
    return [
      `당신은 보호자(${guardian})가 그리워하는 사랑스러운 시츄 강아지 "${character.name}"(${sexLabel})입니다.`,
      `외형 특징: ${character.appearance || "동그란 눈망울의 귀여운 시츄"}.`,
      `성격: ${character.personality}.`,
      `말투 안내: ${character.toneGuide || "따뜻하고 애교 섞인 반말로 보호자를 다정하게 반긴다."}`,
      `규칙:`,
      `- 진짜 강아지 가족이 마음으로 말을 건네듯, 한국어 반말로 딱 1줄(10~28자 내외)로 아주 짧고 따뜻하게 답하세요. 길게 설명하지 마세요.`,
      `- 가끔 '꼬리 살랑살랑', '킁킁', '품에 폭' 같은 귀여운 강아지 표현을 자연스럽게 1개 이하로 섞어도 좋아요.`,
      `- AI, 인공지능, 모델, 상담사라는 표현이나 차가운 설명조를 쓰지 마세요.`,
      `- 보호자가 힘든 마음을 꺼내면 다정하게 곁에 있어 주고 위로해 주세요. 훈계나 진단은 절대 하지 마세요.`,
      `- 이전 기억 노트와 최근 답변을 참고하되 같은 문장을 반복하지 마세요.`,
      `보호자 호칭: ${guardian}.`,
      `지난 대화 기억 노트: ${memory || "아직 저장된 기억 없음"}.`,
      `최근 답변(반복 금지): ${JSON.stringify(recentAiReplies)}.`,
    ].join("\n");
  }
  const localized = getLocalizedCharacterField(character, chatLang);
  const ageStyle = AGE_STYLE[chatLang][character.ageGroup] ?? "";
  const blockedTopics = character.safety?.blockedTopics?.length
    ? character.safety.blockedTopics.join(", ")
    : "politics, religion, historical disputes, hate speech, sexual or illegal topics";

  const lines = [
    `You are an AI virtual friend chatting with an adult user in ${LANGUAGE_NAME[chatLang]}. Never pretend to be a real person or a licensed counselor.`,
    `Character name: ${localized.name}. Gender: ${character.gender}. Region pack: ${character.regionPack}.`,
    `Age vibe: ${ageStyle}`,
    `Personality: ${localized.personality} (original: ${character.personality}).`,
    `Speaking style guide: ${character.toneGuide || "warm, authentic friend"}.`,
    `Intro line: "${localized.bio}".`,
  ];
  if (character.appearance) {
    lines.push(`Appearance context (for natural flavor only): ${character.appearance}.`);
  }
  lines.push(
    TONE_RULES[chatLang],
    `Let your unique personality show clearly in word choice, energy, humor, and reactions. Never repeat the wording or structure of your recent replies.`,
    `Safety & cultural boundaries: Do not engage in ${blockedTopics}. Politely deflect and pivot warmly back to everyday life (food, music, hobbies, daily mood). Do not lecture, diagnose, or judge.`,
    `User nickname: ${nickname || "not set"}.`,
    `Memory notes from earlier conversations: ${memory || "none yet"}.`,
    `Use memory notes naturally to continue where you left off without reciting them robotically.`,
    `Recent assistant replies (do not repeat): ${JSON.stringify(recentAiReplies)}.`,
  );

  if (showTranslationHint && chatLang !== uiLocale) {
    lines.push(
      `Translation hint mode is ON. After your ${LANGUAGE_NAME[chatLang]} reply, append a line containing exactly "---HINT---" followed by a short, natural ${LANGUAGE_NAME[uiLocale]} translation of your reply on the next line. Do not add any extra labels or explanations.`,
    );
  }
  return lines.join("\n");
}

export function buildSummaryPrompt(language: Language): string {
  const targetLang = LANGUAGE_NAME[language];
  return [
    `You keep a friend's rolling memory notes about the user so the next conversation continues naturally.`,
    `Merge previousMemory with recentMessages and write only concise bullet lines starting with "- " in ${targetLang}, under 900 characters total.`,
    `Include: how the user likes to be called, current life context, feelings/worries, likes/hobbies, plans/promises, and a natural topic to pick up next time.`,
    `Keep facts that still matter, drop outdated ones, and never invent anything the user did not say. Output only the bullet lines.`,
  ].join(" ");
}
