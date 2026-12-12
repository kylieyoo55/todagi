import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Avatar, BottomSheet, Chip, Pill, Screen, Splash, TabBar } from "@/components/todagi-ui";
import { supabase } from "@/integrations/supabase/client";
import { uploadCharacterPhoto } from "@/lib/account.functions";
import { useApp } from "@/lib/app-state";
import { AGE_GROUPS, GENDERS, photoOf, type AgeGroup, type Character, type Gender } from "@/lib/characters";
import { useT, type TKey } from "@/lib/i18n";
import { charactersQuery } from "@/lib/queries";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "관리자 — 토다기 Todagi" }, { name: "robots", content: "noindex" }] }),
  component: Admin,
});

const AGE_LABEL: Record<AgeGroup, TKey> = { teen: "ageTeen", twenties: "ageTwenties", forties: "ageForties" };
const VOICES: { value: string; label: TKey }[] = [
  { value: "bright", label: "voiceBright" },
  { value: "soft", label: "voiceSoft" },
  { value: "calm", label: "voiceCalm" },
  { value: "deep", label: "voiceDeep" },
];

function Admin() {
  const t = useT();
  const { ready, isAdmin } = useApp();
  const [tab, setTab] = useState<"characters" | "reports">("characters");
  const [gender, setGender] = useState<Gender>("female");
  const [age, setAge] = useState<AgeGroup>("twenties");
  const [editing, setEditing] = useState<Character | null>(null);

  const { data: characters = [] } = useQuery(charactersQuery);
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    enabled: isAdmin,
    queryFn: async () => {
      const [rooms, reports] = await Promise.all([
        supabase.from("relationships").select("id", { count: "exact", head: true }),
        supabase.from("reports").select("id", { count: "exact", head: true }),
      ]);
      return { rooms: rooms.count ?? 0, reports: reports.count ?? 0 };
    },
  });
  const reports = useQuery({
    queryKey: ["admin", "reports"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("reports").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });

  if (!ready) return <Splash />;
  if (!isAdmin) {
    return (
      <Screen className="items-center justify-center gap-5 p-8 text-center">
        <p className="text-sm text-muted-foreground">{t("adminOnly")}</p>
        <Link to="/" className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">{t("tabHome")}</Link>
      </Screen>
    );
  }

  const list = characters.filter((c) => c.gender === gender && c.age_group === age);

  return (
    <Screen nav>
      <header className="px-5 pb-1 pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight">{t("adminTitle")}</h1>
      </header>
      <main className="flex-1 px-5 pb-8">
        <dl className="mt-4 grid grid-cols-3 gap-2.5">
          {[
            { label: t("statCharacters"), value: characters.length },
            { label: t("statRooms"), value: stats.data?.rooms ?? "–" },
            { label: t("statReports"), value: stats.data?.reports ?? "–" },
          ].map((s) => (
            <div key={s.label} className="rounded-3xl bg-secondary/70 p-4">
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex gap-2">
          <Chip active={tab === "characters"} onClick={() => setTab("characters")}>{t("adminCharacters")}</Chip>
          <Chip active={tab === "reports"} onClick={() => setTab("reports")}>{t("adminReports")}</Chip>
        </div>

        {tab === "characters" ? (
          <>
            <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
              {GENDERS.map((g) => (
                <Chip key={g} active={gender === g} onClick={() => setGender(g)}>{t(g === "female" ? "femaleShort" : "maleShort")}</Chip>
              ))}
              {AGE_GROUPS.map((a) => (
                <Chip key={a} active={age === a} onClick={() => setAge(a)}>{t(AGE_LABEL[a])}</Chip>
              ))}
            </div>
            <ul className="mt-3 divide-y divide-border">
              {list.map((c) => (
                <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3">
                  <button type="button" onClick={() => setEditing(c)} aria-label={`${c.name} ${t("fPhotoUpload")}`} className="rounded-full focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring">
                    <Avatar src={photoOf(c)} name={c.name} className="size-14" />
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold">{c.name} <span className="font-normal text-muted-foreground">{c.name_en}</span></p>
                    <p className="truncate text-xs text-muted-foreground">{c.personality}</p>
                  </div>
                  <button type="button" onClick={() => setEditing(c)} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">
                    {t("editFriend")}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="mt-4 space-y-3">
            {reports.data?.length === 0 ? <li className="py-10 text-center text-sm text-muted-foreground">{t("noReports")}</li> : null}
            {reports.data?.map((r) => (
              <li key={r.id} className="rounded-3xl bg-secondary/70 p-4 text-sm">
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span className="truncate">
                    {characters.find((c) => c.id === r.character_id)?.name ?? "–"} · {r.reason}
                  </span>
                  <time className="shrink-0" dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString()}</time>
                </div>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed">{r.message_content}</p>
                <p className="mt-2 truncate text-xs text-muted-foreground">
                  {t("reporter")}: {r.reporter_email ?? t("guestReporter")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
      <TabBar />
      {editing ? <EditSheet key={editing.id} character={editing} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function EditSheet({ character, onClose }: { character: Character; onClose: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const upload = useServerFn(uploadCharacterPhoto);
  const [form, setForm] = useState({
    name: character.name,
    name_en: character.name_en,
    personality: character.personality,
    personality_en: character.personality_en,
    bio: character.bio,
    bio_en: character.bio_en,
    speech_guide: character.speech_guide,
    voice: character.voice,
    photo_url: character.photo_url,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const inputClass = "mt-1 w-full rounded-2xl bg-secondary px-4 py-2.5 text-[15px] outline-hidden focus-visible:ring-3 focus-visible:ring-ring";
  const fields: { key: keyof typeof form; label: TKey; multi?: boolean }[] = [
    { key: "name", label: "fName" },
    { key: "name_en", label: "fNameEn" },
    { key: "personality", label: "fPersonality" },
    { key: "personality_en", label: "fPersonalityEn" },
    { key: "bio", label: "fBio", multi: true },
    { key: "bio_en", label: "fBioEn", multi: true },
    { key: "speech_guide", label: "fSpeech", multi: true },
    { key: "photo_url", label: "fPhotoUrl" },
  ];

  return (
    <BottomSheet open onOpenChange={(o) => !o && onClose()} title={character.name}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const { error } = await supabase
            .from("characters")
            .update({ ...form, photo_url: form.photo_url.trim(), updated_at: new Date().toISOString() })
            .eq("id", character.id);
          setBusy(false);
          if (error) {
            console.error(error);
            toast.error(t("errorGeneric"));
            return;
          }
          await queryClient.invalidateQueries({ queryKey: ["characters"] });
          toast.success(t("saved"));
          onClose();
        }}
      >
        <img src={form.photo_url || photoOf({ ...character, photo_url: "" })} alt="" className="mx-auto aspect-[3/4] w-36 rounded-3xl object-cover" />
        <div className="text-center">
          <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground focus-within:ring-3 focus-within:ring-ring">
            {busy ? "…" : t("fPhotoUpload")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setBusy(true);
                try {
                  const fd = new FormData();
                  fd.set("file", file);
                  fd.set("characterId", character.id);
                  const res = await upload({ data: fd });
                  const url = res.url;
                  if (!url) throw new Error("upload failed");
                  setForm((f) => ({ ...f, photo_url: url }));
                  await queryClient.invalidateQueries({ queryKey: ["characters"] });
                  toast.success(t("photoChanged"));
                } catch (err) {
                  console.error(err);
                  toast.error(t("errorGeneric"));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">{t("fPhotoHint")}</p>
        </div>
        {fields.map((f) => (
          <label key={f.key} className="block text-xs font-semibold text-muted-foreground">
            {t(f.label)}
            {f.multi ? (
              <textarea rows={2} value={form[f.key]} onChange={set(f.key)} className={inputClass} />
            ) : (
              <input value={form[f.key]} onChange={set(f.key)} className={inputClass} />
            )}
          </label>
        ))}
        <label className="block text-xs font-semibold text-muted-foreground">
          {t("fVoice")}
          <select value={form.voice} onChange={set("voice")} className={inputClass}>
            {VOICES.map((v) => (
              <option key={v.value} value={v.value}>{t(v.label)}</option>
            ))}
          </select>
        </label>
        <div className="space-y-2 pt-2">
          <Pill type="submit" disabled={busy}>{t("save")}</Pill>
          <Pill variant="outline" onClick={onClose}>{t("cancel")}</Pill>
        </div>
      </form>
    </BottomSheet>
  );
}
