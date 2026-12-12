import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, BottomSheet, Chip, LangToggle, Pill, Screen, Splash, TabBar } from "@/components/todagi-ui";
import { Switch } from "@/components/ui/switch";
import { deleteAccount } from "@/lib/account.functions";
import { useApp } from "@/lib/app-state";
import { AGE_GROUPS, GENDERS, nameOf, photoOf } from "@/lib/characters";
import { useLang, useT } from "@/lib/i18n";
import { charactersQuery } from "@/lib/queries";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "설정 — 토다기 Todagi" },
      { name: "description", content: "닉네임, 언어, 목소리 자동 재생, 친구가 기억하는 내 이야기를 관리해요." },
    ],
  }),
  component: Settings,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2.5 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <div className="rounded-3xl bg-secondary/70 p-4">{children}</div>
    </section>
  );
}

function Settings() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const app = useApp();
  const { data: characters = [] } = useQuery(charactersQuery);
  const removeAccount = useServerFn(deleteAccount);
  const [nickname, setNickname] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setNickname(app.prefs.nickname), [app.prefs.nickname]);
  if (!app.ready) return <Splash />;

  return (
    <Screen nav>
      <header className="px-5 pb-1 pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight">{t("settingsTitle")}</h1>
      </header>
      <main className="flex-1 px-5 pb-8">
        <Section title={t("account")}>
          {app.user ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="min-w-0 truncate text-[15px] font-medium">{app.user.email}</p>
              <button type="button" onClick={() => void app.signOut()} className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold">
                {t("logout")}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-medium">{t("guest")}</p>
                <p className="text-xs text-muted-foreground">{t("guestHint")}</p>
              </div>
              <Link to="/auth" className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
                {t("login")}
              </Link>
            </div>
          )}
        </Section>

        <Section title={t("nickname")}>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              app.setPrefs({ nickname: nickname.trim().slice(0, 30) });
              toast.success(t("saved"));
            }}
          >
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={30}
              aria-label={t("nickname")}
              className="h-11 min-w-0 flex-1 rounded-full bg-card px-4 text-[15px] outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
            />
            <button type="submit" className="h-11 shrink-0 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
              {t("save")}
            </button>
          </form>
          <p className="mt-2 px-1 text-xs text-muted-foreground">{t("nicknameHint")}</p>
        </Section>

        <Section title={t("friendFilter")}>
          <p className="mb-2 px-1 text-sm font-semibold">{t("friendGender")}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("friendGender")}>
            {GENDERS.map((g) => (
              <Chip
                key={g}
                active={app.prefs.gender === g}
                className={app.prefs.gender === g ? "" : "bg-card"}
                onClick={() => {
                  app.setPrefs({ gender: g });
                  toast.success(t("saved"));
                }}
              >
                {t(g === "female" ? "femaleShort" : "maleShort")}
              </Chip>
            ))}
          </div>
          <p className="mb-2 mt-5 px-1 text-sm font-semibold">{t("friendAge")}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("friendAge")}>
            {AGE_GROUPS.map((a) => (
              <Chip
                key={a}
                active={app.prefs.ageGroup === a}
                className={app.prefs.ageGroup === a ? "" : "bg-card"}
                onClick={() => {
                  app.setPrefs({ ageGroup: a });
                  toast.success(t("saved"));
                }}
              >
                {t(a === "teen" ? "ageTeen" : a === "twenties" ? "ageTwenties" : "ageForties")}
              </Chip>
            ))}
          </div>
          <p className="mt-2.5 px-1 text-xs text-muted-foreground">{t("friendFilterHint")}</p>
        </Section>

        <Section title={t("language")}>
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-medium">{t("language")}</span>
            <LangToggle />
          </div>
        </Section>

        <Section title={t("sound")}>
          <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{t("autoVoice")}</span>
              <span className="block text-xs text-muted-foreground">{t("autoVoiceHint")}</span>
            </span>
            <Switch checked={app.prefs.autoVoice} onCheckedChange={(v) => app.setPrefs({ autoVoice: v })} />
          </label>
        </Section>

        <Section title={t("memoryTitle")}>
          {app.rels.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("memoryNone")}</p>
          ) : (
            <ul className="space-y-4">
              {app.rels.map((r) => {
                const c = characters.find((x) => x.id === r.characterId);
                const name = c ? nameOf(c, lang) : "…";
                return (
                  <li key={r.id} className="rounded-3xl bg-card p-4">
                    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                      <Avatar src={c ? photoOf(c) : ""} name={name} className="size-9" />
                      <span className="truncate text-[15px] font-bold">{name}</span>
                      {r.memory ? (
                        <button
                          type="button"
                          onClick={() => {
                            app.setMemory(r.id, "");
                            toast.success(t("memoryResetDone"));
                          }}
                          className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold"
                        >
                          {t("memoryReset")}
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {r.memory || t("memoryEmpty")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title={t("legal")}>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("legalBody")}</p>
          <Link to="/guidelines" className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">
            {t("guideTitle")}
          </Link>
        </Section>

        {app.user ? (
          <button type="button" onClick={() => setDeleteOpen(true)} className="mt-8 w-full py-3 text-sm font-medium text-destructive underline-offset-4 hover:underline">
            {t("deleteAccount")}
          </button>
        ) : null}
      </main>
      <TabBar />

      <BottomSheet open={deleteOpen} onOpenChange={setDeleteOpen} title={t("deleteAccount")} description={t("deleteAccountBody")}>
        <div className="space-y-2">
          <Pill
            variant="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await removeAccount();
                if (!res.ok) throw new Error("delete failed");
                await app.signOut();
                setDeleteOpen(false);
                toast.success(t("deleteAccountDone"));
                void navigate({ to: "/" });
              } catch (e) {
                console.error(e);
                toast.error(t("errorGeneric"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t("deleteAccountConfirm")}
          </Pill>
          <Pill variant="outline" onClick={() => setDeleteOpen(false)}>{t("cancel")}</Pill>
        </div>
      </BottomSheet>
    </Screen>
  );
}
