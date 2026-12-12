import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, ChevronLeft, Flag, Loader2, Mic, MoreVertical, Phone, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { Avatar, BottomSheet, Pill, Screen, Splash } from "@/components/todagi-ui";
import { Switch } from "@/components/ui/switch";
import { useViewportHeight } from "@/hooks/use-viewport-height";
import { useDictation, useVoicePlayer, type DictationProblem } from "@/hooks/use-voice";
import { supabase } from "@/integrations/supabase/client";
import { useApp, type Msg } from "@/lib/app-state";
import { nameOf, personalityOf, photoOf } from "@/lib/characters";
import { sendChat, updateMemory } from "@/lib/chat.functions";
import { useLang, useT, type TKey } from "@/lib/i18n";
import { charactersQuery } from "@/lib/queries";
import {
  CRISIS_HOTLINES,
  MEMORY_UPDATE_EVERY,
  detectCrisis,
  detectSensitive,
  formatClock,
  guestLoginPromptDue,
  trialChoiceDue,
  trialRemaining,
} from "@/lib/rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/chat/$relId")({
  head: () => ({
    meta: [{ title: "대화 — 토다기 Todagi" }, { name: "robots", content: "noindex" }],
  }),
  component: Chat,
});

const REASONS: TKey[] = ["reason1", "reason2", "reason3", "reason4"];
const NO_MSGS: Msg[] = [];
const MIC_PROBLEM: Record<DictationProblem, TKey> = {
  unsupported: "micUnsupported",
  denied: "micDenied",
  silent: "micSilent",
  failed: "micFailed",
};

function Chat() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const { relId } = Route.useParams();
  const app = useApp();
  const { data: characters = [] } = useQuery(charactersQuery);
  const rel = app.rels.find((r) => r.id === relId);
  const character = characters.find((c) => c.id === rel?.characterId);
  const messages = app.msgs[relId] ?? NO_MSGS;

  const send = useServerFn(sendChat);
  const summarize = useServerFn(updateMemory);
  const voice = useVoicePlayer(character?.id);

  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [menuOpen, setMenuOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [reportMsg, setReportMsg] = useState<Msg | null>(null);
  const [loginDismissed, setLoginDismissed] = useState(false);
  const listRef = useRef<HTMLElement>(null);
  const dictation = useDictation(
    lang,
    (said) => setText((prev) => (prev.trim() ? `${prev.trim()} ${said}` : said).slice(0, 1000)),
    (problem) => toast.error(t(MIC_PROBLEM[problem])),
  );
  useViewportHeight();

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (app.ready && !rel) void navigate({ to: "/friends", replace: true });
  }, [app.ready, rel, navigate]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, pending, app.ready, rel?.id]);

  // When the visible area changes (phone keyboard, rotation), keep the newest message in view.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [app.ready, rel?.id]);

  if (!app.ready || !rel) return <Splash />;

  const name = character ? nameOf(character, lang) : "";
  const remaining = trialRemaining(rel.startedAt, now);
  const choiceDue = trialChoiceDue(rel.status, rel.startedAt, now, app.isAdmin);
  const loginDue = !choiceDue && !loginDismissed && guestLoginPromptDue(Boolean(app.user), rel.startedAt, now);

  async function submit() {
    const content = text.trim();
    if (!content || pending || !rel || !character) return;
    setText("");
    const crisis = detectCrisis(content);
    app.addMessage(rel.id, { role: "user", content, crisis });
    const history = [...messages, { role: "user" as const, content }]
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    setPending(true);
    try {
      const res = await send({
        data: { characterId: character.id, messages: history, nickname: app.prefs.nickname, memory: rel.memory },
      });
      if (!res.reply) {
        toast.error(t("replyError"));
        return;
      }
      const reply = app.addMessage(rel.id, { role: "assistant", content: res.reply, crisis: false });
      if (app.prefs.autoVoice) void voice.play(reply.id, reply.content);
      const totalUser = messages.filter((m) => m.role === "user").length + 1;
      if (totalUser % MEMORY_UPDATE_EVERY === 0) {
        void summarize({
          data: { memory: rel.memory, messages: [...history, { role: "assistant", content: res.reply }].slice(-16) },
        }).then((r) => {
          if (r.memory) app.setMemory(rel.id, r.memory);
        });
      }
    } catch (e) {
      console.error(e);
      toast.error(t("replyError"));
    } finally {
      setPending(false);
    }
  }

  async function submitReport(reason: string) {
    if (!reportMsg || !rel) return;
    const { error } = await supabase.from("reports").insert({
      user_id: app.user?.id ?? null,
      reporter_email: app.user?.email ?? null,
      character_id: rel.characterId,
      message_content: reportMsg.content.slice(0, 4000),
      reason,
    });
    setReportMsg(null);
    if (error) {
      console.error(error);
      toast.error(t("errorGeneric"));
    } else toast.success(t("reportDone"));
  }

  function leave() {
    if (!rel) return;
    voice.stop();
    app.endFriend(rel.id);
    void navigate({ to: "/", replace: true });
  }

  return (
    <Screen fill>
      <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-3 py-3">
        <Link to="/friends" aria-label={t("back")} className="flex size-10 items-center justify-center rounded-full hover:bg-secondary">
          <ChevronLeft className="size-6" />
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={character ? photoOf(character) : ""} name={name || "…"} className="size-10" />
          <div className="min-w-0">
            <p className="truncate text-base font-bold leading-tight">{name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {character ? personalityOf(character, lang) : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {rel.status === "trial" && !app.isAdmin ? (
            <span className="rounded-full bg-warm px-2.5 py-1 text-xs font-semibold tabular-nums" aria-label={t("statusTrial")}>
              {t("trialLeft")} {formatClock(remaining)}
            </span>
          ) : null}
          <button type="button" aria-label={t("menu")} onClick={() => setMenuOpen(true)} className="flex size-10 items-center justify-center rounded-full hover:bg-secondary">
            <MoreVertical className="size-5" />
          </button>
        </div>
      </header>

      <main ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <p className="mx-auto mb-4 w-fit rounded-full bg-secondary px-3 py-1 text-[11px] text-muted-foreground">
          {t("aiNotice")}
        </p>
        <ul className="space-y-3">
          {messages.map((m) => (
            <li key={m.id}>
              {m.role === "user" ? (
                <div className="flex justify-end">
                  <p className="max-w-[78%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-bubble-out px-4 py-2.5 text-[15px] leading-relaxed">
                    {m.content}
                  </p>
                </div>
              ) : (
                <div className="flex items-end gap-2">
                  <Avatar src={character ? photoOf(character) : ""} name={name || "…"} className="size-8" />
                  <div className="max-w-[78%]">
                    <div className="rounded-3xl rounded-bl-lg bg-bubble-in px-4 py-2.5 text-[15px] leading-relaxed [&_p+p]:mt-2">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                    <div className="mt-1 flex items-center gap-1 pl-1 text-[11px] text-muted-foreground">
                      <button
                        type="button"
                        aria-label={voice.playingId === m.id ? t("stop") : t("listen")}
                        onClick={async () => {
                          if (voice.playingId === m.id) {
                            voice.stop();
                            return;
                          }
                          if (!(await voice.play(m.id, m.content))) toast.error(t("voiceError"));
                        }}
                        className="flex h-7 items-center gap-1 rounded-full px-2 hover:bg-secondary"
                      >
                        {voice.loadingId === m.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : voice.playingId === m.id ? (
                          <Square className="size-3.5" />
                        ) : (
                          <Volume2 className="size-3.5" />
                        )}
                        {voice.playingId === m.id ? t("stop") : t("listen")}
                      </button>
                      <button
                        type="button"
                        aria-label={t("report")}
                        onClick={() => setReportMsg(m)}
                        className="flex h-7 items-center gap-1 rounded-full px-2 hover:bg-secondary"
                      >
                        <Flag className="size-3.5" />
                        {t("report")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {m.role === "user" && !m.crisis && detectSensitive(m.content) ? (
                <p className="mt-2 ml-auto w-fit max-w-[88%] rounded-2xl border border-border bg-warm/50 px-3.5 py-2 text-xs leading-relaxed" role="note">
                  {t(detectSensitive(m.content) === "sexual" ? "noticeSexual" : "noticeHarm")}{" "}
                  <Link to="/guidelines" className="font-semibold underline underline-offset-2">{t("seeGuidelines")}</Link>
                </p>
              ) : null}
              {m.crisis ? (
                <section className="mt-3 rounded-3xl border border-border bg-warm/60 p-4" aria-label={t("crisisTitle")}>
                  <h2 className="text-[15px] font-bold">{t("crisisTitle")}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("crisisBody")}</p>
                  <div className="mt-3 space-y-2">
                    {CRISIS_HOTLINES.map((h) => (
                      <a
                        key={h.number}
                        href={`tel:${h.number}`}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-full bg-card px-4 py-2.5"
                      >
                        <span className="min-w-0 truncate text-sm">
                          <span className="font-bold">{h.number}</span>{" "}
                          <span className="text-muted-foreground">{h[lang]}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          <Phone className="size-4" />
                          {t("call")}
                        </span>
                      </a>
                    ))}
                  </div>
                </section>
              ) : null}
            </li>
          ))}
          {pending ? (
            <li className="flex items-end gap-2" role="status" aria-label={t("typing")}>
              <Avatar src={character ? photoOf(character) : ""} name={name || "…"} className="size-8" />
              <span className="flex gap-1 rounded-3xl rounded-bl-lg bg-bubble-in px-4 py-3.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
            </li>
          ) : null}
        </ul>
      </main>

      <form
        className="shrink-0 border-t border-border bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={dictation.listening ? t("micStop") : t("mic")}
            aria-pressed={dictation.listening}
            disabled={dictation.working}
            onClick={() => void dictation.toggle()}
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-full border border-border transition",
              dictation.listening && "animate-pulse border-transparent bg-bubble-out",
            )}
          >
            {dictation.working ? <Loader2 className="size-5 animate-spin" /> : dictation.listening ? <Square className="size-4" /> : <Mic className="size-5" />}
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder={t(dictation.listening ? "micListening" : dictation.working ? "micWorking" : "typeMessage")}
            aria-label={t("typeMessage")}
            className="h-11 min-w-0 flex-1 rounded-full bg-secondary px-4 text-[15px] outline-hidden placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
          />
          <button
            type="submit"
            aria-label={t("send")}
            disabled={!text.trim() || pending || choiceDue}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition disabled:opacity-40"
          >
            <ArrowUp className="size-5" />
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-muted-foreground">{t("poweredBy")}</p>
      </form>

      <BottomSheet open={menuOpen} onOpenChange={setMenuOpen} title={name}>
        <div className="space-y-3">
          <label className="flex items-center justify-between rounded-3xl bg-secondary px-4 py-3.5 text-[15px] font-medium">
            {t("autoVoice")}
            <Switch checked={app.prefs.autoVoice} onCheckedChange={(v) => app.setPrefs({ autoVoice: v })} />
          </label>
          <Pill
            variant="outline"
            onClick={() => {
              setMenuOpen(false);
              setEndOpen(true);
            }}
          >
            {t("endChat")}
          </Pill>
          <Pill variant="soft" onClick={() => setMenuOpen(false)}>{t("close")}</Pill>
        </div>
      </BottomSheet>

      <BottomSheet open={endOpen} onOpenChange={setEndOpen} title={t("endChat")} description={t("endChatBody")}>
        <div className="space-y-2">
          <Pill variant="danger" onClick={leave}>{t("endChatConfirm")}</Pill>
          <Pill variant="outline" onClick={() => setEndOpen(false)}>{t("cancel")}</Pill>
        </div>
      </BottomSheet>

      <BottomSheet open={reportMsg !== null} onOpenChange={(o) => !o && setReportMsg(null)} title={t("reportTitle")}>
        <div className="space-y-2">
          {REASONS.map((r) => (
            <Pill key={r} variant="soft" onClick={() => void submitReport(t(r))}>{t(r)}</Pill>
          ))}
          <Pill variant="outline" onClick={() => setReportMsg(null)}>{t("cancel")}</Pill>
        </div>
      </BottomSheet>

      <BottomSheet open={choiceDue} onOpenChange={() => {}} dismissable={false} title={t("trialEndTitle")} description={t("trialEndBody")}>
        <div className="space-y-2">
          <Pill onClick={() => app.confirmFriend(rel.id)}>{t("trialContinue")}</Pill>
          <Pill variant="outline" onClick={leave}>{t("trialLeave")}</Pill>
        </div>
      </BottomSheet>

      <BottomSheet open={loginDue} onOpenChange={(o) => !o && setLoginDismissed(true)} title={t("loginPromptTitle")} description={t("loginPromptBody")}>
        <div className="space-y-2">
          <Pill onClick={() => void navigate({ to: "/auth" })}>{t("login")}</Pill>
          <Pill variant="outline" onClick={() => setLoginDismissed(true)}>{t("later")}</Pill>
        </div>
      </BottomSheet>
    </Screen>
  );
}
