import { onAuthStateChanged } from "firebase/auth";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, type ScrollViewInstance, useWindowDimensions } from "react-native";
import { CHARACTERS, localizeCharacter } from "../../lib/characters";
import { ENABLE_VOICE_FOR_ALL } from "../../lib/config";
import {
  auth,
  clearCloudMemory,
  cloudFunctionsConfigured,
  confirmCloudFriend,
  createCloudRelationship,
  createStripeCheckoutSession,
  createStripePortalSession,
  deleteCloudAccount,
  deleteCustomFriendCloud,
  endCloudRelationship,
  ensureConsentAfterLogin,
  firebaseConfigured,
  getIsAdmin,
  loadCloudData,
  loadCloudProfile,
  loadEditableCharacterContent,
  loadUserCustomFriends,
  loadUserSubscription,
  loadUserUsage,
  migrateGuestData,
  pauseCloudTrial,
  recordTurnUsageCloud,
  resumeCloudTrial,
  saveCustomFriendCloud,
  seedCharactersToCloud,
  sendChatRequest,
  signOutUser,
  submitCloudReport,
  syncAdminCloud,
  syncProfileDemographics,
  syncProfilePreferences,
  uploadCustomFriendPhoto,
} from "../../lib/firebase";
import { t, type TranslationKey } from "../../lib/i18n";
import {
  getPricingRegionForLanguage,
  getTierLimits,
  todayUtcDate,
} from "../../lib/pricing";
import { classifySafetyMessage, SAFETY_REPLIES } from "../../lib/safety";
import {
  clearGuestBackup,
  getGuestId,
  readAppData,
  readGuestBackup,
  readSessionState,
  writeAppData,
  writeGuestBackup,
  writeSessionState,
} from "../../lib/storage";
import {
  type AgeGroup,
  type AppData,
  type BillingInterval,
  type Character,
  DEFAULT_PREFERENCES,
  type Gender,
  type Message,
  type PricingRegion,
  type RegionPack,
  type Relationship,
  type SubscriptionState,
  type UsageState,
} from "../../lib/types";
import type { ModalName, ScreenName, UpgradeReason } from "./appTypes";
import { useAuth } from "./useAuth";
import { useCharacterEditor } from "./useCharacterEditor";
import { useConversationMemory } from "./useConversationMemory";
import { useVoice } from "./useVoice";

const BURST_DEBOUNCE_MS = 2500;
const REPLY_DELAY_MS = 4000;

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
  const [seedingCharacters, setSeedingCharacters] = useState(false);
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
  const showError = (error: unknown, key: TranslationKey = "error") => {
    console.error(error);
    setNotice(text(key));
  };
  const [busy, setBusy] = useState(false);
  const [typingRelationshipId, setTypingRelationshipId] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const draftRef = useRef("");
  const activeRelationshipIdRef = useRef<string | null>(null);
  const lastTypedAtRef = useRef(0);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const pendingBurstRef = useRef<{
    relationshipId: string;
    character: Character;
    messageIds: string[];
    contents: string[];
    lastSentAt: number;
  } | null>(null);
  const [draft, setDraft] = useState("");
  draftRef.current = draft;
  activeRelationshipIdRef.current = activeRelationshipId;
  const [tick, setTick] = useState(Date.now());
  const [authUser, setAuthUser] = useState<{ id: string; email?: string | null } | null>(null);
  const [authChecked, setAuthChecked] = useState(!auth);
  const [isAdmin, setIsAdmin] = useState(false);
  const returnScreenRef = useRef<ScreenName>("home");
  const [reportReason, setReportReason] = useState<TranslationKey>("inappropriate");
  const [reportMessageId, setReportMessageId] = useState<string | null>(null);
  const [guestId, setGuestId] = useState("");
  const [subscription, setSubscription] = useState<SubscriptionState>({
    tier: "free",
    status: "free",
    pricingRegion: "tier1_usd",
    interval: null,
    currentPeriodEndMs: null,
    cancelAtPeriodEnd: false,
    hasStripeCustomer: false,
  });
  const [usage, setUsage] = useState<UsageState>({
    dailyTurnCount: 0,
    dailyTtsChars: 0,
    lastResetDate: todayUtcDate(),
  });
  const [customFriends, setCustomFriends] = useState<Character[]>([]);
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason | null>(null);
  const [customFriendModalOpen, setCustomFriendModalOpen] = useState(false);
  const [editingCustomFriend, setEditingCustomFriend] = useState<Character | null>(null);
  const [savingCustomFriend, setSavingCustomFriend] = useState(false);
  const [adminStats, setAdminStats] = useState<{
    characterCount: number;
    reportCount: number;
    activePro: number;
    activePlus: number;
    memberStats?: {
      totalProfiles: number;
      ageCounts: { teen: number; twenties: number; forties: number; unset: number };
      genderCounts: { female: number; male: number; unset: number };
    };
  } | null>(null);
  const [syncingAdmin, setSyncingAdmin] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [gateStep, setGateStep] = useState<0 | 1 | 2>(0);

  const lang = data.preferences.language;
  const chatLang = data.preferences.chatLanguage;
  const pricingRegion = getPricingRegionForLanguage(lang);
  const tierLimits = getTierLimits(subscription.tier, pricingRegion, isAdmin);
  const canUseVoice = isAdmin || ENABLE_VOICE_FOR_ALL || tierLimits.ttsDailyCharLimit > 0;
  const activeUsage: UsageState =
    usage.lastResetDate === todayUtcDate()
      ? usage
      : { dailyTurnCount: 0, dailyTtsChars: 0, lastResetDate: todayUtcDate() };

  const activeRelationship =
    data.relationships.find((relationship) => relationship.id === activeRelationshipId) ?? null;

  const displayCharacterCatalog = useMemo(
    () => [
      ...characterCatalog.map((character) => localizeCharacter(character, lang)),
      ...customFriends,
    ],
    [characterCatalog, customFriends, lang],
  );
  const activeCharacter = activeRelationship
    ? displayCharacterCatalog.find((character) => character.id === activeRelationship.characterId) ?? null
    : null;
  const confirmedFriendCount = data.relationships.filter(
    (relationship) => relationship.status === "confirmed",
  ).length;

  const characters = useMemo(() => {
    const publicCatalog = displayCharacterCatalog.filter((c) => !c.adminOnly && !c.isCustom);
    const region = data.preferences.regionFilter;
    const genderPref = data.preferences.gender;
    const agePref = data.preferences.ageGroup;
    return publicCatalog.filter((c) => {
      const matchRegion = region === "all" || c.regionPack === region;
      const matchGender = genderPref === "any" || c.gender === genderPref;
      const matchAge = agePref === "any" || c.ageGroup === agePref;
      return matchRegion && matchGender && matchAge;
    });
  }, [
    displayCharacterCatalog,
    data.preferences.ageGroup,
    data.preferences.gender,
    data.preferences.regionFilter,
  ]);

  const petCharacters = useMemo(
    () => (isAdmin && lang === "ko" ? displayCharacterCatalog.filter((c) => c.isPet) : []),
    [displayCharacterCatalog, isAdmin, lang],
  );

  useEffect(() => {
    if (screen !== "auth") {
      returnScreenRef.current = screen;
    }
  }, [screen]);

  useEffect(() => {
    if (!ready || screen === "auth") return;
    void writeSessionState({ screen, activeRelationshipId });
  }, [ready, screen, activeRelationshipId]);

  useEffect(() => {
    if (!authChecked) return;
    if (screen === "pet" && (!isAdmin || lang !== "ko")) {
      setScreen("home");
    }
  }, [authChecked, isAdmin, lang, screen]);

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

  const authHooks = useAuth({
    text,
    setBusy,
    setNotice,
    setAuthUser,
    setIsAdmin,
    pendingContinuationCharacterId,
    onAuthSuccess: () => {
      patchPreferences({ gateDone: true });
      const target = returnScreenRef.current;
      if (target === "chat" && !activeRelationshipId) {
        setScreen("home");
      } else {
        setScreen(target === "auth" ? "home" : target);
      }
    },
  });
  const characterEditor = useCharacterEditor({
    characterCatalog,
    setCharacterCatalog,
    text,
    setNotice,
  });

  const isReplying =
    typingRelationshipId !== null && typingRelationshipId === activeRelationshipId;

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) {
        clearTimeout(burstTimerRef.current);
        burstTimerRef.current = null;
      }
    };
  }, []);

  const {
    recordingVoice,
    transcribingVoice,
    speakingMessageId,
    toggleVoiceInput,
    speakReply,
    stopSpeaking,
  } = useVoice({
    screen,
    canUseVoice,
    isAdmin,
    ttsDailyCharLimit: tierLimits.ttsDailyCharLimit,
    dailyTtsChars: activeUsage.dailyTtsChars,
    chatLang,
    text,
    setNotice,
    setDraft,
    canStartRecording: () => !trialExpired,
    onRequireUpgrade: () => openUpgrade("tts"),
    onTtsUsageUpdate: (nextCharsUsed) => {
      const today = todayUtcDate();
      setUsage((current) => ({
        dailyTurnCount: current.lastResetDate === today ? current.dailyTurnCount : 0,
        dailyTtsChars: nextCharsUsed,
        lastResetDate: today,
      }));
    },
  });

  useConversationMemory({
    data,
    chatLang,
    guestId,
    longTermMemory: tierLimits.longTermMemory,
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
    const validScreens: ScreenName[] = [
      "home",
      "chat",
      "friends",
      "pet",
      "pricing",
      "settings",
      "guidelines",
      "admin",
    ];
    Promise.all([readAppData(), getGuestId(), readSessionState()])
      .then(([saved, id, session]) => {
        if (!active) return;
        if (saved) {
          setData(saved);
          if (saved.usage && saved.usage.lastResetDate === todayUtcDate()) {
            setUsage(saved.usage);
          }
        }
        if (saved && session) {
          const matchedRel =
            session.activeRelationshipId &&
            saved.relationships.some((r) => r.id === session.activeRelationshipId)
              ? session.activeRelationshipId
              : null;
          if (matchedRel) {
            setActiveRelationshipId(matchedRel);
          }
          if (validScreens.includes(session.screen as ScreenName)) {
            if (session.screen === "chat" && !matchedRel) {
              setScreen("home");
            } else {
              setScreen(session.screen as ScreenName);
            }
          }
        }
        setGuestId(id);
        setReady(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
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
    if (!firebaseConfigured) {
      setCharacterRowsLoaded(true);
      return () => {
        active = false;
      };
    }

    loadEditableCharacterContent(isAdmin)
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
                  ageGroup: content.ageGroup ?? character.ageGroup,
                  regionPack: content.regionPack ?? character.regionPack,
                  voice: content.voiceId ?? `${content.gender}-${content.ageGroup ?? character.ageGroup}`,
                  photo: content.photoUrl ? { uri: content.photoUrl } : character.photo,
                }
              : character;
          }),
        );
      })
      .catch((error: unknown) => {
        if (active) console.warn("Could not load Firestore characters:", error);
      })
      .finally(() => {
        if (active) setCharacterRowsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [isAdmin]);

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
    if (!auth) {
      setAuthChecked(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user ? { id: user.uid, email: user.email } : null);
      if (!user) {
        setIsAdmin(false);
        setAuthChecked(true);
        return;
      }
      // Returning signed-in users should never be bounced back to initial onboarding.
      setData((current) =>
        current.preferences.gateDone
          ? current
          : { ...current, preferences: { ...current.preferences, gateDone: true } },
      );
      void getIsAdmin(user)
        .then((admin) => setIsAdmin(admin))
        .catch((error: unknown) => showError(error))
        .finally(() => setAuthChecked(true));
      void ensureConsentAfterLogin(user.uid)
        .then((hasConsent) => {
          if (!hasConsent) setScreen("auth");
        })
        .catch((error: unknown) => showError(error));
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready || !authUser || !firebaseConfigured) return;
    let active = true;
    const sync = async () => {
      try {
        const [initialCloud, profile, cloudSub, cloudUsage, cloudCustomFriends] = await Promise.all([
          loadCloudData(authUser.id),
          loadCloudProfile(authUser.id),
          loadUserSubscription(authUser.id),
          loadUserUsage(authUser.id),
          loadUserCustomFriends(authUser.id),
        ]);
        if (active) {
          setSubscription(cloudSub);
          setUsage(cloudUsage);
          setCustomFriends(cloudCustomFriends);
        }
        let cloud = initialCloud;
        const hasUnclaimedGuestData =
          data.ownerUserId === null &&
          (data.relationships.length > 0 || data.pastCharacterIds.length > 0);
        if (cloudFunctionsConfigured && hasUnclaimedGuestData && cloud.relationships.length === 0) {
          await writeGuestBackup(data);
          try {
            await migrateGuestData({
              guestId,
              relationships: data.relationships.map((r) => ({
                characterId: r.characterId,
                status:
                  r.characterId === pendingContinuationCharacterId ? "confirmed" : r.status,
                startedAt: r.startedAt,
                trialSecondsUsed: r.trialSecondsUsed ?? 0,
                trialActiveSince: r.trialActiveSince ?? null,
                memory: r.memory,
                messages: r.messages.map((m) => ({
                  role: m.role,
                  content: m.content,
                  hint: m.hint,
                  createdAt: m.createdAt,
                })),
              })),
              pastCharacterIds: data.pastCharacterIds,
            });
            await clearGuestBackup();
            cloud = await loadCloudData(authUser.id);
          } catch (migrationError) {
            setNotice(
              migrationError instanceof Error ? migrationError.message : text("guestKeptLocally"),
            );
          }
        } else if (
          cloudFunctionsConfigured &&
          hasUnclaimedGuestData &&
          cloud.relationships.length > 0
        ) {
          await writeGuestBackup(data);
          if (pendingContinuationCharacterId) {
            const existing = cloud.relationships.find(
              (r) => r.characterId === pendingContinuationCharacterId,
            );
            if (existing?.status === "trial") {
              await confirmCloudFriend(existing.id);
              cloud = await loadCloudData(authUser.id);
            } else if (!existing) {
              setNotice(text("trialKeptLocally"));
            }
          } else {
            setNotice(text("guestKeptLocally"));
          }
        }
        if (!active) return;
        setData((current) => {
          const cloudByChar = new Set(cloud.relationships.map((r) => r.characterId));
          const keptLocal = current.relationships.filter(
            (r) => !cloudByChar.has(r.characterId),
          );
          return {
            ...current,
            ownerUserId: authUser.id,
            preferences: {
              ...current.preferences,
              gateDone: true,
              ...(profile?.nickname && !current.preferences.nickname
                ? { nickname: profile.nickname }
                : {}),
              ...(profile?.uiLocale && !current.preferences.gateDone
                ? { language: profile.uiLocale }
                : {}),
              ...(profile?.preferredChatLang && !current.preferences.gateDone
                ? { chatLanguage: profile.preferredChatLang }
                : {}),
              ...(typeof profile?.showTranslationHint === "boolean" && !current.preferences.gateDone
                ? { showTranslationHint: profile.showTranslationHint }
                : {}),
              ...(typeof profile?.autoVoice === "boolean" && !current.preferences.gateDone
                ? { autoVoice: profile.autoVoice }
                : {}),
              ...(profile?.userAgeGroup && !current.preferences.myAge
                ? { myAge: profile.userAgeGroup }
                : {}),
              ...(profile?.userGender && !current.preferences.myGender
                ? { myGender: profile.userGender }
                : {}),
            },
            relationships: [...cloud.relationships, ...keptLocal],
            pastCharacterIds: Array.from(
              new Set([...current.pastCharacterIds, ...cloud.pastCharacterIds]),
            ),
          };
        });
        const localPrefs = dataRef.current.preferences;
        if (
          localPrefs.myAge &&
          localPrefs.myGender &&
          (!profile?.userAgeGroup || !profile?.userGender)
        ) {
          void syncProfileDemographics({
            userAgeGroup: localPrefs.myAge,
            userGender: localPrefs.myGender,
          }).catch(() => undefined);
        }
        if (pendingContinuationCharacterId) {
          const continuation = cloud.relationships.find(
            (r) =>
              r.characterId === pendingContinuationCharacterId && r.status === "confirmed",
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
        if (active) console.warn("Cloud sync error:", error);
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
  }, [activeRelationship?.messages.length, isReplying, screen]);

  useEffect(() => {
    if (
      screen !== "chat" ||
      !activeRelationship ||
      activeRelationship.status !== "trial" ||
      !trialExpired
    ) return;
    setModal("trial");
  }, [activeRelationship?.id, activeRelationship?.status, screen, trialExpired]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get("checkout");
    if (!checkout) return;
    if (checkout === "success") {
      setNotice(text("checkoutSuccess"));
      if (authUser && firebaseConfigured) {
        void loadUserSubscription(authUser.id).then((sub) => setSubscription(sub));
      }
      setScreen("pricing");
    } else if (checkout === "cancel") {
      setNotice(text("checkoutCancelled"));
      setScreen("pricing");
    }
    params.delete("checkout");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id]);

  function openUpgrade(reason: UpgradeReason) {
    setUpgradeReason(reason);
    setModal("upgrade");
  }

  async function startCheckout(
    tier: "pro" | "plus",
    interval: BillingInterval,
    region: PricingRegion,
  ) {
    if (!authUser || !firebaseConfigured) {
      setNotice(text("loginRequiredForPlan"));
      setScreen("auth");
      return;
    }
    setBillingBusy(true);
    try {
      const url = await createStripeCheckoutSession({ tier, interval, pricingRegion: region });
      if (typeof window !== "undefined") {
        window.location.href = url;
      }
    } catch (error) {
      showError(error);
    } finally {
      setBillingBusy(false);
    }
  }

  async function openBillingPortal() {
    if (!authUser || !firebaseConfigured) return;
    setBillingBusy(true);
    try {
      const url = await createStripePortalSession();
      if (typeof window !== "undefined") {
        window.location.href = url;
      }
    } catch (error) {
      showError(error);
    } finally {
      setBillingBusy(false);
    }
  }

  function openCreateCustomFriend() {
    setEditingCustomFriend(null);
    setCustomFriendModalOpen(true);
  }

  function openEditCustomFriend(friend: Character) {
    setEditingCustomFriend(friend);
    setCustomFriendModalOpen(true);
  }

  async function saveCustomFriend(
    draftInput: {
      id?: string;
      name: string;
      personality: string;
      bio: string;
      toneGuide: string;
      gender: Gender;
      ageGroup: AgeGroup;
      regionPack: RegionPack;
      photoUrl?: string | null;
    },
    photoFile?: { uri: string; mimeType: string } | null,
  ) {
    if (!authUser || !firebaseConfigured) {
      setCustomFriendModalOpen(false);
      setNotice(text("loginRequiredForPlan"));
      setScreen("auth");
      return;
    }
    if (!isAdmin && tierLimits.customCharacterLimit <= 0) {
      setCustomFriendModalOpen(false);
      openUpgrade("custom_friend");
      return;
    }
    if (
      !draftInput.id &&
      !isAdmin &&
      customFriends.length >= tierLimits.customCharacterLimit
    ) {
      setCustomFriendModalOpen(false);
      setNotice(text("customFriendLimitReached"));
      openUpgrade("custom_friend");
      return;
    }
    setSavingCustomFriend(true);
    try {
      let photoUrl = draftInput.photoUrl ?? null;
      if (photoFile) {
        const res = await fetch(photoFile.uri);
        const buf = await res.arrayBuffer();
        const uploadTargetId = draftInput.id ?? `draft-${Date.now()}`;
        photoUrl = await uploadCustomFriendPhoto(
          authUser.id,
          uploadTargetId,
          buf,
          photoFile.mimeType || "image/jpeg",
        );
      }
      const saved = await saveCustomFriendCloud({
        ...draftInput,
        photoUrl,
      });
      const asChar: Character = {
        id: saved.id,
        name: saved.name,
        personality: saved.personality,
        bio: saved.bio,
        toneGuide: saved.toneGuide,
        gender: saved.gender,
        ageGroup: saved.ageGroup,
        regionPack: saved.regionPack,
        photoUrl: saved.photoUrl,
        voice: saved.voiceId,
        photo: saved.photoUrl ? { uri: saved.photoUrl } : require("../../assets/logo-mark.png"),
        isCustom: true,
        ownerUserId: authUser.id,
        editCountThisMonth: saved.editCountThisMonth,
        editMonthKey: saved.editMonthKey,
        createdAt: saved.createdAt,
      };
      setCustomFriends((current) => [
        asChar,
        ...current.filter((item) => item.id !== asChar.id),
      ]);
      setCustomFriendModalOpen(false);
      setEditingCustomFriend(null);
      setNotice(text("customFriendSaved"));
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (msg.includes("custom_friend_upgrade_required") || msg.includes("custom_friend_limit_reached")) {
        setCustomFriendModalOpen(false);
        openUpgrade("custom_friend");
      } else if (msg.includes("custom_friend_edit_limit_reached")) {
        setNotice(text("customFriendEditLimitBody"));
      } else {
        showError(error);
      }
    } finally {
      setSavingCustomFriend(false);
    }
  }

  async function deleteCustomFriend(friendId: string) {
    if (!authUser || !firebaseConfigured) return;
    try {
      await deleteCustomFriendCloud(friendId);
      setCustomFriends((current) => current.filter((item) => item.id !== friendId));
      setCustomFriendModalOpen(false);
      setEditingCustomFriend(null);
      setNotice(text("customFriendDeleted"));
    } catch (error) {
      showError(error);
    }
  }

  async function runAdminSync() {
    if (!isAdmin || !firebaseConfigured || syncingAdmin) return;
    setSyncingAdmin(true);
    try {
      const result = await syncAdminCloud();
      setAdminStats(result.stats);
      setNotice(text("adminSyncDone"));
    } catch (error) {
      showError(error);
    } finally {
      setSyncingAdmin(false);
    }
  }

  function patchPreferences(patch: Partial<AppData["preferences"]>) {
    setData((current) => {
      const nextPrefs = { ...current.preferences, ...patch };
      if (
        patch.gateDone === true &&
        authUser &&
        firebaseConfigured &&
        nextPrefs.myAge &&
        nextPrefs.myGender
      ) {
        void syncProfileDemographics({
          userAgeGroup: nextPrefs.myAge,
          userGender: nextPrefs.myGender,
        }).catch(() => undefined);
      }
      return {
        ...current,
        preferences: nextPrefs,
      };
    });
  }

  async function savePreferences() {
    try {
      await writeAppData(data);
      if (authUser && firebaseConfigured) {
        await syncProfilePreferences({
          nickname: data.preferences.nickname,
          uiLocale: data.preferences.language,
          preferredChatLang: data.preferences.chatLanguage,
          showTranslationHint: data.preferences.showTranslationHint,
          autoVoice: data.preferences.autoVoice,
          userAgeGroup: data.preferences.myAge,
          userGender: data.preferences.myGender,
        });
      }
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

  function clearMemory(relationshipId: string) {
    updateRelationship(relationshipId, (item) => ({ ...item, memory: "" }));
    if (authUser && firebaseConfigured) {
      void clearCloudMemory(relationshipId).catch((error: unknown) => showError(error));
    }
  }

  async function startFriend(character: Character, confirmedRechat = false) {
    if (character.adminOnly && !isAdmin) return;
    const existing = data.relationships.find(
      (relationship) => relationship.characterId === character.id,
    );
    if (existing?.status === "confirmed") {
      setActiveRelationshipId(existing.id);
      setScreen("chat");
      return;
    }
    if (!isAdmin && confirmedFriendCount >= tierLimits.maxActiveFriends) {
      showFriendLimit();
      return;
    }
    if (existing) {
      if (existing.status === "trial" && !isAdmin) {
        setBusy(true);
        try {
          const resumedAt =
            authUser && cloudFunctionsConfigured
              ? await resumeCloudTrial(existing.id).catch(() => Date.now())
              : Date.now();
          updateRelationship(existing.id, (relationship) => ({
            ...relationship,
            trialSecondsUsed:
              relationship.trialSecondsUsed ??
              Math.max(0, Math.floor((Date.now() - relationship.startedAt) / 1000)),
            trialActiveSince: resumedAt,
          }));
        } finally {
          setBusy(false);
        }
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
    const rawCharacter =
      characterCatalog.find((item) => item.id === character.id) ??
      customFriends.find((item) => item.id === character.id) ??
      character;
    const effectiveChatLang = rawCharacter.isPet ? "ko" : chatLang;
    const greetingInChatLang = localizeCharacter(rawCharacter, effectiveChatLang).bio;

    const createLocalRelationship = (): Relationship => {
      const id = `local-${Date.now()}-${character.id}`;
      const now = Date.now();
      return {
        id,
        characterId: character.id,
        status: "trial",
        startedAt: now,
        trialSecondsUsed: 0,
        trialActiveSince: now,
        messages: [
          {
            id: `${id}-intro`,
            role: "assistant",
            content: greetingInChatLang,
            createdAt: now,
          },
        ],
        memory: "",
      };
    };

    let relationship: Relationship;
    setBusy(true);
    try {
      if (authUser && cloudFunctionsConfigured) {
        try {
          const cloud = await createCloudRelationship(
            character.id,
            effectiveChatLang,
            greetingInChatLang,
          );
          if (cloud?.relationship?.id) {
            relationship = {
              id: cloud.relationship.id,
              characterId: cloud.relationship.characterId,
              status: cloud.relationship.status,
              startedAt: cloud.relationship.startedAtMs,
              trialSecondsUsed: cloud.relationship.trialSecondsUsed,
              trialActiveSince: cloud.relationship.trialActiveSinceMs,
              messages: cloud.messages.map((message) => ({
                id: message.id,
                role: message.role,
                content: message.content,
                hint: message.hint,
                createdAt: message.createdAtMs,
              })),
              memory: cloud.relationship.memoryNote,
            };
          } else {
            relationship = createLocalRelationship();
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (message.includes("friend_limit_reached")) {
            showFriendLimit();
            return;
          }
          console.warn("Cloud startChat failed, falling back to local chat:", error);
          relationship = createLocalRelationship();
        }
      } else {
        relationship = createLocalRelationship();
      }
    } finally {
      setBusy(false);
    }
    setData((current) => ({
      ...current,
      relationships: [
        ...current.relationships.filter(
          (r) => r.id !== relationship.id && r.characterId !== relationship.characterId,
        ),
        relationship,
      ],
    }));
    setActiveRelationshipId(relationship.id);
    setScreen("chat");
    setModal(null);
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
      if (authUser && cloudFunctionsConfigured && estimatedSecondsUsed < 600) {
        void pauseCloudTrial(activeRelationship.id)
          .then((secondsUsed) =>
            updateRelationship(activeRelationship.id, (relationship) => ({
              ...relationship,
              trialSecondsUsed: secondsUsed,
              trialActiveSince: null,
            })),
          )
          .catch((error: unknown) => showError(error));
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
          onPress: () =>
            void (async () => {
              if (authUser && cloudFunctionsConfigured && !relationship.id.startsWith("local-")) {
                await endCloudRelationship(relationship.id);
              }
              cancelPendingBurstFor(relationship.id);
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
            })().catch((error: unknown) => showError(error)),
        },
      ],
      { cancelable: true },
    );
  }

  function cancelPendingBurstFor(relationshipId: string) {
    if (pendingBurstRef.current?.relationshipId === relationshipId) {
      requestSeqRef.current += 1;
      if (burstTimerRef.current) {
        clearTimeout(burstTimerRef.current);
        burstTimerRef.current = null;
      }
      pendingBurstRef.current = null;
      setTypingRelationshipId(null);
    }
  }

  function addLocalMessage(relationshipId: string, entries: Message[]) {
    updateRelationship(relationshipId, (relationship) => ({
      ...relationship,
      messages: [...relationship.messages, ...entries],
    }));
  }

  function updateDraft(value: string) {
    const next = value.slice(0, 1000);
    setDraft(next);
    draftRef.current = next;
    lastTypedAtRef.current = Date.now();
    if (
      next.trim().length > 0 &&
      pendingBurstRef.current &&
      pendingBurstRef.current.relationshipId === activeRelationshipIdRef.current &&
      burstTimerRef.current
    ) {
      const seq = requestSeqRef.current;
      clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => {
        burstTimerRef.current = null;
        void flushBurst(seq);
      }, BURST_DEBOUNCE_MS);
    }
  }

  async function flushBurst(seq: number) {
    if (requestSeqRef.current !== seq) return;
    const burst = pendingBurstRef.current;
    if (!burst) return;
    if (
      draftRef.current.trim().length > 0 &&
      burst.relationshipId === activeRelationshipIdRef.current &&
      Date.now() - lastTypedAtRef.current < 8000
    ) {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => {
        burstTimerRef.current = null;
        void flushBurst(seq);
      }, BURST_DEBOUNCE_MS);
      return;
    }
    const { relationshipId, character, messageIds, contents, lastSentAt } = burst;
    const combinedContent = contents.join("\n").slice(0, 1000);
    const idSet = new Set(messageIds);
    const currentRel = dataRef.current.relationships.find((r) => r.id === relationshipId);
    const historyBeforeBurst = (currentRel?.messages ?? [])
      .filter((message) => !idSet.has(message.id))
      .map((message) => ({
        role: message.role,
        content: message.content,
      }));
    const memory = currentRel?.memory ?? "";
    const effectiveChatLang = character.isPet ? "ko" : chatLang;
    const safety = classifySafetyMessage(combinedContent);

    setTypingRelationshipId(relationshipId);

    const addReply = (reply: string, hint?: string) => {
      const replyId = `m-${Date.now()}-a`;
      addLocalMessage(relationshipId, [
        { id: replyId, role: "assistant", content: reply, hint, createdAt: Date.now() },
      ]);
      return replyId;
    };

    try {
      let reply: string;
      let hint: string | undefined;
      if (safety === "crisis" || safety === "sexual" || safety === "harmful") {
        reply = SAFETY_REPLIES[effectiveChatLang][safety];
      } else {
        const rawChar =
          characterCatalog.find((item) => item.id === character.id) ??
          customFriends.find((item) => item.id === character.id) ??
          character;
        const result = await sendChatRequest({
          relationshipId,
          characterId: character.id,
          character: {
            id: rawChar.id,
            name: rawChar.name,
            personality: rawChar.personality,
            bio: rawChar.bio,
            toneGuide: rawChar.toneGuide,
            gender: rawChar.gender,
            ageGroup: rawChar.ageGroup,
            regionPack: rawChar.regionPack,
            appearance: rawChar.appearance,
            translations: rawChar.translations,
            isPet: rawChar.isPet,
            adminOnly: rawChar.adminOnly,
          },
          content: combinedContent,
          guestId,
          nickname: dataRef.current.preferences.nickname,
          language: effectiveChatLang,
          uiLocale: lang,
          showTranslationHint:
            !character.isPet &&
            dataRef.current.preferences.showTranslationHint &&
            effectiveChatLang !== lang,
          memory: tierLimits.longTermMemory ? memory : "",
          history: historyBeforeBurst,
          tier: isAdmin ? "plus" : subscription.tier,
          longTermMemory: tierLimits.longTermMemory,
          userAgeGroup: dataRef.current.preferences.myAge,
          userGender: dataRef.current.preferences.myGender,
        });
        reply = result.reply;
        hint = result.hint;
      }

      const remainingMs = Math.max(0, REPLY_DELAY_MS - (Date.now() - lastSentAt));
      if (remainingMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingMs));
      }
      if (requestSeqRef.current !== seq) return;

      pendingBurstRef.current = null;
      setTypingRelationshipId(null);
      const replyId = addReply(reply, hint);
      // Strict cost defense: auto-play TTS is strictly admin-only; regular users tap speaker (on-demand).
      if (isAdmin && dataRef.current.preferences.autoVoice) {
        void speakReply(replyId, reply, character);
      }
    } catch (error) {
      if (requestSeqRef.current !== seq) return;
      pendingBurstRef.current = null;
      setTypingRelationshipId(null);
      const message = error instanceof Error ? error.message : "";
      if (message.includes("friend_limit_reached")) {
        showFriendLimit();
      } else {
        showError(error, "chatUnavailable");
      }
    }
  }

  function sendMessage() {
    if (!activeRelationship || !activeCharacter || recordingVoice || transcribingVoice) return;
    const content = draft.trim();
    if (!content || content.length > 1000) return;
    setScreen("chat");
    if (trialExpired) {
      setModal("trial");
      return;
    }

    const today = todayUtcDate();
    const currentTurns = usage.lastResetDate === today ? usage.dailyTurnCount : 0;
    if (!isAdmin && currentTurns >= tierLimits.dailyTurnLimit) {
      openUpgrade("turns");
      return;
    }
    const nextUsage: UsageState = {
      dailyTurnCount: currentTurns + 1,
      dailyTtsChars: usage.lastResetDate === today ? usage.dailyTtsChars : 0,
      lastResetDate: today,
    };
    setUsage(nextUsage);
    setData((current) => ({ ...current, usage: nextUsage }));
    if (authUser && cloudFunctionsConfigured && !isAdmin) {
      void recordTurnUsageCloud()
        .then((res) => {
          setUsage((curr) => ({
            dailyTurnCount: res.dailyTurnCount,
            dailyTtsChars: curr.lastResetDate === res.lastResetDate ? curr.dailyTtsChars : 0,
            lastResetDate: res.lastResetDate,
          }));
        })
        .catch(() => undefined);
    }

    const relationshipId = activeRelationship.id;
    const character = activeCharacter;
    const sentAt = Date.now();
    const userMessageId = `m-${sentAt}-${Math.random().toString(36).slice(2, 6)}`;
    setDraft("");
    addLocalMessage(relationshipId, [
      { id: userMessageId, role: "user", content, createdAt: sentAt },
    ]);

    if (pendingBurstRef.current && pendingBurstRef.current.relationshipId === relationshipId) {
      pendingBurstRef.current.messageIds.push(userMessageId);
      pendingBurstRef.current.contents.push(content);
      pendingBurstRef.current.lastSentAt = sentAt;
    } else {
      pendingBurstRef.current = {
        relationshipId,
        character,
        messageIds: [userMessageId],
        contents: [content],
        lastSentAt: sentAt,
      };
    }

    const seq = ++requestSeqRef.current;
    if (burstTimerRef.current) {
      clearTimeout(burstTimerRef.current);
      burstTimerRef.current = null;
    }
    setTypingRelationshipId(null);
    burstTimerRef.current = setTimeout(() => {
      burstTimerRef.current = null;
      void flushBurst(seq);
    }, BURST_DEBOUNCE_MS);
  }

  async function submitReport(message: Message) {
    if (!activeRelationship || !activeCharacter) return;
    if (!cloudFunctionsConfigured) {
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        messages: relationship.messages.map((item) =>
          item.id === message.id ? { ...item, reported: true } : item,
        ),
      }));
      setNotice(text("reported"));
      setModal(null);
      return;
    }
    setBusy(true);
    try {
      await submitCloudReport({
        relationshipId: activeRelationship.id,
        characterId: activeCharacter.id,
        messageId: message.id,
        content: message.content,
        reason: reportReason,
        guestId,
      });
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
    try {
      await signOutUser();
    } catch (error) {
      showError(error);
      return;
    }
    setAuthUser(null);
    setIsAdmin(false);
    setCustomFriends([]);
    setSubscription({
      tier: "free",
      status: "free",
      pricingRegion: "tier1_usd",
      interval: null,
      currentPeriodEndMs: null,
      cancelAtPeriodEnd: false,
      hasStripeCustomer: false,
    });
    setUsage({ dailyTurnCount: 0, dailyTtsChars: 0, lastResetDate: todayUtcDate() });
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

  function deleteAccount() {
    Alert.alert(text("deleteAccount"), text("deleteAccountBody"), [
      { text: text("close"), style: "cancel" },
      {
        text: text("deleteAccountConfirm"),
        style: "destructive",
        onPress: () =>
          void (async () => {
            setBusy(true);
            try {
              if (cloudFunctionsConfigured) {
                await deleteCloudAccount();
              } else {
                await signOutUser();
              }
              setAuthUser(null);
              setIsAdmin(false);
              setData({
                ownerUserId: null,
                preferences: DEFAULT_PREFERENCES,
                relationships: [],
                pastCharacterIds: [],
              });
              setActiveRelationshipId(null);
              setScreen("home");
            } catch (error) {
              showError(error);
            } finally {
              setBusy(false);
            }
          })(),
      },
    ]);
  }

  async function seedCharacters() {
    if (!isAdmin || !firebaseConfigured || seedingCharacters) return;
    setSeedingCharacters(true);
    try {
      const missing = characterCatalog.filter((c) => !characterRowIds.includes(c.id));
      const toSeed = missing.length > 0 ? missing : characterCatalog;
      const count = await seedCharactersToCloud(toSeed);
      setCharacterRowIds((current) =>
        Array.from(new Set([...current, ...toSeed.map((c) => c.id)])),
      );
      setNotice(`${count}명 등록 완료`);
    } catch (error) {
      showError(error);
    } finally {
      setSeedingCharacters(false);
    }
  }

  async function finishTrial(keepTalking: boolean) {
    if (!activeRelationship || busy) return;
    if (keepTalking) {
      if (!isAdmin && confirmedFriendCount >= tierLimits.maxActiveFriends) {
        setModal(null);
        showFriendLimit();
        return;
      }
      if (!authUser || !firebaseConfigured) {
        setPendingContinuationCharacterId(activeRelationship.characterId);
        setModal(null);
        setScreen("auth");
        return;
      }
      if (authUser && cloudFunctionsConfigured && !activeRelationship.id.startsWith("local-")) {
        setBusy(true);
        try {
          await confirmCloudFriend(activeRelationship.id);
        } catch (error) {
          showError(error);
          setBusy(false);
          return;
        } finally {
          setBusy(false);
        }
      }
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        status: "confirmed",
        trialActiveSince: null,
      }));
      setModal(null);
      return;
    }

    setBusy(true);
    try {
      if (authUser && cloudFunctionsConfigured && !activeRelationship.id.startsWith("local-")) {
        await endCloudRelationship(activeRelationship.id);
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
    ...authHooks,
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
    seedingCharacters,
    seedCharacters,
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
    isReplying,
    recordingVoice,
    transcribingVoice,
    draft,
    setDraft,
    updateDraft,
    tick,
    setTick,
    authUser,
    setAuthUser,
    isAdmin,
    canUseVoice,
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
    chatLang,
    activeRelationship,
    activeCharacter,
    confirmedFriendCount,
    characters,
    petCharacters,
    customFriends,
    subscription,
    usage: activeUsage,
    pricingRegion,
    tierLimits,
    upgradeReason,
    setUpgradeReason,
    openUpgrade,
    startCheckout,
    openBillingPortal,
    billingBusy,
    customFriendModalOpen,
    setCustomFriendModalOpen,
    editingCustomFriend,
    savingCustomFriend,
    openCreateCustomFriend,
    openEditCustomFriend,
    saveCustomFriend,
    deleteCustomFriend,
    adminStats,
    syncingAdmin,
    runAdminSync,
    elapsedSeconds,
    remainingSeconds,
    trialExpired,
    text,
    showFriendLimit,
    patchPreferences,
    savePreferences,
    updateRelationship,
    clearMemory,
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
    deleteAccount,
    finishTrial,
  };
}

export type TodagiApp = ReturnType<typeof useTodagiApp>;
