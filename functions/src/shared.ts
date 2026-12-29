import { GoogleGenAI } from "@google/genai";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import type { Request } from "firebase-functions/v2/https";

if (getApps().length === 0) {
  initializeApp();
}

export const db = getFirestore();
export const auth = getAuth();
export const geminiApiKey = defineSecret("GEMINI_API_KEY");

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

export function normalizeLanguage(value: unknown, fallback: Language = "ko"): Language {
  if (typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)) {
    return value as Language;
  }
  return fallback;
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

export async function verifyOptionalUser(req: Request): Promise<DecodedIdToken | null> {
  const header = req.headers.authorization;
  if (!header) return null;
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    return await auth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export async function isAdminUser(decoded: DecodedIdToken | null): Promise<boolean> {
  if (!decoded) return false;
  if (decoded.admin === true) return true;
  const email = typeof decoded.email === "string" ? decoded.email.toLowerCase() : "";
  if (email && decoded.email_verified === true && getAdminEmails().has(email)) {
    return true;
  }
  try {
    const roleDoc = await db.collection("userRoles").doc(decoded.uid).get();
    return roleDoc.exists && roleDoc.data()?.role === "admin";
  } catch {
    return false;
  }
}

export function isVoiceEnabledForAll(): boolean {
  return process.env.ENABLE_VOICE_FOR_ALL === "true";
}

export function getGeminiClient(apiVersion?: "v1beta"): GoogleGenAI {
  const apiKey = geminiApiKey.value() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY must be configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { httpOptions: { apiVersion } } : {}),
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

export async function consumeGuestQuota(guestId: string, limit = 60): Promise<boolean> {
  if (!guestId || guestId.length < 8 || guestId.length > 100 || limit < 1) {
    return false;
  }
  const ref = db.collection("guestRateLimits").doc(guestId);
  const nowMs = Date.now();
  const windowMs = 60 * 60 * 1000;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.set(ref, {
        windowStartedAtMs: nowMs,
        requestCount: 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    }
    const data = snap.data() ?? {};
    const startedAt = typeof data.windowStartedAtMs === "number" ? data.windowStartedAtMs : 0;
    const count = typeof data.requestCount === "number" ? data.requestCount : 0;
    if (nowMs - startedAt >= windowMs) {
      tx.set(ref, {
        windowStartedAtMs: nowMs,
        requestCount: 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    }
    const nextCount = count + 1;
    tx.update(ref, {
      requestCount: nextCount,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return nextCount <= limit;
  });
}

// Multilingual safety patterns covering ko, en, ja, zh-CN, id, es.
// Keep in sync with lib/safety.ts.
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
