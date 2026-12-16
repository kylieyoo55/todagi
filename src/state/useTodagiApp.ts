import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, type ScrollViewInstance, useWindowDimensions } from "react-native";
import { CHARACTERS, localizeCharacter } from "../../lib/characters";
import { t, type TranslationKey } from "../../lib/i18n";
import { classifySafetyMessage, SAFETY_REPLIES } from "../../lib/safety";
import { clearGuestBackup, getGuestId, readAppData, readGuestBackup, writeAppData, writeGuestBackup } from "../../lib/storage";
import { confirmCloudFriend, createCloudRelationship, getIsAdmin, loadCloudData, loadEditableCharacterContent, migrateGuestData, pauseCloudTrial, resumeCloudTrial, saveConsentToProfile, saveEditableCharacterContent, sendChatRequest, signInWithProvider, supabase, uploadCharacterPhoto } from "../../lib/supabase";
import { type AgeGroup, type AppData, type Character, DEFAULT_PREFERENCES, type Gender, type Message, type Relationship } from "../../lib/types";
import type { CharacterDraft, ModalName, ScreenName } from "./appTypes";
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
  const [characterDrafts, setCharacterDrafts] = useState<Record<string, CharacterDraft>>({});
  const [photoDrafts, setPhotoDrafts] = useState<Record<string, ImagePicker.ImagePickerAsset>>({});
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [savingCharacterId, setSavingCharacterId] = useState<string | null>(null);
  const [activeRelationshipId, setActiveRelationshipId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalName>(null);
  const [pendingRechatCharacter, setPendingRechatCharacter] = useState<Character | null>(null);
  const [pendingContinuationCharacterId, setPendingContinuationCharacterId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [tick, setTick] = useState(Date.now());
  const [authUser, setAuthUser] = useState<{ id: string; email?: string } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [consents, setConsents] = useState<boolean[]>([false, false, false, false]);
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
  const editingCharacter = characterCatalog.find(
    (character) => character.id === editingCharacterId,
  ) ?? null;
  const editingCharacterDraft = editingCharacter
    ? characterDrafts[editingCharacter.id] ?? {
        id: editingCharacter.id,
        name: editingCharacter.name,
        personality: editingCharacter.personality,
        bio: editingCharacter.bio,
        toneGuide: editingCharacter.toneGuide ?? "",
      }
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
                  photo: content.photoUrl ? { uri: content.photoUrl } : character.photo,
                }
              : character;
          }),
        );
      })
      .catch((error: unknown) => {
        if (active) setNotice(error instanceof Error ? error.message : text("error"));
      })
      .finally(() => {
        if (active) setCharacterRowsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    writeAppData(data).catch((error: unknown) => {
      setNotice(error instanceof Error ? error.message : text("error"));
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
        if (mounted) setNotice(error instanceof Error ? error.message : text("error"));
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
            setNotice(error instanceof Error ? error.message : text("error")),
          );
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
        if (active) setNotice(error instanceof Error ? error.message : text("error"));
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

  function updateCharacterDraft(
    character: Character,
    field: keyof Omit<CharacterDraft, "id">,
    value: string,
  ) {
    setCharacterDrafts((current) => {
      const existing = current[character.id] ?? {
        id: character.id,
        name: character.name,
        personality: character.personality,
        bio: character.bio,
        toneGuide: character.toneGuide ?? "",
      };
      return {
        ...current,
        [character.id]: { ...existing, [field]: value },
      };
    });
  }

  async function chooseCharacterPhoto(characterId: string) {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        setPhotoDrafts((current) => ({ ...current, [characterId]: result.assets[0] }));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : text("error");
      if (message.includes("friend_limit_reached")) {
        setModal(null);
        showFriendLimit();
      } else {
        setNotice(message);
      }
    }
  }

  async function saveCharacterDraft(character: Character) {
    const draft = characterDrafts[character.id] ?? {
      id: character.id,
      name: character.name,
      personality: character.personality,
      bio: character.bio,
      toneGuide: character.toneGuide ?? "",
    };
    if (!draft.name.trim()) {
      setNotice(text("enterFriendName"));
      return;
    }

    setSavingCharacterId(character.id);
    try {
      let photoUrl = character.photoUrl ?? null;
      const photoAsset = photoDrafts[character.id];
      if (photoAsset) {
        const response = await fetch(photoAsset.uri);
        if (!response.ok) throw new Error(text("photoReadFailed"));
        const bytes = await response.arrayBuffer();
        const supportedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        const contentType =
          photoAsset.mimeType && supportedTypes.includes(photoAsset.mimeType)
            ? photoAsset.mimeType
            : "image/jpeg";
        photoUrl = await uploadCharacterPhoto(character.id, bytes, contentType);
      }
      const saved = {
        ...draft,
        name: draft.name.trim(),
        personality: draft.personality.trim(),
        bio: draft.bio.trim(),
        toneGuide: draft.toneGuide.trim(),
        photoUrl,
      };
      await saveEditableCharacterContent(saved);
      setCharacterCatalog((current) =>
        current.map((item) =>
          item.id === character.id
            ? {
                ...item,
                ...saved,
                photo: photoUrl ? { uri: photoUrl } : item.photo,
              }
            : item,
        ),
      );
      setCharacterDrafts((current) => {
        const next = { ...current };
        delete next[character.id];
        return next;
      });
      setPhotoDrafts((current) => {
        const next = { ...current };
        delete next[character.id];
        return next;
      });
      setEditingCharacterId(null);
      setNotice(text("saved"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : text("error"));
    } finally {
      setSavingCharacterId(null);
    }
  }

  async function savePreferences() {
    try {
      await writeAppData(data);
      setNotice(text("saved"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : text("error"));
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
          setNotice(error instanceof Error ? error.message : text("error"));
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
      const message = error instanceof Error ? error.message : text("error");
      if (message.includes("friend_limit_reached")) {
        showFriendLimit();
      } else {
        setNotice(message);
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
            setNotice(error instanceof Error ? error.message : text("error")),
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
                setNotice(error.message);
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
            setNotice(error instanceof Error ? error.message : text("error")),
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
      const message = error instanceof Error ? error.message : text("error");
      if (message.includes("friend_limit_reached")) {
        showFriendLimit();
      } else {
        setNotice(message);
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
      if (error) throw error;
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        messages: relationship.messages.map((item) =>
          item.id === message.id ? { ...item, reported: true } : item,
        ),
      }));
      setNotice(text("reported"));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
      setModal(null);
    }
  }

  async function authenticate(provider: "google" | "apple") {
    if (!consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("agree"));
      return;
    }
    setBusy(true);
    try {
      const session = await signInWithProvider(provider);
      if (session?.user) {
        await saveConsentToProfile(consents);
        setAuthUser({ id: session.user.id, email: session.user.email });
        setIsAdmin(await getIsAdmin(session.user.id));
        if (!pendingContinuationCharacterId) setScreen("home");
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function authenticateEmail() {
    if (!supabase) {
      Alert.alert(text("error"), text("supabaseNotConfigured"));
      return;
    }
    if (!email.trim() || password.length < 8 || !consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("signUpCheck"));
      return;
    }
    setBusy(true);
    try {
      const result = isSignUp
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                consent_adult: consents[0],
                consent_ai_companion: consents[1],
                consent_data_processing: consents[2],
                consent_medical_limit: consents[3],
              },
            },
          })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (result.data.session?.user) {
        await saveConsentToProfile(consents);
        setAuthUser({
          id: result.data.session.user.id,
          email: result.data.session.user.email,
        });
        setIsAdmin(await getIsAdmin(result.data.session.user.id));
        if (!pendingContinuationCharacterId) setScreen("home");
      } else {
        setNotice(text("checkEmail"));
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!supabase || !email.trim()) {
      Alert.alert(text("error"), text("enterResetEmail"));
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) Alert.alert(text("error"), error.message);
    else setNotice(text("resetEmailSent"));
  }

  async function logOut() {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setNotice(error.message);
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
      setNotice(error instanceof Error ? error.message : text("error"));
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
        setNotice(error instanceof Error ? error.message : text("error"));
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
        if (error) throw error;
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
      setNotice(error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  return {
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
    characterDrafts,
    setCharacterDrafts,
    photoDrafts,
    setPhotoDrafts,
    editingCharacterId,
    setEditingCharacterId,
    savingCharacterId,
    setSavingCharacterId,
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
    email,
    setEmail,
    password,
    setPassword,
    isSignUp,
    setIsSignUp,
    consents,
    setConsents,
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
    editingCharacter,
    editingCharacterDraft,
    confirmedFriendCount,
    characters,
    elapsedSeconds,
    remainingSeconds,
    trialExpired,
    text,
    showFriendLimit,
    patchPreferences,
    updateCharacterDraft,
    chooseCharacterPhoto,
    saveCharacterDraft,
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
    authenticate,
    authenticateEmail,
    resetPassword,
    logOut,
    finishTrial,
  };
}

export type TodagiApp = ReturnType<typeof useTodagiApp>;
