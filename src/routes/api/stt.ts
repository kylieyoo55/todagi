import { createFileRoute } from "@tanstack/react-router";
import { transcribeAudio } from "@lovable.dev/ai-gateway";

const MAX_BYTES = 6 * 1024 * 1024;

/** Turns a short voice recording from the chat's mic button into text. */
export const Route = createFileRoute("/api/stt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData().catch(() => null);
        const file = form?.get("audio");
        if (!(file instanceof Blob) || file.size < 200 || file.size > MAX_BYTES) {
          return new Response("Invalid request", { status: 400 });
        }
        const language = form?.get("lang") === "en" ? "en" : "ko";
        try {
          const result = await transcribeAudio({ model: "openai/gpt-transcribe", file, language });
          const text = typeof result === "string" ? result : result.text;
          return Response.json({ text: text.trim().slice(0, 1000) }, { headers: { "Cache-Control": "no-store" } });
        } catch (e) {
          console.error("stt failed", e);
          return new Response("Transcription unavailable", { status: 502 });
        }
      },
    },
  },
});
