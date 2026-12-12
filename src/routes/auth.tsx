import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LangToggle, Pill, Screen } from "@/components/todagi-ui";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useApp } from "@/lib/app-state";
import { useT } from "@/lib/i18n";
import { appleSignInAvailable } from "@/lib/rules";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "로그인 — 토다기 Todagi" },
      { name: "description", content: "Google, Apple 또는 이메일로 로그인하고 대화와 친구의 기억을 저장하세요." },
    ],
  }),
  component: Auth,
});

const providerClass =
  "flex h-13 w-full items-center justify-center rounded-full text-[15px] font-medium transition active:scale-[0.98] disabled:opacity-50 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring";

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function Auth() {
  const t = useT();
  const navigate = useNavigate();
  const { user, ready } = useApp();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [apple, setApple] = useState(false);

  useEffect(() => setApple(appleSignInAvailable(navigator.userAgent, navigator.maxTouchPoints)), []);

  useEffect(() => {
    if (ready && user) void navigate({ to: "/", replace: true });
  }, [ready, user, navigate]);

  async function social(provider: "google" | "apple") {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) {
        console.error(result.error);
        toast.error(t("errorGeneric"));
      }
    } catch (e) {
      console.error(e);
      toast.error(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) toast.error(error.message);
      else if (!data.session) setNotice(t("checkEmail"));
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
    }
    setBusy(false);
  }

  async function forgot() {
    if (!email) {
      toast.error(t("enterEmailFirst"));
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(error.message);
    else setNotice(t("resetSent"));
  }

  const inputClass =
    "h-13 w-full rounded-full bg-secondary px-5 text-[15px] outline-hidden placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring";

  return (
    <Screen className="px-6 pb-8 pt-4">
      <div className="flex items-center justify-between">
        <Link to="/" aria-label={t("back")} className="-ml-2 flex size-10 items-center justify-center rounded-full hover:bg-secondary">
          <ChevronLeft className="size-6" />
        </Link>
        <LangToggle />
      </div>
      <h1 className="mt-8 text-[26px] font-bold leading-tight">{t("authTitle")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("authSub")}</p>

      <div className="mt-8 space-y-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void social("google")}
          className={providerClass + " gap-2.5 border border-[#747775] bg-[#FFFFFF] text-[#1F1F1F]"}
        >
          <GoogleLogo />
          {t("continueGoogle")}
        </button>
        {apple ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void social("apple")}
            className={providerClass + " bg-[#000000] text-[#FFFFFF]"}
          >
            {t("continueApple")}
          </button>
        ) : null}
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("email")} aria-label={t("email")} className={inputClass} />
        <input
          type="password"
          required
          minLength={8}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t("password")}
          aria-label={t("password")}
          className={inputClass}
        />
        {notice ? <p role="status" className="rounded-3xl bg-accent px-4 py-3 text-sm leading-relaxed">{notice}</p> : null}
        <Pill type="submit" disabled={busy}>{t(mode === "signup" ? "signUp" : "signIn")}</Pill>
      </form>

      <div className="mt-4 flex flex-col items-center gap-3 text-sm text-muted-foreground">
        <button type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setNotice(""); }} className="font-medium text-foreground underline-offset-4 hover:underline">
          {t(mode === "signup" ? "toSignIn" : "toSignUp")}
        </button>
        {mode === "signin" ? (
          <button type="button" onClick={() => void forgot()} className="underline-offset-4 hover:underline">{t("forgot")}</button>
        ) : null}
        <Link to="/" className="underline-offset-4 hover:underline">{t("continueGuest")}</Link>
      </div>
    </Screen>
  );
}
