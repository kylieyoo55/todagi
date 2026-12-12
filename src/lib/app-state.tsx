import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { AgeGroup, Gender, Lang } from "./characters";
import { LangProvider } from "./i18n";
import { canStartNewFriend } from "./rules";

export type Prefs = {
  lang: Lang;
  nickname: string;
  autoVoice: boolean;
  gateDone: boolean;
  myGender: Gender | null;
  myAge: AgeGroup | null;
  gender: Gender;
  ageGroup: AgeGroup;
};
export type Rel = {
  id: string;
  characterId: string;
  status: "trial" | "confirmed";
  startedAt: string;
  memory: string;
  lastMessage: string;
};
export type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  crisis: boolean;
  createdAt: string;
};
/** `past` holds the ids of friends the person chatted with and then left. */
type ChatData = { rels: Rel[]; msgs: Record<string, Msg[]>; past: string[] };

const PREFS_KEY = "todagi.prefs.v1";
const GUEST_KEY = "todagi.guest.v1";
const DEFAULT_PREFS: Prefs = {
  lang: "ko",
  nickname: "",
  autoVoice: false,
  gateDone: false,
  myGender: null,
  myAge: null,
  gender: "female",
  ageGroup: "twenties",
};
const EMPTY: ChatData = { rels: [], msgs: {}, past: [] };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

type AppState = {
  ready: boolean;
  user: User | null;
  consented: boolean;
  isAdmin: boolean;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  rels: Rel[];
  msgs: Record<string, Msg[]>;
  past: string[];
  startFriend: (characterId: string, greeting: string) => Rel | "limit";
  addMessage: (relId: string, m: Pick<Msg, "role" | "content" | "crisis">) => Msg;
  confirmFriend: (relId: string) => void;
  endFriend: (relId: string) => void;
  setMemory: (relId: string, memory: string) => void;
  acceptConsent: () => Promise<boolean>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AppState | null>(null);

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppStateProvider");
  return v;
}

function warn(error: { message: string } | null) {
  if (error) {
    console.error(error);
    toast.error("저장하지 못했어요 · Couldn't save");
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [hydrated, setHydrated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [consented, setConsented] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [data, setData] = useState<ChatData>(EMPTY);
  const dataRef = useRef(data);
  dataRef.current = data;
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const isAdminRef = useRef(false);
  isAdminRef.current = isAdmin;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // Browser-only state loads after hydration so server and first client render match.
  useEffect(() => {
    setPrefsState(readJson(PREFS_KEY, DEFAULT_PREFS));
    setHydrated(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = prefs.lang;
  }, [prefs.lang]);

  // The single auth listener for the app.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data: s }) => {
      setUser(s.session?.user ?? null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user ?? null;
      setUser((prev) => (prev?.id === next?.id ? prev : next));
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void router.invalidate();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!hydrated || !authReady) return;
    let cancelled = false;
    setDataReady(false);
    if (!userId) {
      setConsented(false);
      setIsAdmin(false);
      setData(readJson(GUEST_KEY, EMPTY));
      setDataReady(true);
      return;
    }
    void (async () => {
      const [profile, role, relRows, msgRows, pastRows] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
        supabase.from("relationships").select("*").order("started_at"),
        supabase.from("messages").select("*").order("created_at"),
        supabase.from("past_friends").select("character_id"),
      ]);
      if (cancelled) return;
      let rels: Rel[] = (relRows.data ?? []).map((r) => ({
        id: r.id,
        characterId: r.character_id,
        status: r.status === "confirmed" ? "confirmed" : "trial",
        startedAt: r.started_at,
        memory: r.memory_summary,
        lastMessage: r.last_message,
      }));
      const msgs: Record<string, Msg[]> = {};
      for (const m of msgRows.data ?? []) {
        (msgs[m.relationship_id] ??= []).push({
          id: m.id,
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
          crisis: m.crisis,
          createdAt: m.created_at,
        });
      }
      // Carry a guest's chats into the new account once.
      const guest = readJson(GUEST_KEY, EMPTY);
      if (rels.length === 0 && guest.rels.length > 0 && !relRows.error) {
        const keep = guest.rels.slice(0, 2);
        const ins = await supabase.from("relationships").insert(
          keep.map((r) => ({
            id: r.id,
            user_id: userId,
            character_id: r.characterId,
            status: r.status,
            started_at: r.startedAt,
            memory_summary: r.memory,
            last_message: r.lastMessage.slice(0, 500),
          })),
        );
        if (!ins.error) {
          const rows = keep.flatMap((r) =>
            (guest.msgs[r.id] ?? []).map((m) => ({
              id: m.id,
              relationship_id: r.id,
              user_id: userId,
              role: m.role,
              content: m.content,
              crisis: m.crisis,
              created_at: m.createdAt,
            })),
          );
          if (rows.length) await supabase.from("messages").insert(rows);
          rels = keep;
          for (const r of keep) msgs[r.id] = guest.msgs[r.id] ?? [];
        }
      }
      const past = new Set((pastRows.data ?? []).map((r) => r.character_id));
      const guestPast = guest.past.filter((id) => !past.has(id));
      if (guestPast.length) {
        await supabase
          .from("past_friends")
          .upsert(guestPast.map((id) => ({ user_id: userId, character_id: id })), { onConflict: "user_id,character_id", ignoreDuplicates: true });
        for (const id of guestPast) past.add(id);
      }
      window.localStorage.removeItem(GUEST_KEY);
      if (cancelled) return;
      const p = profile.data;
      if (p) {
        const local = prefsRef.current;
        if (!p.nickname && local.nickname) {
          void supabase.from("profiles").update({ nickname: local.nickname }).eq("id", userId);
        }
        setPrefsState((prev) => {
          const next = { ...prev, nickname: p.nickname || prev.nickname, autoVoice: p.auto_voice || prev.autoVoice };
          window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
          return next;
        });
      }
      setConsented(Boolean(p?.consented_at));
      setIsAdmin(role.data === true);
      isAdminRef.current = role.data === true;
      setData({ rels, msgs, past: [...past] });
      setDataReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, authReady, userId]);

  // Guests keep their chats on this device only.
  useEffect(() => {
    if (dataReady && !userId) window.localStorage.setItem(GUEST_KEY, JSON.stringify(data));
  }, [data, dataReady, userId]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...p };
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
    const u = userRef.current;
    if (u && (p.nickname !== undefined || p.autoVoice !== undefined)) {
      const patch: { nickname?: string; auto_voice?: boolean } = {};
      if (p.nickname !== undefined) patch.nickname = p.nickname;
      if (p.autoVoice !== undefined) patch.auto_voice = p.autoVoice;
      void supabase.from("profiles").update(patch).eq("id", u.id).then(({ error }) => warn(error));
    }
  }, []);

  const addMessage = useCallback<AppState["addMessage"]>((relId, m) => {
    const msg: Msg = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...m };
    setData((d) => ({
      ...d,
      rels: d.rels.map((r) => (r.id === relId ? { ...r, lastMessage: m.content.slice(0, 500) } : r)),
      msgs: { ...d.msgs, [relId]: [...(d.msgs[relId] ?? []), msg] },
    }));
    const u = userRef.current;
    if (u) {
      void supabase
        .from("messages")
        .insert({ id: msg.id, relationship_id: relId, user_id: u.id, role: m.role, content: m.content, crisis: m.crisis, created_at: msg.createdAt })
        .then(({ error }) => warn(error));
      void supabase
        .from("relationships")
        .update({ last_message: m.content.slice(0, 500), updated_at: msg.createdAt })
        .eq("id", relId)
        .then(({ error }) => warn(error));
    }
    return msg;
  }, []);

  const startFriend = useCallback<AppState["startFriend"]>((characterId, greeting) => {
    const current = dataRef.current;
    const existing = current.rels.find((r) => r.characterId === characterId);
    if (existing) return existing;
    if (!canStartNewFriend(current.rels.length, isAdminRef.current)) return "limit";
    const rel: Rel = {
      id: crypto.randomUUID(),
      characterId,
      status: "trial",
      startedAt: new Date().toISOString(),
      memory: "",
      lastMessage: greeting.slice(0, 500),
    };
    const first: Msg = { id: crypto.randomUUID(), role: "assistant", content: greeting, crisis: false, createdAt: rel.startedAt };
    const next = { ...current, rels: [...current.rels, rel], msgs: { ...current.msgs, [rel.id]: [first] } };
    dataRef.current = next;
    setData(next);
    const u = userRef.current;
    if (u) {
      void supabase
        .from("relationships")
        .insert({ id: rel.id, user_id: u.id, character_id: characterId, status: "trial", started_at: rel.startedAt, last_message: rel.lastMessage })
        .then(async ({ error }) => {
          warn(error);
          if (!error) {
            const res = await supabase.from("messages").insert({ id: first.id, relationship_id: rel.id, user_id: u.id, role: "assistant", content: greeting, created_at: first.createdAt });
            warn(res.error);
          }
        });
    }
    return rel;
  }, []);

  const confirmFriend = useCallback((relId: string) => {
    setData((d) => ({ ...d, rels: d.rels.map((r) => (r.id === relId ? { ...r, status: "confirmed" } : r)) }));
    if (userRef.current) {
      void supabase.from("relationships").update({ status: "confirmed" }).eq("id", relId).then(({ error }) => warn(error));
    }
  }, []);

  const endFriend = useCallback((relId: string) => {
    const gone = dataRef.current.rels.find((r) => r.id === relId);
    setData((d) => {
      const { [relId]: _gone, ...rest } = d.msgs;
      const past = gone && !d.past.includes(gone.characterId) ? [...d.past, gone.characterId] : d.past;
      const next = { rels: d.rels.filter((r) => r.id !== relId), msgs: rest, past };
      dataRef.current = next;
      return next;
    });
    const u = userRef.current;
    if (u) {
      // Messages are removed with the friendship.
      void supabase.from("relationships").delete().eq("id", relId).then(({ error }) => warn(error));
      if (gone) {
        void supabase
          .from("past_friends")
          .upsert({ user_id: u.id, character_id: gone.characterId }, { onConflict: "user_id,character_id", ignoreDuplicates: true })
          .then(({ error }) => warn(error));
      }
    }
  }, []);

  const setMemory = useCallback((relId: string, memory: string) => {
    setData((d) => ({ ...d, rels: d.rels.map((r) => (r.id === relId ? { ...r, memory } : r)) }));
    if (userRef.current) {
      void supabase.from("relationships").update({ memory_summary: memory }).eq("id", relId).then(({ error }) => warn(error));
    }
  }, []);

  const acceptConsent = useCallback(async () => {
    const u = userRef.current;
    if (!u) return false;
    const { error } = await supabase
      .from("profiles")
      .upsert({ id: u.id, consented_at: new Date().toISOString() });
    if (error) {
      console.error(error);
      return false;
    }
    setConsented(true);
    return true;
  }, []);

  const signOut = useCallback(async () => {
    await queryClient.cancelQueries();
    await supabase.auth.signOut();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AppState>(
    () => ({
      ready: hydrated && authReady && dataReady,
      user,
      consented,
      isAdmin,
      prefs,
      setPrefs,
      rels: data.rels,
      msgs: data.msgs,
      past: data.past,
      startFriend,
      addMessage,
      confirmFriend,
      endFriend,
      setMemory,
      acceptConsent,
      signOut,
    }),
    [hydrated, authReady, dataReady, user, consented, isAdmin, prefs, setPrefs, data, startFriend, addMessage, confirmFriend, endFriend, setMemory, acceptConsent, signOut],
  );

  return (
    <Ctx.Provider value={value}>
      <LangProvider lang={prefs.lang}>{children}</LangProvider>
    </Ctx.Provider>
  );
}
