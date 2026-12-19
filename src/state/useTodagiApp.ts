import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, type ScrollViewInstance, useWindowDimensions } from "react-native";
import { CHARACTERS, localizeCharacter } from "../../lib/characters";
import { t, type TranslationKey } from "../../lib/i18n";
import { classifySafetyMessage, SAFETY_REPLIES } from "../../lib/safety";
import { clearGuestBackup, getGuestId, readAppData, readGuestBackup, writeAppData, writeGuestBackup } from "../../lib/storage";
import { confirmCloudFriend, createCloudRelationship, ensureConsentAfterLogin, getIsAdmin, loadCloudData, loadEditableCharacterContent, migrateGuestData, pauseCloudTrial, readableFunctionError, resumeCloudTrial, sendChatRequest, supabase } from "../../lib/supabase";
import { type AgeGroup, type AppData, type Character, DEFAULT_PREFERENCES, type Gender, type Message, type Relationship } from "../../lib/types";
import type { ModalName, ScreenName } from "./appTypes";
import { useAuth } from "./useAuth";
import { useCharacterEditor } from "./useCharacterEditor";
import { useConversationMemory } from "./useConversationMemory";
import { useVoice } from "./useVoice";

/**
 * All of Todagi's app state, side effects and actions. Screens read these
 * through useAppContext() instead of receiving dozens of props.
 */
/** How long the friend appears to be typing before a reply shows up. */
const TYPING_DELAY_MS = 4000;

export function useTodagiApp() {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const tablet = width >= 600 && width < 1024;
  const compactHeader = width < 400;
  const [data, setData] = useState<AppData>({
    ownerUserId: null,
    preferences: DEFAULT_PREFERENCES,
    relationships: [],
    pastCharacterIds: [],
  });
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState("");
  const [screen, setScreen] = useState<ScreenName>("home");
  const [characterCatalog, setCharacterCatalog] = useState<Character[]>(CHARACTERS);
  const [characterRowsLoaded, setCharacterRowsLoaded] = useState(false);
  const [characterRowIds, setCharacterRowIds] = useState<string[]>([]);
  const [adminGender, setAdminGender] = useState<Gender>("male");
  const [adminAgeGroup, setAdminAgeGroup] = useState<AgeGroup>("teen");
  const [activeRelationshipId, setActiveRelationshipId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalName>(null);
  const [pendingRechatCharacter, setPendingRechatCharacter] = useState<Character | null>(null);
  const [pendingContinuationCharacterId, setPendingContinuationCharacterId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  /** Users see only a friendly message; the technical error goes to the console. */
  const showError = (error: unknown, key: TranslationKey = "error") => {
    console.error(error);
    setNotice(text(key));
  };
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [tick, setTick] = useState(Date.now());
  const [authUser, setAuthUser] = useState<{ id: string; email?: string } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reportReason, setReportReason] = useState<TranslationKey>("inappropriate");
  const [reportMessageId, setReportMessageId] = useState<string | null>(null);
  const [guestId, setGuestId] = useState("");
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [gateStep, setGateStep] = useState<0 | 1 | 2>(0);

  const lang = data.preferences.language;
  const activeRelationship =
    data.relationships.find((relationship) => relationship.id === activeRelationshipId) ??
    null;

  // Characters as shown to the user, in the chosen language.
  const displayCharacterCatalog = useMemo(
    () => characterCatalog.map((character) => localizeCharacter(character, lang)),
    [characterCatalog, lang],
  );
  const activeCharacter = activeRelationship
    ? displayCharacterCatalog.find((character) => character.id === activeRelationship.characterId) ?? null
    : null;
  const confirmedFriendCount = data.relationships.filter(
    (relationship) => relationship.status === "confirmed",
  ).length;
  const characters = useMemo(
    () =>
      displayCharacterCatalog.filter(
        (character) =>
          character.gender === data.preferences.gender &&
          character.ageGroup === data.preferences.ageGroup,
      ),
    [displayCharacterCatalog, data.preferences.ageGroup, data.preferences.gender],
  );
  const elapsedSeconds = activeRelationship
    ? (activeRelationship.trialSecondsUsed ??
        Math.max(0, Math.floor((tick - activeRelationship.startedAt) / 1000))) +
      (screen === "chat" && activeRelationship.trialActiveSince
        ? Math.max(0, Math.floor((tick - activeRelationship.trialActiveSince) / 1000))
        : 0)
    : 0;
  const remainingSeconds = Math.max(0, 600 - elapsedSeconds);
  const trialExpired =
    !!activeRelationship &&
    activeRelationship.status === "trial" &&
    !isAdmin &&
    remainingSeconds === 0;


  const text = (key: TranslationKey) => t(lang, key);

  const auth = useAuth({
    text,
    setBusy,
    setNotice,
    setScreen,
    setAuthUser,
    setIsAdmin,
    pendingContinuationCharacterId,
  });
  const characterEditor = useCharacterEditor({
    characterCatalog,
    setCharacterCatalog,
    text,
    setNotice,
  });

  const {
    recordingVoice,
    transcribingVoice,
    speakingMessageId,
    toggleVoiceInput,
    speakReply,
    stopSpeaking,
  } = useVoice({
    screen,
    guestId,
    lang,
    text,
    setNotice,
    setDraft,
    canStartRecording: () => !busy && !trialExpired,
  });
  useConversationMemory({
    data,
    lang,
    guestId,
    screen,
    activeRelationshipId,
    updateRelationship,
  });

  function showFriendLimit() {
    setModal(null);
    setNotice(text("friendLimit"));
    setScreen("friends");
  }

  useEffect(() => {
    let active = true;
    Promise.all([readAppData(), getGuestId()])
      .then(([saved, id]) => {
        if (!active) return;
        if (saved) setData(saved);
        setGuestId(id);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        // Never leave the user stuck on the loading screen: open the app with
        // fresh local data and explain what happened.
        console.error("Boot failed", error);
        setGuestId(`${Date.now()}-${Math.random().toString(36).slice(2)}`);
        setBootError(error instanceof Error ? error.message : "Could not load saved data.");
        setNotice(text("startedFresh"));
        setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setCharacterRowsLoaded(true);
      return () => {
        active = false;
      };
    }

    loadEditableCharacterContent()
      .then((records) => {
        if (!active) return;
        const contentById = new Map(records.map((record) => [record.id, record]));
        setCharacterRowIds(records.map((record) => record.id));
        setCharacterCatalog((current) =>
          current.map((character) => {
            const content = contentById.get(character.id);
            return content
              ? {
                  ...character,
                  ...content,
                  voice: `${content.gender}-${character.ageGroup}`,
                  photo: content.photoUrl ? { uri: content.photoUrl } : character.photo,
                }
              : character;
          }),
        );
      })
      .catch((error: unknown) => {
        if (active) showError(error);
      })
      .finally(() => {
        if (active) setCharacterRowsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || data.preferences.gateDone || gateStep !== 2 || screen === "auth") return;
    const photoUrls = characters.slice(0, 4).flatMap((character) =>
      character.photoUrl ? [character.photoUrl] : [],
    );
    if (photoUrls.length === 0) return;

    const timer = setTimeout(() => {
      void Image.prefetch(photoUrls, "memory-disk")
        .then((success) => {
          if (!success) console.warn("Some friend photos could not be prefetched.");
        })
        .catch((error: unknown) => console.warn("Friend photo prefetch failed:", error));
    }, 300);
    return () => clearTimeout(timer);
  }, [ready, data.preferences.gateDone, gateStep, screen, characters]);

  // Every launch: warm the image cache for all friend photos so they appear
  // without the logo placeholder. Public photo URLs are stable, so the cache is reused.
  useEffect(() => {
    if (!ready) return;
    const allPhotoUrls = characters.flatMap((character) =>
      character.photoUrl ? [character.photoUrl] : [],
    );
    if (allPhotoUrls.length === 0) return;

    const timer = setTimeout(() => {
      void Image.prefetch(allPhotoUrls, "memory-disk").catch((error: unknown) =>
        console.warn("Friend photo prefetch failed:", error),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [ready, characters]);

  useEffect(() => {
    if (!ready) return;
    writeAppData(data).catch((error: unknown) => {
      showError(error);
    });
  }, [data, ready]);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data: result, error }) => {
        if (error) throw error;
        if (!mounted || !result.session?.user) return;
        const user = result.session.user;
        setAuthUser({ id: user.id, email: user.email });
        setIsAdmin(await getIsAdmin(user.id));
      })
      .catch((error: unknown) => {
        if (mounted) showError(error);
      });
    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user;
        setAuthUser(user ? { id: user.id, email: user.email } : null);
        if (!user) {
          setIsAdmin(false);
          return;
        }
        void getIsAdmin(user.id)
          .then(setIsAdmin)
          .catch((error: unknown) =>
            showError(error),
          );
        // Defer: Supabase must not be called inside the auth callback itself.
        setTimeout(() => {
          void ensureConsentAfterLogin(user.id)
            .then((hasConsent) => {
              if (!hasConsent) setScreen("auth");
            })
            .catch((error: unknown) =>
              showError(error),
            );
        }, 0);
      },
    );
    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!ready || !authUser || !supabase) return;
    let active = true;
    const sync = async () => {
      try {
        let cloud = await loadCloudData();
        const hasUnclaimedGuestData =
          data.ownerUserId === null &&
          (data.relationships.length > 0 || data.pastCharacterIds.length > 0);
        if (hasUnclaimedGuestData && cloud.relationships.length === 0) {
          // Keep a local copy first: if the transfer fails, nothing is lost and
          // the app still switches to the account's data instead of getting
          // stuck on guest conversations the server cannot find.
          await writeGuestBackup(data);
          try {
          await migrateGuestData({
            guestId,
            relationships: data.relationships.map((relationship) => ({
              characterId: relationship.characterId,
              status:
                relationship.characterId === pendingContinuationCharacterId
                  ? "confirmed"
                  : relationship.status,
              startedAt: relationship.startedAt,
              trialSecondsUsed: relationship.trialSecondsUsed ?? 0,
              trialActiveSince: relationship.trialActiveSince ?? null,
              memory: relationship.memory,
              messages: relationship.messages.map((message) => ({
                role: message.role,
                content: message.content,
                createdAt: message.createdAt,
              })),
            })),
            pastCharacterIds: data.pastCharacterIds,
          });
          await clearGuestBackup();
          cloud = await loadCloudData();
          } catch (migrationError) {
            setNotice(
              migrationError instanceof Error ? migrationError.message : text("guestKeptLocally"),
            );
          }
        } else if (hasUnclaimedGuestData && cloud.relationships.length > 0) {
          await writeGuestBackup(data);
          if (pendingContinuationCharacterId) {
            const existing = cloud.relationships.find(
              (relationship) =>
                relationship.characterId === pendingContinuationCharacterId,
            );
            if (existing?.status === "trial") {
              await confirmCloudFriend(existing.id);
              cloud = await loadCloudData();
            } else if (!existing) {
              setNotice(text("trialKeptLocally"));
            }
          } else {
            setNotice(text("guestKeptLocally"));
          }
        }
        if (!active) return;
        setData((current) => ({
          ...current,
          ownerUserId: authUser.id,
          relationships: cloud.relationships,
          pastCharacterIds: cloud.pastCharacterIds,
        }));
        if (pendingContinuationCharacterId) {
          const continuation = cloud.relationships.find(
            (relationship) =>
              relationship.characterId === pendingContinuationCharacterId &&
              relationship.status === "confirmed",
          );
          if (continuation) {
            setActiveRelationshipId(continuation.id);
            setPendingContinuationCharacterId(null);
            setScreen("chat");
          } else if (cloud.relationships.length > 0) {
            setPendingContinuationCharacterId(null);
            setScreen("friends");
          }
        }
      } catch (error) {
        if (active) showError(error);
      }
    };
    void sync();
    return () => {
      active = false;
    };
  }, [authUser?.id, pendingContinuationCharacterId, ready]);

  useEffect(() => {
    if (!activeRelationship || screen !== "chat") return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeRelationship?.id, screen]);

  useEffect(() => {
    if (screen === "chat" && activeRelationship) {
      const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      return () => clearTimeout(timer);
    }
  }, [activeRelationship?.messages.length, busy, screen]);

  useEffect(() => {
    if (
      screen !== "chat" ||
      !activeRelationship ||
      activeRelationship.status !== "trial" ||
      !trialExpired
    ) return;
    setModal("trial");
  }, [activeRelationship?.id, activeRelationship?.status, screen, trialExpired]);

  function patchPreferences(
    patch: Partial<AppData["preferences"]>,
  ) {
    setData((current) => ({
      ...current,
      preferences: { ...current.preferences, ...patch },
    }));
  }

  async function savePreferences() {
    try {
      await writeAppData(data);
      setNotice(text("saved"));
    } catch (error) {
      showError(error);
    }
  }

  function updateRelationship(
    relationshipId: string,
    update: (relationship: Relationship) => Relationship,
  ) {
    setData((current) => ({
      ...current,
      relationships: current.relationships.map((relationship) =>
        relationship.id === relationshipId ? update(relationship) : relationship,
      ),
    }));
  }

  async function startFriend(character: Character, confirmedRechat = false) {
    const existing = data.relationships.find(
      (relationship) => relationship.characterId === character.id,
    );
    if (existing?.status === "confirmed") {
      setActiveRelationshipId(existing.id);
      setScreen("chat");
      return;
    }
    if (!isAdmin && confirmedFriendCount >= 2) {
      showFriendLimit();
      return;
    }
    if (existing) {
      if (existing.status === "trial" && !isAdmin) {
        setBusy(true);
        try {
          const resumedAt =
            authUser && supabase
              ? await resumeCloudTrial(existing.id)
              : Date.now();
          updateRelationship(existing.id, (relationship) => ({
            ...relationship,
            trialSecondsUsed:
              relationship.trialSecondsUsed ??
              Math.max(0, Math.floor((Date.now() - relationship.startedAt) / 1000)),
            trialActiveSince: resumedAt,
          }));
        } catch (error) {
          showError(error);
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      setActiveRelationshipId(existing.id);
      setScreen("chat");
      return;
    }
    if (data.pastCharacterIds.includes(character.id) && !confirmedRechat) {
      setPendingRechatCharacter(character);
      setModal("rechat");
      return;
    }
    let relationship: Relationship;
    setBusy(true);
    try {
      if (authUser && supabase) {
        const cloud = await createCloudRelationship(character.id);
        relationship = {
          id: cloud.relationship.id,
          characterId: cloud.relationship.character_id,
          status: cloud.relationship.status,
          startedAt: new Date(cloud.relationship.started_at).getTime(),
          trialSecondsUsed: cloud.relationship.trial_seconds_used,
          trialActiveSince: cloud.relationship.trial_active_since
            ? new Date(cloud.relationship.trial_active_since).getTime()
            : null,
          messages: cloud.messages.map((message) => ({
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: new Date(message.created_at).getTime(),
          })),
          memory: cloud.relationship.memory_note,
        };
      } else {
        const id = `guest-${Date.now()}-${character.id}`;
        relationship = {
          id,
          characterId: character.id,
          status: "trial",
          startedAt: Date.now(),
          trialSecondsUsed: 0,
          trialActiveSince: Date.now(),
          messages: [{
            id: `${id}-intro`,
            role: "assistant",
            content: character.bio,
            createdAt: Date.now(),
          }],
          memory: "",
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("friend_limit_reached")) {
        showFriendLimit();
      } else {
        showError(error, "chatUnavailable");
      }
      setBusy(false);
      return;
    }
    setData((current) => ({
      ...current,
      relationships: [...current.relationships, relationship],
    }));
    setActiveRelationshipId(relationship.id);
    setScreen("chat");
    setModal(null);
    setBusy(false);
  }

  function leaveChat() {
    if (activeRelationship?.status === "trial" && !isAdmin) {
      const pausedAt = Date.now();
      const estimatedSecondsUsed = Math.min(
        600,
        (activeRelationship.trialSecondsUsed ??
          Math.max(0, Math.floor((pausedAt - activeRelationship.startedAt) / 1000))) +
          (activeRelationship.trialActiveSince
            ? Math.max(0, Math.floor((pausedAt - activeRelationship.trialActiveSince) / 1000))
            : 0),
      );
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        trialSecondsUsed: estimatedSecondsUsed,
        trialActiveSince: null,
      }));
      if (authUser && supabase && estimatedSecondsUsed < 600) {
        void pauseCloudTrial(activeRelationship.id)
          .then((secondsUsed) =>
            updateRelationship(activeRelationship.id, (relationship) => ({
              ...relationship,
              trialSecondsUsed: secondsUsed,
              trialActiveSince: null,
            })),
          )
          .catch((error: unknown) =>
            showError(error),
          );
      }
    }
    setScreen("friends");
  }

  function leaveFriend(relationship: Relationship) {
    const character = characterCatalog.find((item) => item.id === relationship.characterId);
    Alert.alert(
      text("endChat"),
      text("confirmLeave"),
      [
        { text: text("close"), style: "cancel" },
        {
          text: text("endChat"),
          style: "destructive",
          onPress: () => void (async () => {
            if (authUser && supabase) {
              const { error } = await supabase.functions.invoke("end-chat", {
                body: { relationshipId: relationship.id },
              });
              if (error) {
                console.error(error);
                setNotice((await readableFunctionError(error)).message);
                return;
              }
            }
            setData((current) => ({
              ...current,
              relationships: current.relationships.filter(
                (item) => item.id !== relationship.id,
              ),
              pastCharacterIds: character
                ? Array.from(new Set([...current.pastCharacterIds, character.id]))
                : current.pastCharacterIds,
            }));
            setActiveRelationshipId(null);
            setModal(null);
            setScreen("friends");
          })().catch((error: unknown) =>
            showError(error),
          ),
        },
      ],
      { cancelable: true },
    );
  }

  function addLocalMessage(
    relationshipId: string,
    entries: Message[],
  ) {
    updateRelationship(relationshipId, (relationship) => ({
      ...relationship,
      messages: [...relationship.messages, ...entries],
    }));
  }

  async function sendMessage() {
    if (!activeRelationship || !activeCharacter || busy || recordingVoice || transcribingVoice) return;
    const content = draft.trim();
    if (!content || content.length > 1000) return;
    setScreen("chat");
    if (trialExpired) {
      setModal("trial");
      return;
    }

    const safety = classifySafetyMessage(content);
    const relationshipId = activeRelationship.id;
    const character = activeCharacter;
    const history = activeRelationship.messages.map((message) => ({
      role: message.role,
      content: message.content,
    }));
    setDraft("");
    setBusy(true);

    // Show the user's message right away; the friend "types" for a few
    // seconds before the reply appears, so it never feels instant.
    const sentAt = Date.now();
    const userMessageId = `m-${sentAt}`;
    addLocalMessage(relationshipId, [{ id: userMessageId, role: "user", content, createdAt: sentAt }]);
    const waitForTyping = () =>
      new Promise((resolve) => setTimeout(resolve, Math.max(0, TYPING_DELAY_MS - (Date.now() - sentAt))));
    const addReply = (reply: string) => {
      const replyId = `m-${Date.now()}-a`;
      addLocalMessage(relationshipId, [
        { id: replyId, role: "assistant", content: reply, createdAt: Date.now() },
      ]);
      return replyId;
    };

    try {
      let reply: string;
      if (safety === "crisis" || safety === "sexual" || safety === "harmful") {
        reply = SAFETY_REPLIES[lang][safety];
      } else {
        reply = await sendChatRequest({
          relationshipId,
          characterId: character.id,
          content,
          guestId,
          nickname: data.preferences.nickname,
          language: lang,
          memory: activeRelationship.memory,
          history,
        });
      }
      await waitForTyping();
      const replyId = addReply(reply);
      if (data.preferences.autoVoice) void speakReply(replyId, reply, character);
    } catch (error) {
      // Take the message back out so the user can try again.
      updateRelationship(relationshipId, (item) => ({
        ...item,
        messages: item.messages.filter((message) => message.id !== userMessageId),
      }));
      setDraft((current) => current || content);
      const message = error instanceof Error ? error.message : "";
      if (message.includes("friend_limit_reached")) {
        showFriendLimit();
      } else {
        showError(error, "chatUnavailable");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(message: Message) {
    if (!activeRelationship || !activeCharacter) return;
    if (!supabase) {
      setNotice(text("reportNotConfigured"));
      setModal(null);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke("report", {
        body: {
          relationshipId: activeRelationship.id,
          characterId: activeCharacter.id,
          messageId: message.id,
          content: message.content,
          reason: reportReason,
          guestId,
        },
      });
      if (error) throw await readableFunctionError(error);
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        messages: relationship.messages.map((item) =>
          item.id === message.id ? { ...item, reported: true } : item,
        ),
      }));
      setNotice(text("reported"));
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setModal(null);
    }
  }

  async function logOut() {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showError(error);
        return;
      }
    }
    setAuthUser(null);
    setIsAdmin(false);
    try {
      const guestBackup = await readGuestBackup();
      if (guestBackup) {
        await clearGuestBackup();
        setData({ ...guestBackup, ownerUserId: null });
      } else {
        setData((current) => ({
          ...current,
          ownerUserId: null,
          relationships: [],
          pastCharacterIds: [],
        }));
      }
    } catch (error) {
      showError(error);
      return;
    }
    setScreen("home");
  }

  async function finishTrial(keepTalking: boolean) {
    if (!activeRelationship || busy) return;
    if (keepTalking) {
      if (!isAdmin && confirmedFriendCount >= 2) {
        setModal(null);
        showFriendLimit();
        return;
      }
      if (!authUser || !supabase) {
        setPendingContinuationCharacterId(activeRelationship.characterId);
        setModal(null);
        setScreen("auth");
        return;
      }
      setBusy(true);
      try {
        if (authUser && supabase) {
          await confirmCloudFriend(activeRelationship.id);
        }
        updateRelationship(activeRelationship.id, (relationship) => ({
          ...relationship,
          status: "confirmed",
        }));
        setModal(null);
      } catch (error) {
        showError(error);
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      if (authUser && supabase) {
        const { error } = await supabase.functions.invoke("end-chat", {
          body: { relationshipId: activeRelationship.id },
        });
        if (error) throw await readableFunctionError(error);
      }
      const character = characterCatalog.find(
        (item) => item.id === activeRelationship.characterId,
      );
      setData((current) => ({
        ...current,
        relationships: current.relationships.filter(
          (relationship) => relationship.id !== activeRelationship.id,
        ),
        pastCharacterIds: character
          ? Array.from(new Set([...current.pastCharacterIds, character.id]))
          : current.pastCharacterIds,
      }));
      setActiveRelationshipId(null);
      setModal(null);
      setScreen("home");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  return {
    ...auth,
    ...characterEditor,
    width,
    wide,
    tablet,
    compactHeader,
    data,
    setData,
    ready,
    setReady,
    bootError,
    setBootError,
    screen,
    setScreen,
    characterCatalog,
    displayCharacterCatalog,
    setCharacterCatalog,
    characterRowsLoaded,
    setCharacterRowsLoaded,
    characterRowIds,
    setCharacterRowIds,
    adminGender,
    setAdminGender,
    adminAgeGroup,
    setAdminAgeGroup,
    activeRelationshipId,
    setActiveRelationshipId,
    modal,
    setModal,
    pendingRechatCharacter,
    setPendingRechatCharacter,
    pendingContinuationCharacterId,
    setPendingContinuationCharacterId,
    notice,
    setNotice,
    busy,
    setBusy,
    recordingVoice,
    transcribingVoice,
    draft,
    setDraft,
    tick,
    setTick,
    authUser,
    setAuthUser,
    isAdmin,
    setIsAdmin,
    reportReason,
    setReportReason,
    reportMessageId,
    setReportMessageId,
    guestId,
    setGuestId,
    scrollRef,
    speakingMessageId,
    gateStep,
    setGateStep,
    lang,
    activeRelationship,
    activeCharacter,
    confirmedFriendCount,
    characters,
    elapsedSeconds,
    remainingSeconds,
    trialExpired,
    text,
    showFriendLimit,
    patchPreferences,
    savePreferences,
    updateRelationship,
    startFriend,
    leaveChat,
    leaveFriend,
    addLocalMessage,
    toggleVoiceInput,
    stopSpeaking,
    speakReply,
    sendMessage,
    submitReport,
    logOut,
    finishTrial,
  };
}

export type TodagiApp = ReturnType<typeof useTodagiApp>;
