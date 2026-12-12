import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateReply, summarizeMemory } from "./chat.server";

const turn = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(2000),
});

export const sendChat = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        characterId: z.string().uuid(),
        messages: z.array(turn).min(1).max(30),
        nickname: z.string().max(30),
        memory: z.string().max(4000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      return { reply: await generateReply(data), error: null };
    } catch (e) {
      console.error("sendChat failed", e);
      return { reply: null, error: "unavailable" as const };
    }
  });

export const updateMemory = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ memory: z.string().max(4000), messages: z.array(turn).min(1).max(30) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      return { memory: (await summarizeMemory(data)).slice(0, 3500) };
    } catch (e) {
      console.error("updateMemory failed", e);
      return { memory: null };
    }
  });
