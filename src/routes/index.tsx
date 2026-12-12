import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowRight, Compass, Lock, MessageCircleHeart, Mic, SlidersHorizontal, Timer, UserRound, UsersRound, Volume2 } from "lucide-react";
import { useState } from "react";
import { BottomSheet, Chip, Footer, LangToggle, Logo, Pill, Screen, Splash, TabBar } from "@/components/todagi-ui";
import { useApp } from "@/lib/app-state";
import {
  AGE_GROUPS,
  GENDERS,
  bioOf,
  nameOf,
  personalityOf,
  photoOf,
  type AgeGroup,
  type Character,
  type Gender,
} from "@/lib/characters";
import { useLang, useT, type TKey } from "@/lib/i18n";
import { charactersQuery } from "@/lib/queries";
import { isFriendLocked, needsRechatConfirm } from "@/lib/rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "토다기 Todagi — 다정한 AI 친구 찾기" },
      { name: "description", content: "48명의 다정한 AI 친구 중 마음이 맞는 친구를 골라 5분 무료로 대화해 보세요." },
      { property: "og:title", content: "토다기 Todagi — 다정한 AI 친구 찾기" },
      { property: "og:description", content: "48명의 다정한 AI 친구 중 마음이 맞는 친구를 골라 5분 무료로 대화해 보세요." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(charactersQuery),
  component: Index,
  errorComponent: ({ reset }: ErrorComponentProps) => (
    <Screen className="items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm text-muted-foreground">친구 목록을 불러오지 못했어요. · Couldn't load friends.</p>
      <Pill onClick={reset} className="w-auto">다시 시도 · Retry</Pill>
    </Screen>
  ),
  notFoundComponent: () => <Screen className="items-center justify-center">Not found</Screen>,
});

const AGE_LABEL: Record<AgeGroup, TKey> = { teen: "ageTeen", twenties: "ageTwenties", forties: "ageForties" };
const MY_AGE_LABEL: Record<AgeGroup, TKey> = { teen: "myTeen", twenties: "myTwenties", forties: "myForties" };

function Index() {
  const { ready, prefs } = useApp();
  if (!ready) return <Splash />;
  return prefs.gateDone ? <Home /> : <Gate />;
}

function OptionCard({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-14 w-full rounded-3xl border px-5 text-left text-[15px] font-medium transition focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
        active ? "border-primary bg-accent/60 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Gate() {
  const t = useT();
  const { prefs, setPrefs } = useApp();
  const [step, setStep] = useState<1 | 2>(1);
  const [myGender, setMyGender] = useState<Gender | null>(prefs.myGender);
  const [myAge, setMyAge] = useState<AgeGroup | null>(prefs.myAge);
  const [gender, setGender] = useState<Gender | null>(null);
  const [age, setAge] = useState<AgeGroup | null>(null);

  return (
    <Screen className="px-6 pb-8 pt-6">
      <div className="flex items-center justify-between">
        <Logo />
        <LangToggle />
      </div>
      <div className="mt-6 flex gap-1.5" aria-hidden>
        <span className="h-1.5 flex-1 rounded-full bg-primary" />
        <span className={cn("h-1.5 flex-1 rounded-full", step === 2 ? "bg-primary" : "bg-border")} />
      </div>
      <h1 className="mt-8 text-[26px] font-bold leading-tight text-balance">{t(step === 1 ? "gateStep1" : "gateStep2")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t(step === 1 ? "gateStep1Sub" : "gateStep2Sub")}</p>

      {step === 1 ? (
        <div className="mt-8 space-y-7">
          <fieldset className="space-y-2.5">
            <legend className="mb-3 text-sm font-semibold">{t("myGender")}</legend>
            <OptionCard active={myGender === "male"} onClick={() => setMyGender("male")}>{t("iAmMale")}</OptionCard>
            <OptionCard active={myGender === "female"} onClick={() => setMyGender("female")}>{t("iAmFemale")}</OptionCard>
          </fieldset>
          <fieldset className="space-y-2.5">
            <legend className="mb-3 text-sm font-semibold">{t("myAge")}</legend>
            {AGE_GROUPS.map((a) => (
              <OptionCard key={a} active={myAge === a} onClick={() => setMyAge(a)}>{t(MY_AGE_LABEL[a])}</OptionCard>
            ))}
          </fieldset>
        </div>
      ) : (
        <div className="mt-8 space-y-7">
          <fieldset className="space-y-2.5">
            <legend className="mb-3 text-sm font-semibold">{t("friendGender")}</legend>
            <OptionCard active={gender === "female"} onClick={() => setGender("female")}>{t("femaleFriends")}</OptionCard>
            <OptionCard active={gender === "male"} onClick={() => setGender("male")}>{t("maleFriends")}</OptionCard>
          </fieldset>
          <fieldset className="space-y-2.5">
            <legend className="mb-3 text-sm font-semibold">{t("friendAge")}</legend>
            {AGE_GROUPS.map((a) => (
              <OptionCard key={a} active={age === a} onClick={() => setAge(a)}>{t(AGE_LABEL[a])}</OptionCard>
            ))}
          </fieldset>
        </div>
      )}

      <div className="mt-auto space-y-2 pt-8">
        {step === 1 ? (
          <Pill disabled={!myGender || !myAge} onClick={() => setStep(2)}>{t("next")}</Pill>
        ) : (
          <>
            <Pill
              disabled={!gender || !age}
              onClick={() => gender && age && setPrefs({ gateDone: true, myGender, myAge, gender, ageGroup: age })}
            >
              {t("enterHome")}
            </Pill>
            <Pill variant="outline" onClick={() => setStep(1)}>{t("back")}</Pill>
          </>
        )}
      </div>
    </Screen>
  );
}

const HERO_SHAPES = ["rounded-[2rem]", "rounded-full", "rounded-[2rem]", "rounded-full", "rounded-[2rem]"];
const STEPS: { icon: typeof Compass; title: TKey; body: TKey }[] = [
  { icon: Compass, title: "how1Title", body: "how1Body" },
  { icon: Timer, title: "how2Title", body: "how2Body" },
  { icon: UsersRound, title: "how3Title", body: "how3Body" },
];

function Home() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const { prefs, setPrefs, user, rels, past, isAdmin, startFriend } = useApp();
  const { data: characters } = useSuspenseQuery(charactersQuery);
  const [selected, setSelected] = useState<Character | null>(null);
  const [rechat, setRechat] = useState<Character | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  const list = characters.filter((c) => c.gender === prefs.gender && c.age_group === prefs.ageGroup);
  const activeIds = new Set(rels.map((r) => r.characterId));
  const lockedOf = (c: Character) => isFriendLocked({ activeCount: rels.length, isActive: activeIds.has(c.id), isAdmin });
  const anyLocked = !isAdmin && rels.length > 0 && list.some(lockedOf);

  function start(c: Character) {
    const result = startFriend(c.id, c.bio);
    setSelected(null);
    setRechat(null);
    if (result === "limit") {
      setLimitOpen(true);
      return;
    }
    void navigate({ to: "/chat/$relId", params: { relId: result.id } });
  }

  /** Locked friends show the limit notice; a friend met before asks first. */
  function tryStart(c: Character) {
    if (lockedOf(c)) {
      setSelected(null);
      setLimitOpen(true);
      return;
    }
    if (needsRechatConfirm(past, c.id, activeIds.has(c.id))) {
      setSelected(null);
      setRechat(c);
      return;
    }
    start(c);
  }

  return (
    <Screen nav wide>
      <header className="flex items-center justify-between px-5 pb-2 pt-5 md:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <LangToggle />
          {!user ? (
            <Link to="/auth" className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
              {t("login")}
            </Link>
          ) : null}
        </div>
      </header>

      <main className="flex-1 px-5 pb-6 md:px-0 md:pb-4">
        <div className="bg-promo mt-3 flex items-center gap-3 rounded-3xl p-4 text-primary md:hidden">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card/70">
            <Timer className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-snug">{t("promoTitle")}</p>
            <p className="text-xs opacity-80">{t("promoSub")}</p>
          </div>
        </div>

        <section className="bg-hero mt-6 hidden overflow-hidden rounded-[2.5rem] px-8 pt-14 text-center shadow-soft md:block lg:pt-20">
          <p className="mx-auto flex w-fit items-center gap-2 rounded-full bg-card/80 px-4 py-1.5 text-xs font-semibold">
            <MessageCircleHeart className="size-4" />
            {t("heroBadge")}
          </p>
          <h1 className="mx-auto mt-6 max-w-3xl text-5xl font-extrabold leading-[1.15] tracking-tight text-balance lg:text-6xl">
            {t("heroTitle")}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-foreground/75 text-pretty">{t("heroSub")}</p>
          <div className="mt-8 flex justify-center gap-3">
            <a href="#friends" className="inline-flex h-13 items-center gap-2 rounded-full bg-primary px-7 text-[15px] font-semibold text-primary-foreground">
              {t("heroBrowse")}
              <ArrowRight className="size-4" />
            </a>
            {user ? (
              <Link to="/friends" className="inline-flex h-13 items-center rounded-full bg-card px-7 text-[15px] font-semibold">
                {t("tabFriends")}
              </Link>
            ) : (
              <Link to="/auth" className="inline-flex h-13 items-center rounded-full bg-card px-7 text-[15px] font-semibold">
                {t("login")}
              </Link>
            )}
          </div>
          <ul className="mx-auto mt-12 grid max-w-4xl grid-cols-5 items-end gap-4" aria-hidden>
            {list.slice(0, 5).map((c, i) => (
              <li key={c.id}>
                <img
                  src={photoOf(c)}
                  alt=""
                  width={376}
                  height={376}
                  className={cn("aspect-square w-full border-4 border-card object-cover object-top", HERO_SHAPES[i], i % 2 === 0 ? "translate-y-6" : "mb-6")}
                />
              </li>
            ))}
          </ul>
        </section>

        <section id="friends" className="scroll-mt-28 md:mt-10 md:rounded-[2.5rem] md:bg-card/70 md:p-8 lg:p-10">
          <div className="hidden text-center md:block">
            <h2 className="text-3xl font-bold tracking-tight">{t("meetTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("meetSub")}</p>
          </div>

          <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto md:mt-6 md:justify-center" role="group" aria-label={t("friendGender")}>
            {GENDERS.map((g) => (
              <Chip key={g} active={prefs.gender === g} onClick={() => setPrefs({ gender: g })}>
                {t(g === "female" ? "femaleShort" : "maleShort")}
              </Chip>
            ))}
          </div>

          {isAdmin ? (
            <p className="mt-3 rounded-2xl bg-accent/60 px-4 py-2.5 text-xs font-medium md:mx-auto md:w-fit">{t("adminUnlimited")}</p>
          ) : anyLocked ? (
            <p className="mt-3 flex items-center gap-2 rounded-2xl bg-warm/60 px-4 py-2.5 text-xs font-medium md:mx-auto md:w-fit">
              <Lock className="size-3.5 shrink-0" />
              {t("lockedNote")}
            </p>
          ) : null}

          <ul className="mt-5 grid grid-cols-2 gap-3 md:mt-8 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {list.map((c) => {
              const locked = lockedOf(c);
              const active = activeIds.has(c.id);
              return (
                <li key={c.id}>
                  <article className="md:flex md:h-full md:flex-col md:rounded-3xl md:bg-card md:p-4 md:shadow-soft">
                    <div className="mb-3 hidden min-w-0 md:block">
                      <h3 className="truncate text-lg font-bold">{nameOf(c, lang)}</h3>
                      <p className="truncate text-xs text-muted-foreground">{personalityOf(c, lang)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelected(c)}
                      aria-label={`${nameOf(c, lang)} ${t("profileDetail")}${locked ? ` (${t("locked")})` : ""}`}
                      className="group relative block aspect-[3/4] w-full overflow-hidden rounded-3xl bg-secondary text-left focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
                    >
                      <img
                        src={photoOf(c)}
                        alt=""
                        width={376}
                        height={504}
                        loading="lazy"
                        className={cn("size-full object-cover transition duration-300 group-hover:scale-[1.03]", locked && "opacity-45 grayscale")}
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-primary/85 via-primary/35 to-transparent px-3.5 pb-3 pt-12 text-primary-foreground md:hidden">
                        <span className="block text-base font-bold">{nameOf(c, lang)}</span>
                        <span className="block truncate text-xs opacity-90">{personalityOf(c, lang)}</span>
                      </span>
                      {active ? (
                        <span className="absolute left-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-brand-foreground">
                          {t("tabFriends")}
                        </span>
                      ) : locked ? (
                        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
                          <Lock className="size-3" />
                          {t("locked")}
                        </span>
                      ) : null}
                    </button>
                    <p className="mt-3 line-clamp-2 hidden text-xs leading-relaxed text-muted-foreground md:block">{bioOf(c, lang)}</p>
                    <div className="mt-auto hidden gap-2 pt-4 md:grid lg:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => tryStart(c)}
                        className={cn(
                          "inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-xs font-semibold",
                          locked ? "bg-secondary text-muted-foreground" : "bg-primary text-primary-foreground",
                        )}
                      >
                        {locked ? <Lock className="size-3.5" /> : null}
                        {t(locked ? "locked" : active ? "continueChat" : "chatNow")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(c)}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-border text-xs font-semibold"
                      >
                        <UserRound className="size-3.5" />
                        {t("viewProfile")}
                      </button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-10 hidden md:block" aria-labelledby="how-title">
          <h2 id="how-title" className="text-center text-3xl font-bold tracking-tight">{t("howTitle")}</h2>
          <ol className="mt-6 grid grid-cols-3 gap-5">
            {STEPS.map((s) => (
              <li key={s.title} className="rounded-3xl bg-card/80 p-6 shadow-soft">
                <span className="flex size-11 items-center justify-center rounded-full bg-accent">
                  <s.icon className="size-5" strokeWidth={1.7} />
                </span>
                <h3 className="mt-4 text-lg font-bold">{t(s.title)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(s.body)}</p>
              </li>
            ))}
          </ol>
        </section>

        <Footer className="-mx-5 pb-2 md:hidden" />
      </main>
      <TabBar />

      <BottomSheet
        open={selected !== null}
        onOpenChange={(o) => !o && setSelected(null)}
        title={selected ? nameOf(selected, lang) : ""}
        description={selected ? personalityOf(selected, lang) : ""}
      >
        {selected ? (
          <div>
            <img
              src={photoOf(selected)}
              alt=""
              width={376}
              height={504}
              className="mx-auto aspect-[3/4] w-40 rounded-3xl object-cover"
            />
            <p className="mt-4 rounded-3xl bg-bubble-in px-4 py-3 text-center text-[15px] leading-relaxed">
              “{bioOf(selected, lang)}”
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2.5">
                <SlidersHorizontal className="size-4 shrink-0" />
                {t("ageGroup")}: {t(AGE_LABEL[selected.age_group as AgeGroup] ?? "ageTwenties")}
              </li>
              <li className="flex items-center gap-2.5">
                <Timer className="size-4 shrink-0" />
                {t("freeTrialInfo")}
              </li>
              <li className="flex items-center gap-2.5">
                <Volume2 className="size-4 shrink-0" />
                {t("voiceSupported")}
                <Mic className="size-4 shrink-0" />
              </li>
            </ul>
            <div className="mt-6 space-y-2">
              <Pill variant={lockedOf(selected) ? "soft" : "primary"} onClick={() => tryStart(selected)}>
                {lockedOf(selected) ? <Lock className="size-4" /> : null}
                {t(lockedOf(selected) ? "locked" : activeIds.has(selected.id) ? "continueChat" : "startChat")}
              </Pill>
              <Pill variant="outline" onClick={() => setSelected(null)}>{t("close")}</Pill>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      <BottomSheet open={rechat !== null} onOpenChange={(o) => !o && setRechat(null)} title={t("rechatTitle")} description={t("rechatBody")}>
        <div className="space-y-2">
          <Pill onClick={() => rechat && start(rechat)}>{t("rechatYes")}</Pill>
          <Pill variant="outline" onClick={() => setRechat(null)}>{t("rechatNo")}</Pill>
        </div>
      </BottomSheet>

      <BottomSheet open={limitOpen} onOpenChange={setLimitOpen} title={t("limitTitle")} description={t("limitBody")}>
        <div className="space-y-2">
          <Pill onClick={() => void navigate({ to: "/friends" })}>{t("limitAction")}</Pill>
          <Pill variant="outline" onClick={() => setLimitOpen(false)}>{t("close")}</Pill>
        </div>
      </BottomSheet>
    </Screen>
  );
}
