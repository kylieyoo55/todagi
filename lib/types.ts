/** A bundled image (require) or an uploaded photo's URL. */
export type PhotoSource = number | { uri: string };

export type Gender = "female" | "male";
export type AgeGroup = "teen" | "twenties" | "forties";
export type Language = "ko" | "en";
export type RelationshipStatus = "trial" | "confirmed";

export interface Character {
  id: string;
  name: string;
  personality: string;
  bio: string;
  toneGuide?: string;
  photoUrl?: string | null;
  gender: Gender;
  ageGroup: AgeGroup;
  photo: PhotoSource;
  voice: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  reported?: boolean;
}

export interface Relationship {
  id: string;
  characterId: string;
  status: RelationshipStatus;
  startedAt: number;
  trialSecondsUsed?: number;
  trialActiveSince?: number | null;
  messages: Message[];
  memory: string;
  /** How many messages the saved memory already covers. */
  memoryMessageCount?: number;
}

export interface Preferences {
  gateDone: boolean;
  myGender: Gender | null;
  myAge: AgeGroup | null;
  gender: Gender;
  ageGroup: AgeGroup;
  language: Language;
  nickname: string;
  autoVoice: boolean;
  consents: boolean[];
}

export interface AppData {
  ownerUserId: string | null;
  preferences: Preferences;
  relationships: Relationship[];
  pastCharacterIds: string[];
}

export const DEFAULT_PREFERENCES: Preferences = {
  gateDone: false,
  myGender: null,
  myAge: null,
  gender: "female",
  ageGroup: "twenties",
  language: "ko",
  nickname: "",
  autoVoice: false,
  consents: [false, false, false, false],
};
