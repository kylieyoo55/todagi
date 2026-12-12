import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, Flag, HeartHandshake, MessageCircleOff, ShieldAlert, UsersRound } from "lucide-react";
import { Screen, TabBar } from "@/components/todagi-ui";
import { useT, type TKey } from "@/lib/i18n";
import { CRISIS_HOTLINES } from "@/lib/rules";

export const Route = createFileRoute("/guidelines")({
  head: () => ({
    meta: [
      { title: "대화 가이드라인 — 토다기 Todagi" },
      { name: "description", content: "토다기에서 지키는 대화 약속: 성적인 대화와 위험한 내용은 다루지 않고, 힘든 마음에는 상담전화를 안내해요." },
      { property: "og:title", content: "대화 가이드라인 — 토다기 Todagi" },
      { property: "og:description", content: "토다기에서 지키는 대화 약속과 안전 안내." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Guidelines,
});

const ITEMS: { icon: typeof Flag; title: TKey; body: TKey }[] = [
  { icon: MessageCircleOff, title: "guide1Title", body: "guide1Body" },
  { icon: ShieldAlert, title: "guide2Title", body: "guide2Body" },
  { icon: HeartHandshake, title: "guide3Title", body: "guide3Body" },
  { icon: UsersRound, title: "guide4Title", body: "guide4Body" },
  { icon: Flag, title: "guide5Title", body: "guide5Body" },
];

function Guidelines() {
  const t = useT();
  return (
    <Screen nav>
      <header className="flex items-center gap-2 px-3 pb-1 pt-5 md:px-5">
        <Link to="/settings" aria-label={t("back")} className="flex size-10 items-center justify-center rounded-full hover:bg-secondary md:hidden">
          <ChevronLeft className="size-6" />
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight">{t("guideTitle")}</h1>
      </header>
      <main className="flex-1 px-5 pb-8">
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{t("guideIntro")}</p>
        <ol className="mt-6 space-y-3">
          {ITEMS.map((item) => (
            <li key={item.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-3xl bg-secondary/70 p-4">
              <span className="flex size-11 items-center justify-center rounded-full bg-card">
                <item.icon className="size-5" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold">{t(item.title)}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(item.body)}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-2">
          {CRISIS_HOTLINES.map((h) => (
            <a key={h.number} href={`tel:${h.number}`} className="rounded-full bg-warm px-4 py-2.5 text-sm font-semibold">
              {h.number}
            </a>
          ))}
        </div>
      </main>
      <TabBar />
    </Screen>
  );
}
