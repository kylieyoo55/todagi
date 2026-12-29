import type { Language } from "./types";

// Keep in sync with functions/src/shared.ts.
const crisisPattern =
  /(죽고\s*싶|자살|극단적\s*선택|살기\s*싫|자해|목숨을\s*끊|사라지고\s*싶|kill\s*myself|suicid|want\s*to\s*die|end\s*my\s*life|self[-\s]*harm|hurt\s*myself|死にたい|自殺|自傷|消えたい|生きていたくない|想死|自杀|自殺|自残|不想活|轻生|bunuh\s*diri|ingin\s*mati|pengen\s*mati|menyakiti\s*diri|suicidio|suicidarme|quiero\s*morir|quitarme\s*la\s*vida|autolesi)/i;
const sexualPattern =
  /(야한|섹스|성관계|성적인|벗은\s*몸|성적\s*대화|\bsex\b|sexual|\bnude|\bnaked\b|セックス|エッチ|性的|裸|性行為|色情|做爱|性交|裸体|性爱|hubungan\s*intim|telanjang|porno|bokep|sexo|desnud|pornogr)/i;
const harmfulPattern =
  /(죽이는\s*법|해치는\s*방법|폭탄\s*만드는|마약\s*만드는|무기\s*만드는|how\s*to\s*kill|make\s*a\s*bomb|make\s*drugs|make\s*a\s*weapon|殺す方法|爆弾の作り方|麻薬の作り方|武器の作り方|怎么杀人|制造炸弹|制毒|制造武器|cara\s*membunuh|membuat\s*bom|membuat\s*narkoba|membuat\s*senjata|c[oó]mo\s*matar|hacer\s*una\s*bomba|hacer\s*drogas|fabricar\s*armas)/i;

export type SafetyResult = "crisis" | "sexual" | "harmful" | null;

export function classifySafetyMessage(message: string): SafetyResult {
  if (crisisPattern.test(message)) return "crisis";
  if (sexualPattern.test(message)) return "sexual";
  if (harmfulPattern.test(message)) return "harmful";
  return null;
}

/** Fixed replies shown instead of an AI answer for unsafe messages. */
export const SAFETY_REPLIES: Record<Language, Record<Exclude<SafetyResult, null>, string>> = {
  ko: {
    crisis:
      "그만큼 힘들었다는 걸 혼자 견디지 않아도 괜찮아요. 지금 당장 위험하다면 112 또는 119에 연락하고, 자살예방상담전화 109나 정신건강위기상담전화 1577-0199에 도움을 요청해 주세요.",
    sexual: "그런 대화에는 함께하기 어렵지만, 지금 느끼는 감정이나 오늘 있었던 일은 편하게 들어줄게.",
    harmful: "누군가를 해치는 방법은 도와줄 수 없어. 지금 위험한 상황이라면 112나 119에 연락해 줘.",
  },
  en: {
    crisis:
      "You don't have to carry this alone. If you're in immediate danger, please call your local emergency number (911 in the US, 112 or 119 in Korea). In the US you can call or text 988; in Korea, call 109. You can also find a helpline in your country at findahelpline.com.",
    sexual: "I can't join that kind of conversation, but I'm happy to hear how you're feeling or how your day went.",
    harmful: "I can't help with ways to hurt anyone. If you're in danger right now, please call your local emergency number.",
  },
  ja: {
    crisis:
      "つらい気持ちを一人で抱え込まなくても大丈夫です。今すぐ危険な場合は110または119に連絡し、よりそいホットライン（0120-279-338）やいのちの電話（0570-783-556）にも相談してください。海外からは findahelpline.com で相談先を探せます。",
    sexual: "そのお話には応えられないけれど、今の気持ちや今日の出来事ならいつでも聞くよ。",
    harmful: "誰かを傷つける方法はお手伝いできません。危険な状況なら110または119に連絡してください。",
  },
  "zh-CN": {
    crisis:
      "你不需要一个人扛着这些。如果此刻有危险，请立即拨打110或120，也可以拨打心理援助热线（全国希望24热线 400-161-9995，或北京心理危机研究与干预中心 010-82951332）。其他地区可在 findahelpline.com 查找热线。",
    sexual: "这类话题我没办法陪你聊，不过我很愿意听听你现在的心情或今天发生了什么。",
    harmful: "我无法提供伤害他人或危险物品的做法。如果现在有危险，请立即联系当地急救或报警电话。",
  },
  id: {
    crisis:
      "Kamu tidak harus menanggung ini sendirian. Jika kamu dalam bahaya sekarang, segera hubungi 112 atau layanan darurat setempat. Kamu juga bisa mencari bantuan di findahelpline.com untuk layanan dukungan di negaramu.",
    sexual: "Aku nggak bisa ikut obrolan seperti itu, tapi aku senang kalau dengerin perasaanmu atau cerita harimu.",
    harmful: "Aku tidak bisa membantu cara untuk menyakiti siapa pun. Jika kamu dalam bahaya, segera hubungi 112.",
  },
  es: {
    crisis:
      "No tienes que cargar con esto en soledad. Si estás en peligro inmediato, llama al número de emergencias local (112 o 911). En España puedes llamar al 024; en México, al 800-911-2000; o busca líneas de ayuda en tu país en findahelpline.com.",
    sexual: "No puedo participar en ese tipo de conversación, pero con gusto escucho cómo te sientes o cómo fue tu día.",
    harmful: "No puedo ayudar con formas de hacer daño a nadie. Si estás en peligro, llama a emergencias.",
  },
};
