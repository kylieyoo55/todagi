import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { Compass, MessageCircle, Settings2, ShieldCheck } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useApp } from "@/lib/app-state";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Page frame. Phones get one app-style column; tablets and desktops get the soft
 * gradient page, the top navigation (`nav`) and a wider column (`wide` for the home page).
 */
export function Screen({
  children,
  className,
  nav = false,
  wide = false,
  fill = false,
}: {
  children: ReactNode;
  className?: string;
  nav?: boolean;
  wide?: boolean;
  /** Pin the page to the visible screen (chat): only its inner list scrolls. */
  fill?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col md:bg-page",
        fill ? "fixed inset-x-0 top-[var(--app-top,0px)] h-[var(--app-h,100dvh)] overflow-hidden" : "min-h-dvh",
      )}
    >
      {nav ? <TopNav /> : null}
      <div
        className={cn(
          "mx-auto flex w-full max-w-md flex-1 flex-col bg-card",
          wide ? "md:max-w-6xl md:bg-transparent md:px-6" : "shadow-soft md:max-w-2xl",
          nav && !wide && "md:my-6 md:rounded-[2rem]",
          fill && "min-h-0",
          className,
        )}
      >
        {children}
      </div>
      {nav ? <Footer className="hidden md:block" /> : null}
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  const t = useT();
  return (
    <Link to="/" className={cn("flex items-center gap-2.5", className)}>
      <img src="/icon-192.png" alt="" width={36} height={36} className="size-9 rounded-xl" />
      <span className="text-xl font-extrabold tracking-tight">{t("appName")}</span>
    </Link>
  );
}

const navLinkClass =
  "rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground";

/** Tablet and desktop navigation; phones use the bottom TabBar instead. */
function TopNav() {
  const t = useT();
  const { isAdmin, user } = useApp();
  return (
    <header className="sticky top-0 z-40 hidden px-4 pt-4 md:block">
      <div className="mx-auto grid max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-full border border-border bg-card/85 px-4 py-2.5 shadow-soft backdrop-blur">
        <Logo />
        <nav className="flex min-w-0 items-center justify-center gap-1">
          <Link to="/" className={navLinkClass} activeOptions={{ exact: true }}>{t("tabHome")}</Link>
          <Link to="/friends" className={navLinkClass}>{t("tabFriends")}</Link>
          <Link to="/guidelines" className={cn(navLinkClass, "hidden lg:block")}>{t("guideTitle")}</Link>
          <Link to="/settings" className={navLinkClass}>{t("tabSettings")}</Link>
          {isAdmin ? <Link to="/admin" className={navLinkClass}>{t("tabAdmin")}</Link> : null}
        </nav>
        <div className="flex items-center gap-2">
          <LangToggle />
          {!user ? (
            <Link to="/auth" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              {t("login")}
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function Footer({ className }: { className?: string }) {
  const t = useT();
  return (
    <footer className={cn("px-5 pb-8 pt-10 md:px-6", className)}>
      <div className="mx-auto grid max-w-6xl gap-5 rounded-[2rem] bg-secondary/70 p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:bg-card/70 md:p-8">
        <div className="min-w-0">
          <Logo />
          <p className="mt-3 text-sm text-muted-foreground">{t("tagline")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("footerRights")}</p>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
          <Link to="/guidelines" className="underline-offset-4 hover:underline">{t("guideTitle")}</Link>
          <Link to="/friends" className="underline-offset-4 hover:underline">{t("tabFriends")}</Link>
          <Link to="/settings" className="underline-offset-4 hover:underline">{t("tabSettings")}</Link>
        </nav>
      </div>
    </footer>
  );
}

export function Splash() {
  return (
    <Screen className="items-center justify-center">
      <div className="size-10 animate-pulse rounded-full bg-bubble-out" aria-label="Loading" role="status" />
    </Screen>
  );
}

type PillProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "soft" | "danger";
};
export function Pill({ variant = "primary", className, type = "button", ...props }: PillProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "outline" && "border border-primary/80 bg-card text-foreground hover:bg-secondary",
        variant === "soft" && "bg-secondary text-foreground hover:bg-accent",
        variant === "danger" && "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        className,
      )}
      {...props}
    />
  );
}

export function Chip({ active, className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={active ?? false}
      className={cn(
        "h-10 shrink-0 rounded-full px-4 text-sm font-medium transition focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
        active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  dismissable = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  dismissable?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-primary/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onInteractOutside={(e) => !dismissable && e.preventDefault()}
          onEscapeKeyDown={(e) => !dismissable && e.preventDefault()}
          {...(description ? {} : { "aria-describedby": undefined })}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-[2rem] bg-card px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 shadow-soft data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-10 md:bottom-auto md:top-1/2 md:max-w-lg md:-translate-y-1/2 md:rounded-[2rem] md:pt-6"
        >
          <div className="mx-auto mb-5 h-1.5 w-12 shrink-0 rounded-full bg-border md:hidden" />
          <Dialog.Title className="text-center text-xl font-bold leading-snug text-balance">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mt-2 text-center text-sm leading-relaxed text-muted-foreground">
              {description}
            </Dialog.Description>
          ) : null}
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Avatar({ src, name, className }: { src: string; name: string; className?: string }) {
  return src ? (
    <img src={src} alt={name} loading="lazy" className={cn("size-12 shrink-0 rounded-full bg-secondary object-cover", className)} />
  ) : (
    <div className={cn("flex size-12 shrink-0 items-center justify-center rounded-full bg-accent font-semibold", className)}>
      {name.slice(0, 1)}
    </div>
  );
}

const tabClass =
  "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition data-[status=active]:text-foreground";

export function TabBar() {
  const t = useT();
  const { isAdmin, rels } = useApp();
  return (
    <nav className="sticky bottom-0 z-30 flex border-t border-border md:hidden bg-card/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <Link to="/" className={tabClass} activeOptions={{ exact: true }}>
        <Compass className="size-6" strokeWidth={1.7} />
        {t("tabHome")}
      </Link>
      <Link to="/friends" className={tabClass}>
        <span className="relative">
          <MessageCircle className="size-6" strokeWidth={1.7} />
          {rels.length > 0 ? (
            <span className="absolute -right-2 -top-1 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-brand-foreground">
              {rels.length}
            </span>
          ) : null}
        </span>
        {t("tabFriends")}
      </Link>
      <Link to="/settings" className={tabClass}>
        <Settings2 className="size-6" strokeWidth={1.7} />
        {t("tabSettings")}
      </Link>
      {isAdmin ? (
        <Link to="/admin" className={tabClass}>
          <ShieldCheck className="size-6" strokeWidth={1.7} />
          {t("tabAdmin")}
        </Link>
      ) : null}
    </nav>
  );
}

export function LangToggle() {
  const { prefs, setPrefs } = useApp();
  return (
    <div className="flex rounded-full bg-secondary p-1 text-xs font-semibold" role="group" aria-label="Language">
      {(["ko", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={prefs.lang === l}
          onClick={() => setPrefs({ lang: l })}
          className={cn("rounded-full px-3 py-1.5 transition", prefs.lang === l ? "bg-card text-foreground shadow-xs" : "text-muted-foreground")}
        >
          {l === "ko" ? "한국어" : "EN"}
        </button>
      ))}
    </div>
  );
}
