import type { PhotoSource } from "./types";

const fallbackPhoto: PhotoSource = require("../assets/logo-mark.png");

/**
 * Bundled 3:4 portrait photos for all 72 human characters (48 Korean + 8 English + 16 global)
 * plus 5 admin-only Shih Tzu pet companions.
 * Static require() calls let Expo Metro bundle every image cleanly offline.
 */
export const CHARACTER_PHOTOS: Record<string, PhotoSource> = {
  // Korean · Female · Teen (18–19)
  "female-teen-1": require("../assets/characters/female-teen-1.jpg"),
  "female-teen-2": require("../assets/characters/female-teen-2.jpg"),
  "female-teen-3": require("../assets/characters/female-teen-3.jpg"),
  "female-teen-4": require("../assets/characters/female-teen-4.jpg"),
  "female-teen-5": require("../assets/characters/female-teen-5.jpg"),
  "female-teen-6": require("../assets/characters/female-teen-6.jpg"),
  "female-teen-7": require("../assets/characters/female-teen-7.jpg"),
  "female-teen-8": require("../assets/characters/female-teen-8.jpg"),
  // Korean · Male · Teen (18–19)
  "male-teen-1": require("../assets/characters/male-teen-1.jpg"),
  "male-teen-2": require("../assets/characters/male-teen-2.jpg"),
  "male-teen-3": require("../assets/characters/male-teen-3.jpg"),
  "male-teen-4": require("../assets/characters/male-teen-4.jpg"),
  "male-teen-5": require("../assets/characters/male-teen-5.jpg"),
  "male-teen-6": require("../assets/characters/male-teen-6.jpg"),
  "male-teen-7": require("../assets/characters/male-teen-7.jpg"),
  "male-teen-8": require("../assets/characters/male-teen-8.jpg"),
  // Korean · Female · Twenties (20–30s)
  "female-twenties-1": require("../assets/characters/female-twenties-1.jpg"),
  "female-twenties-2": require("../assets/characters/female-twenties-2.jpg"),
  "female-twenties-3": require("../assets/characters/female-twenties-3.jpg"),
  "female-twenties-4": require("../assets/characters/female-twenties-4.jpg"),
  "female-twenties-5": require("../assets/characters/female-twenties-5.jpg"),
  "female-twenties-6": require("../assets/characters/female-twenties-6.jpg"),
  "female-twenties-7": require("../assets/characters/female-twenties-7.jpg"),
  "female-twenties-8": require("../assets/characters/female-twenties-8.jpg"),
  // Korean · Male · Twenties (20–30s)
  "male-twenties-1": require("../assets/characters/male-twenties-1.jpg"),
  "male-twenties-2": require("../assets/characters/male-twenties-2.jpg"),
  "male-twenties-3": require("../assets/characters/male-twenties-3.jpg"),
  "male-twenties-4": require("../assets/characters/male-twenties-4.jpg"),
  "male-twenties-5": require("../assets/characters/male-twenties-5.jpg"),
  "male-twenties-6": require("../assets/characters/male-twenties-6.jpg"),
  "male-twenties-7": require("../assets/characters/male-twenties-7.jpg"),
  "male-twenties-8": require("../assets/characters/male-twenties-8.jpg"),
  // Korean · Female · Forties (40+)
  "female-forties-1": require("../assets/characters/female-forties-1.jpg"),
  "female-forties-2": require("../assets/characters/female-forties-2.jpg"),
  "female-forties-3": require("../assets/characters/female-forties-3.jpg"),
  "female-forties-4": require("../assets/characters/female-forties-4.jpg"),
  "female-forties-5": require("../assets/characters/female-forties-5.jpg"),
  "female-forties-6": require("../assets/characters/female-forties-6.jpg"),
  "female-forties-7": require("../assets/characters/female-forties-7.jpg"),
  "female-forties-8": require("../assets/characters/female-forties-8.jpg"),
  // Korean · Male · Forties (40+)
  "male-forties-1": require("../assets/characters/male-forties-1.jpg"),
  "male-forties-2": require("../assets/characters/male-forties-2.jpg"),
  "male-forties-3": require("../assets/characters/male-forties-3.jpg"),
  "male-forties-4": require("../assets/characters/male-forties-4.jpg"),
  "male-forties-5": require("../assets/characters/male-forties-5.jpg"),
  "male-forties-6": require("../assets/characters/male-forties-6.jpg"),
  "male-forties-7": require("../assets/characters/male-forties-7.jpg"),
  "male-forties-8": require("../assets/characters/male-forties-8.jpg"),
  // Global · English (8)
  "global-en-chloe": require("../assets/characters/global-en-chloe.jpg"),
  "global-en-maya": require("../assets/characters/global-en-maya.jpg"),
  "global-en-hannah": require("../assets/characters/global-en-hannah.jpg"),
  "global-en-elena": require("../assets/characters/global-en-elena.jpg"),
  "global-en-liam": require("../assets/characters/global-en-liam.jpg"),
  "global-en-noah": require("../assets/characters/global-en-noah.jpg"),
  "global-en-lucas": require("../assets/characters/global-en-lucas.jpg"),
  "global-en-daniel": require("../assets/characters/global-en-daniel.jpg"),
  // Global · Japan (4)
  "global-ja-minato": require("../assets/characters/global-ja-minato.jpg"),
  "global-ja-haruka": require("../assets/characters/global-ja-haruka.jpg"),
  "global-ja-yui": require("../assets/characters/global-ja-yui.jpg"),
  "global-ja-kenji": require("../assets/characters/global-ja-kenji.jpg"),
  // Global · Chinese (4)
  "global-zh-linwei": require("../assets/characters/global-zh-linwei.jpg"),
  "global-zh-xiaoyu": require("../assets/characters/global-zh-xiaoyu.jpg"),
  "global-zh-chen": require("../assets/characters/global-zh-chen.jpg"),
  "global-zh-bo": require("../assets/characters/global-zh-bo.jpg"),
  // Global · Indonesia (4)
  "global-id-raka": require("../assets/characters/global-id-raka.jpg"),
  "global-id-nadia": require("../assets/characters/global-id-nadia.jpg"),
  "global-id-dimas": require("../assets/characters/global-id-dimas.jpg"),
  "global-id-sari": require("../assets/characters/global-id-sari.jpg"),
  // Global · Spanish (4)
  "global-es-mateo": require("../assets/characters/global-es-mateo.jpg"),
  "global-es-sofia": require("../assets/characters/global-es-sofia.jpg"),
  "global-es-camila": require("../assets/characters/global-es-camila.jpg"),
  "global-es-diego": require("../assets/characters/global-es-diego.jpg"),
  // Admin-only Korean Shih Tzu pets (5)
  "pet-mong": require("../assets/characters/pet-mong.jpg"),
  "pet-ttubi": require("../assets/characters/pet-ttubi.jpg"),
  "pet-nana": require("../assets/characters/pet-nana.jpg"),
  "pet-mia": require("../assets/characters/pet-mia.jpg"),
  "pet-ppoppi": require("../assets/characters/pet-ppoppi.jpg"),
};

export function getCharacterPhoto(characterId: string): PhotoSource {
  return CHARACTER_PHOTOS[characterId] ?? fallbackPhoto;
}
