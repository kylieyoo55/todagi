import { createFileRoute } from "@tanstack/react-router";
import { generateSpeech } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { voiceForCharacter } from "@/lib/chat.server";

const body = z.object({ characterId: z.string().uuid(), text: z.string().min(1).max(600) });

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Invalid request", { status: 400 });
        try {
          const voice_id = await voiceForCharacter(parsed.data.characterId);
          const audio = await generateSpeech({
            model: "elevenlabs/eleven_v3",
            text: parsed.data.text,
            voice_id,
            language_code: "ko",
            output_format: "mp3_44100_64",
          });
          return audio.toResponse({ headers: { "Cache-Control": "no-store" } });
        } catch (e) {
          console.error("tts failed", e);
          return new Response("Voice unavailable", { status: 502 });
        }
      },
    },
  },
});
