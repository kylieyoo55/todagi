import type { Database } from "@/integrations/supabase/types";

export type Character = Database["public"]["Tables"]["characters"]["Row"];
export type Gender = "female" | "male";
export type AgeGroup = "teen" | "twenties" | "forties";
export type Lang = "ko" | "en";

export const GENDERS: Gender[] = ["female", "male"];
export const AGE_GROUPS: AgeGroup[] = ["teen", "twenties", "forties"];

const bundled = import.meta.glob<{ url: string }>("../assets/characters/*.asset.json", {
  eager: true,
  import: "default",
});

/** Admin-set photo wins; otherwise the built-in photo for that slot. */
export function photoOf(c: Pick<Character, "photo_url" | "gender" | "age_group" | "display_order">) {
  if (c.photo_url) return c.photo_url;
  const key = `../assets/characters/${c.gender}-${c.age_group}-${c.display_order}.asset.json`;
  return bundled[key]?.url ?? "";
}

export function nameOf(c: Character, lang: Lang) {
  return lang === "en" ? c.name_en : c.name;
}
export function personalityOf(c: Character, lang: Lang) {
  return lang === "en" ? c.personality_en : c.personality;
}
export function bioOf(c: Character, lang: Lang) {
  return lang === "en" ? c.bio_en : c.bio;
}
