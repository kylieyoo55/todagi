import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/lib/app-state";
import { useT, type TKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LangToggle, Pill } from "./todagi-ui";

const ITEMS: TKey[] = ["consent1", "consent2", "consent3", "consent4"];

export function ConsentScreen() {
  const t = useT();
  const { acceptConsent, signOut } = useApp();
  const [checked, setChecked] = useState<boolean[]>([false, false, false, false]);
  const [busy, setBusy] = useState(false);
  const all = checked.every(Boolean);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-card px-6 pb-8 pt-6">
        <div className="flex justify-end">
          <LangToggle />
        </div>
        <h1 className="mt-8 text-2xl font-bold leading-snug text-balance">{t("consentTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("consentSub")}</p>
        <ul className="mt-8 space-y-3">
          {ITEMS.map((key, i) => (
            <li key={key}>
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-3xl border p-4 transition",
                  checked[i] ? "border-primary bg-accent/50" : "border-border",
                )}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={checked[i] ?? false}
                  onChange={(e) => setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                />
                <span
                  className={cn(
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border peer-focus-visible:ring-3 peer-focus-visible:ring-ring",
                    checked[i] ? "border-primary bg-primary text-primary-foreground" : "border-input",
                  )}
                >
                  {checked[i] ? <Check className="size-4" /> : null}
                </span>
                <span className="text-sm leading-relaxed">
                  <span className="mr-1.5 font-semibold text-brand">[{t("required")}]</span>
                  {t(key)}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-2 pt-8">
          <Pill
            disabled={!all || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await acceptConsent();
              setBusy(false);
              if (!ok) toast.error(t("errorGeneric"));
            }}
          >
            {t("agreeAll")}
          </Pill>
          <button type="button" onClick={() => void signOut()} className="w-full py-3 text-sm text-muted-foreground underline-offset-4 hover:underline">
            {t("logout")}
          </button>
        </div>
      </div>
    </div>
  );
}
