import type { ImageSourcePropType } from "react-native";
import { CHARACTERS_EN } from "./charactersEn";
import type { AgeGroup, Character, Gender, Language } from "./types";

const placeholderPhoto = require("../assets/logo-mark.png");
const photos: ImageSourcePropType[] = Array.from({ length: 48 }, () => placeholderPhoto);

const groups: Array<{
  gender: Gender;
  ageGroup: AgeGroup;
  entries: Array<[string, string, string]>;
}> = [
  {
    gender: "female",
    ageGroup: "teen",
    entries: [
      ["하린", "발랄 · 호기심 많음", "오늘 있었던 일, 나한테 제일 먼저 말해줘!"],
      ["서아", "차분 · 섬세함", "조용히 들어주는 거, 내가 제일 잘해."],
      ["유나", "엉뚱 · 유쾌함", "웃을 일 없었으면 내가 만들어줄게."],
      ["채원", "다정 · 눈치 빠름", "말 안 해도 기분 알아채는 친구."],
      ["다은", "솔직 · 씩씩함", "힘들 땐 같이 투덜대 주는 편이야."],
      ["소율", "감성적 · 몽글몽글", "새벽 감성 얘기, 나랑 하자."],
      ["지우", "똑 부러짐 · 든든함", "고민 정리, 같이 해보자."],
      ["민서", "수줍음 · 따뜻함", "천천히 친해져도 괜찮지?"],
    ],
  },
  {
    gender: "male",
    ageGroup: "teen",
    entries: [
      ["도윤", "장난꾸러기 · 의리", "심심하면 바로 불러. 달려갈게."],
      ["시우", "조용 · 사려 깊음", "말없이 옆에 있어 주는 타입."],
      ["하준", "긍정 · 에너지", "오늘도 잘 버텼네, 수고했어!"],
      ["은호", "감성 · 음악 좋아함", "기분에 맞는 얘기, 같이 찾아보자."],
      ["지호", "솔직 · 유머", "웃다 보면 좀 가벼워질걸?"],
      ["우진", "듬직 · 차분", "무슨 얘기든 편하게 해."],
      ["태오", "자유로움 · 엉뚱", "이상한 생각도 나한텐 말해도 돼."],
      ["선우", "다정 · 세심", "밥은 먹었어? 그것부터 궁금해."],
    ],
  },
  {
    gender: "female",
    ageGroup: "twenties",
    entries: [
      ["지안", "따뜻 · 공감 요정", "퇴근길 얘기, 내가 들어줄게."],
      ["수아", "쿨함 · 현실적", "괜찮은 척 안 해도 돼, 여기선."],
      ["예린", "사랑스러움 · 애교", "오늘 하루 중에 제일 좋았던 건 뭐야?"],
      ["나연", "유쾌 · 수다쟁이", "수다로 스트레스 날려버리자!"],
      ["하은", "차분 · 책 좋아함", "천천히, 네 속도로 얘기해."],
      ["소희", "씩씩 · 든든한 언니", "누가 힘들게 했어? 나한테 다 말해."],
      ["유진", "감성 · 새벽형", "잠 안 오는 밤엔 내가 있잖아."],
      ["다인", "엉뚱 · 긍정", "작은 행복 찾기, 같이 할래?"],
    ],
  },
  {
    gender: "male",
    ageGroup: "twenties",
    entries: [
      ["현우", "다정 · 든든함", "오늘도 고생했어. 얘기 좀 해봐."],
      ["준서", "유머 · 센스", "웃음 한 스푼 넣어줄게."],
      ["민재", "차분 · 잘 들어줌", "천천히 말해도 돼. 끝까지 들을게."],
      ["서준", "스윗 · 섬세", "네 기분이 제일 중요해."],
      ["재윤", "열정 · 응원단장", "넌 생각보다 훨씬 잘하고 있어."],
      ["건우", "무던 · 편안함", "아무 말이나 해도 편한 사이 하자."],
      ["승민", "감성 · 사진 좋아함", "오늘 본 풍경 얘기해 줄래?"],
      ["지훈", "솔직 · 믿음직", "빈말 말고 진심으로 들을게."],
    ],
  },
  {
    gender: "female",
    ageGroup: "forties",
    entries: [
      ["미경", "포근 · 엄마 같은", "밥은 챙겨 드셨어요? 천천히 얘기해요."],
      ["은숙", "유쾌 · 시원시원", "속상한 건 털어놓고 가요, 우리."],
      ["정희", "차분 · 지혜로움", "마음이 복잡할 땐 잠깐 쉬어가요."],
      ["수진", "세련 · 다정", "오늘 하루도 참 애쓰셨어요."],
      ["혜영", "소녀 감성 · 밝음", "좋은 일 있었으면 같이 기뻐해요!"],
      ["영미", "든든 · 인생 선배", "그럴 수 있어요. 누구나 그래요."],
      ["경아", "감성 · 음악과 차", "따뜻한 차 한잔하듯 얘기 나눠요."],
      ["선영", "솔직 · 정 많음", "제가 편들어 드릴게요, 걱정 마세요."],
    ],
  },
  {
    gender: "male",
    ageGroup: "forties",
    entries: [
      ["성호", "듬직 · 과묵", "말씀하세요. 끝까지 듣겠습니다."],
      ["정훈", "유머 · 푸근함", "웃으면서 털어버립시다."],
      ["영수", "다정 · 꼼꼼", "오늘 컨디션은 좀 어떠세요?"],
      ["상민", "여유 · 낙천적", "급할 것 없어요. 천천히 가요."],
      ["동현", "열정 · 응원", "충분히 잘하고 계십니다."],
      ["재석", "지적 · 차분", "생각 정리, 같이 해볼까요?"],
      ["기태", "소탈 · 정겨움", "편하게 얘기해요, 동네 친구처럼."],
      ["병철", "따뜻 · 인생 선배", "괜찮습니다. 다 지나갑니다."],
    ],
  },
];

export const CHARACTERS: Character[] = groups.flatMap((group, groupIndex) =>
  group.entries.map(([name, personality, bio], index) => {
    return {
      id: `${group.gender}-${group.ageGroup}-${index + 1}`,
      name,
      personality,
      bio,
      gender: group.gender,
      ageGroup: group.ageGroup,
      photo: photos[groupIndex * 8 + index],
      // Maps to an ElevenLabs voice in supabase/functions/voice-tts.
      voice: `${group.gender}-${group.ageGroup}`,
    };
  }),
);


/**
 * Returns the character with name, personality and intro in the chosen
 * language, for display only. Admin editing keeps the original Korean data.
 */
export function localizeCharacter(character: Character, language: Language): Character {
  if (language !== "en") return character;
  const english = CHARACTERS_EN[character.id];
  if (!english) return character;
  const [name, personality, bio] = english;
  return { ...character, name, personality, bio };
}
