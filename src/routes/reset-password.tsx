import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pill, Screen } from "@/components/todagi-ui";
import { supabase } from "@/integrations/supabase/client";
import { useApp } from "@/lib/app-state";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "비밀번호 재설정 — 토다기 Todagi" }, { name: "robots", content: "noindex" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const t = useT();
  const navigate = useNavigate();
  const { ready, user } = useApp();
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setRecovery(true);
  }, []);

  const allowed = recovery || Boolean(user);

  return (
    <Screen className="px-6 pb-8 pt-16">
      <h1 className="text-[26px] font-bold leading-tight">{t("resetTitle")}</h1>
      {ready && !allowed ? (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t("resetInvalid")}</p>
      ) : (
        <form
          className="mt-8 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const { error } = await supabase.auth.updateUser({ password });
            setBusy(false);
            if (error) {
              toast.error(error.message);
              return;
            }
            toast.success(t("resetDone"));
            void navigate({ to: "/" });
          }}
        >
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("newPassword")}
            aria-label={t("newPassword")}
            className="h-13 w-full rounded-full bg-secondary px-5 text-[15px] outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
          />
          <Pill type="submit" disabled={busy}>{t("save")}</Pill>
        </form>
      )}
    </Screen>
  );
}
