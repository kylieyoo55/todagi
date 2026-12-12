import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Avatar, Screen, Splash, TabBar } from "@/components/todagi-ui";
import { useApp } from "@/lib/app-state";
import { nameOf, photoOf } from "@/lib/characters";
import { useLang, useT } from "@/lib/i18n";
import { charactersQuery } from "@/lib/queries";
import { MAX_ACTIVE_FRIENDS } from "@/lib/rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/friends")({
  head: () => ({
    meta: [
      { title: "내 친구 — 토다기 Todagi" },
      { name: "description", content: "지금 대화 중인 AI 친구 목록. 최대 2명의 친구와 대화를 이어갈 수 있어요." },
    ],
  }),
  component: Friends,
});

function Friends() {
  const t = useT();
  const lang = useLang();
  const { ready, rels, isAdmin } = useApp();
  const { data: characters = [] } = useQuery(charactersQuery);
  if (!ready) return <Splash />;

  return (
    <Screen nav>
      <header className="flex items-end justify-between px-5 pb-3 pt-6">
        <h1 className="text-2xl font-extrabold tracking-tight">{t("friendsTitle")}</h1>
        <span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-muted-foreground">
          {t("slots")} {rels.length}/{isAdmin ? "∞" : MAX_ACTIVE_FRIENDS}
        </span>
      </header>
      <main className="flex-1 px-5 pb-6">
        {rels.length === 0 ? (
          <div className="mt-24 flex flex-col items-center gap-5 text-center">
            <div className="size-20 rounded-full bg-accent" aria-hidden />
            <p className="text-sm text-muted-foreground">{t("friendsEmpty")}</p>
            <Link to="/" className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
              {t("friendsEmptyAction")}
            </Link>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {rels.map((r) => {
              const c = characters.find((x) => x.id === r.characterId);
              const name = c ? nameOf(c, lang) : "…";
              return (
                <li key={r.id}>
                  <Link
                    to="/chat/$relId"
                    params={{ relId: r.id }}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 py-4"
                  >
                    <Avatar src={c ? photoOf(c) : ""} name={name} className="size-14" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-base font-bold">{name}</span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            r.status === "trial" ? "bg-warm text-foreground" : "bg-accent text-foreground",
                          )}
                        >
                          {t(r.status === "trial" ? "statusTrial" : "statusConfirmed")}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                        {r.lastMessage || t("noMessagesYet")}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {rels.length > 0 && (isAdmin || rels.length < MAX_ACTIVE_FRIENDS) ? (
          <Link
            to="/"
            className="mt-6 flex h-13 w-full items-center justify-center rounded-full border border-primary/80 text-[15px] font-semibold"
          >
            {t("friendsEmptyAction")}
          </Link>
        ) : null}
      </main>
      <TabBar />
    </Screen>
  );
}
