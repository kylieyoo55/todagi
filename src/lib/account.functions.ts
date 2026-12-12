import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const rel = await supabaseAdmin.from("relationships").delete().eq("user_id", userId);
    const msg = await supabaseAdmin.from("messages").delete().eq("user_id", userId);
    const past = await supabaseAdmin.from("past_friends").delete().eq("user_id", userId);
    const rep = await supabaseAdmin
      .from("reports")
      .update({ user_id: null, reporter_email: null })
      .eq("user_id", userId);
    if (rel.error || msg.error || rep.error || past.error) {
      console.error("deleteAccount data cleanup failed", rel.error, msg.error, rep.error);
      return { ok: false };
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("deleteAccount failed", error);
      return { ok: false };
    }
    return { ok: true };
  });

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const uploadCharacterPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("Invalid upload");
    const file = d.get("file");
    const characterId = d.get("characterId");
    if (!(file instanceof File) || typeof characterId !== "string") throw new Error("Invalid upload");
    if (!/^[0-9a-f-]{36}$/.test(characterId)) throw new Error("Invalid friend");
    if (file.size > 5 * 1024 * 1024) throw new Error("File too large");
    if (!EXT[file.type]) throw new Error("Unsupported image type");
    return { file, characterId };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${data.characterId}-${Date.now()}.${EXT[data.file.type]}`;
    const up = await supabaseAdmin.storage
      .from("character-photos")
      .upload(path, data.file, { contentType: data.file.type });
    if (up.error) {
      console.error("photo upload failed", up.error);
      return { url: null };
    }
    const url = `/api/public/character-photo/${path}`;
    const { error } = await supabaseAdmin
      .from("characters")
      .update({ photo_url: url, updated_at: new Date().toISOString() })
      .eq("id", data.characterId);
    if (error) {
      console.error("photo save failed", error);
      return { url: null };
    }
    return { url };
  });
