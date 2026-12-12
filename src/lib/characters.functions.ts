import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "./supabase-public.server";

export const listCharacters = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await createPublicClient()
    .from("characters")
    .select("*")
    .order("gender")
    .order("age_group")
    .order("display_order");
  if (error) {
    console.error("listCharacters failed", error);
    throw new Error("Could not load friends");
  }
  return data;
});
