import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from "react-native";
import { useEffect, useMemo, useRef, useState } from "react";

import { CHARACTERS, getCharacter } from "./lib/characters";
import { t, type TranslationKey } from "./lib/i18n";
import { classifySafetyMessage, CRISIS_RESPONSE } from "./lib/safety";
import {
  clearGuestBackup,
  getGuestId,
  readAppData,
  readGuestBackup,
  writeAppData,
  writeGuestBackup,
} from "./lib/storage";
import {
  createCloudRelationship,
  getIsAdmin,
  loadCloudData,
  migrateGuestData,
  saveConsentToProfile,
  sendChatRequest,
  signInWithProvider,
  supabase,
} from "./lib/supabase";
import { colors, radii } from "./lib/theme";
import {
  DEFAULT_PREFERENCES,
  type AgeGroup,
  type AppData,
  type Character,
  type Gender,
  type Language,
  type Message,
  type Relationship,
} from "./lib/types";

type ScreenName =
  | "home"
  | "friends"
  | "chat"
  | "settings"
  | "guidelines"
  | "auth"
  | "admin";

type ModalName = "profile" | "trial" | "report" | null;
const CONSENT_KEYS: TranslationKey[] = [
  "consentAdult",
  "consentAi",
  "consentData",
  "consentMedical",
];
export default function App() {
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const [data, setData] = useState<AppData>({
    ownerUserId: null,
    preferences: DEFAULT_PREFERENCES,
    relationships: [],
    pastCharacterIds: [],
  });
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState("");
  const [screen, setScreen] = useState<ScreenName>("home");
  const [activeRelationshipId, setActiveRelationshipId] = useState<string | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null);
  const [modal, setModal] = useState<ModalName>(null);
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
  const [loginPromptShown, setLoginPromptShown] = useState(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [gateStep, setGateStep] = useState<1 | 2>(1);

  const lang = data.preferences.language;
  const activeRelationship =
    data.relationships.find((relationship) => relationship.id === activeRelationshipId) ??
    null;
  const activeCharacter = activeRelationship
    ? getCharacter(activeRelationship.characterId) ?? null
    : null;
  const activeRelationshipCount = data.relationships.length;
  const characters = useMemo(
    () =>
      CHARACTERS.filter(
        (character) =>
          character.gender === data.preferences.gender &&
          character.ageGroup === data.preferences.ageGroup,
      ),
    [data.preferences.ageGroup, data.preferences.gender],
  );
  const elapsedSeconds = activeRelationship
    ? Math.max(0, Math.floor((tick - activeRelationship.startedAt) / 1000))
    : 0;
  const remainingSeconds = Math.max(0, 300 - elapsedSeconds);
  const trialExpired =
    !!activeRelationship &&
    activeRelationship.status === "trial" &&
    remainingSeconds === 0;

  const text = (key: TranslationKey) => t(lang, key);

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
        setBootError(error instanceof Error ? error.message : "Could not load saved data.");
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
              status: relationship.status,
              startedAt: relationship.startedAt,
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
          setNotice("계정에 이미 대화 중인 친구가 있어 게스트 대화는 이 기기에 따로 보관했어요.");
        }
        if (!active) return;
        setData((current) => ({
          ...current,
          ownerUserId: authUser.id,
          relationships: cloud.relationships,
          pastCharacterIds: cloud.pastCharacterIds,
        }));
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : text("error"));
      }
    };
    void sync();
    return () => {
      active = false;
    };
  }, [authUser?.id, ready]);

  useEffect(() => {
    if (!activeRelationship) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeRelationship?.id]);

  useEffect(() => {
    if (screen === "chat" && activeRelationship && !busy) {
      const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      return () => clearTimeout(timer);
    }
  }, [activeRelationship?.messages.length, busy, screen]);

  useEffect(() => {
    if (!activeRelationship || activeRelationship.status !== "trial" || !trialExpired) return;
    setModal("trial");
  }, [activeRelationship?.id, activeRelationship?.status, trialExpired]);

  useEffect(() => {
    if (
      screen === "chat" &&
      authUser === null &&
      activeRelationship &&
      elapsedSeconds >= 600 &&
      !loginPromptShown &&
      !trialExpired
    ) {
      setLoginPromptShown(true);
      Alert.alert(text("login"), text("loginHint"), [
        { text: text("close"), style: "cancel" },
        { text: text("login"), onPress: () => setScreen("auth") },
      ]);
    }
  }, [activeRelationship, authUser, elapsedSeconds, loginPromptShown, screen, trialExpired]);

  function patchPreferences(
    patch: Partial<AppData["preferences"]>,
  ) {
    setData((current) => ({
      ...current,
      preferences: { ...current.preferences, ...patch },
    }));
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
    if (existing) {
      setActiveRelationshipId(existing.id);
      setScreen("chat");
      setSelectedCharacter(null);
      return;
    }
    if (data.pastCharacterIds.includes(character.id) && !confirmedRechat) {
      Alert.alert(
        "이미 대화해 본 친구예요",
        "이전 대화와 기억은 복원되지 않아요. 다시 새로 시작할까요?",
        [
          { text: text("close"), style: "cancel" },
          {
            text: text("chatNow"),
            onPress: () => void startFriend(character, true),
          },
        ],
      );
      return;
    }
    if (!isAdmin && activeRelationshipCount >= 2) {
      Alert.alert(text("friendLimit"), text("friendLimit"), [
        { text: text("close"), style: "cancel" },
        { text: text("myFriends"), onPress: () => setScreen("friends") },
      ]);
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
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
      setBusy(false);
      return;
    }
    setData((current) => ({
      ...current,
      relationships: [...current.relationships, relationship],
    }));
    setActiveRelationshipId(relationship.id);
    setScreen("chat");
    setSelectedCharacter(null);
    setModal(null);
    setLoginPromptShown(false);
    setBusy(false);
  }

  function leaveFriend(relationship: Relationship) {
    const character = getCharacter(relationship.characterId);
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
    if (!activeRelationship || !activeCharacter || busy) return;
    const content = draft.trim();
    if (!content || content.length > 1000) return;
    if (trialExpired) {
      setModal("trial");
      return;
    }

    const safety = classifySafetyMessage(content);
    setDraft("");
    setBusy(true);
    if (safety === "crisis") {
      const now = Date.now();
      addLocalMessage(activeRelationship.id, [
        { id: `m-${now}`, role: "user", content, createdAt: now },
        {
          id: `m-${now + 1}`,
          role: "assistant",
          content: CRISIS_RESPONSE,
          createdAt: now + 1,
        },
      ]);
      setBusy(false);
      return;
    }

    if (safety === "sexual" || safety === "harmful") {
      const reply =
        safety === "sexual"
          ? "그런 대화에는 함께하기 어렵지만, 지금 느끼는 감정이나 오늘 있었던 일은 편하게 들어줄게."
          : "누군가를 해치는 방법은 도와줄 수 없어. 지금 위험한 상황이라면 112나 119에 연락해 줘.";
      const now = Date.now();
      addLocalMessage(activeRelationship.id, [
        { id: `m-${now}`, role: "user", content, createdAt: now },
        { id: `m-${now + 1}`, role: "assistant", content: reply, createdAt: now + 1 },
      ]);
      setBusy(false);
      return;
    }

    try {
      const reply = await sendChatRequest({
        relationshipId: activeRelationship.id,
        characterId: activeCharacter.id,
        content,
        guestId,
        nickname: data.preferences.nickname,
        memory: activeRelationship.memory,
        history: activeRelationship.messages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      });
      const now = Date.now();
      addLocalMessage(activeRelationship.id, [
        { id: `m-${now}`, role: "user", content, createdAt: now },
        { id: `m-${now + 1}`, role: "assistant", content: reply, createdAt: now + 1 },
      ]);
    } catch (error) {
      setDraft(content);
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(message: Message) {
    if (!activeRelationship || !activeCharacter) return;
    if (!supabase) {
      setNotice("신고 접수는 Supabase 설정 후 사용할 수 있습니다.");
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
        setScreen("home");
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function authenticateEmail() {
    if (!supabase) {
      Alert.alert(text("error"), "Supabase URL과 anon key를 환경 변수로 설정해 주세요.");
      return;
    }
    if (!email.trim() || password.length < 8 || !consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), "이메일, 8자 이상 비밀번호와 필수 동의를 확인해 주세요.");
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
        setScreen("home");
      } else {
        setNotice("이메일을 확인한 뒤 로그인해 주세요.");
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!supabase || !email.trim()) {
      Alert.alert(text("error"), "비밀번호 재설정 이메일을 입력해 주세요.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) Alert.alert(text("error"), error.message);
    else setNotice("비밀번호 재설정 링크를 이메일로 보냈어요.");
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

  function finishTrial(keepTalking: boolean) {
    if (!activeRelationship) return;
    if (keepTalking) {
      updateRelationship(activeRelationship.id, (relationship) => ({
        ...relationship,
        status: "confirmed",
      }));
      setModal(null);
    } else {
      leaveFriend(activeRelationship);
    }
  }

  function renderHeader() {
    return (
      <View style={[styles.header, wide && styles.headerWide]}>
        <Pressable style={styles.brand} onPress={() => setScreen("home")}>
          <View style={styles.brandMark}>
            <View style={styles.brandDotOne} />
            <View style={styles.brandDotTwo} />
            <Text style={styles.brandHeart}>♥</Text>
          </View>
          <Text style={styles.brandName}>토다기</Text>
        </Pressable>
        {wide ? (
          <View style={styles.desktopNav}>
            <NavButton label={text("findFriends")} active={screen === "home"} onPress={() => setScreen("home")} />
            <NavButton label={text("myFriends")} active={screen === "friends"} onPress={() => setScreen("friends")} />
            <NavButton label={text("guidelines")} active={screen === "guidelines"} onPress={() => setScreen("guidelines")} />
            <NavButton label={text("settings")} active={screen === "settings"} onPress={() => setScreen("settings")} />
            {isAdmin ? <NavButton label={text("admin")} active={screen === "admin"} onPress={() => setScreen("admin")} /> : null}
          </View>
        ) : null}
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            style={styles.languageButton}
            onPress={() => patchPreferences({ language: lang === "ko" ? "en" : "ko" })}
          >
            <Text style={styles.languageText}>{lang === "ko" ? "한국어 · EN" : "EN · 한국어"}</Text>
          </Pressable>
          {!authUser ? (
            <Pill label={text("login")} compact onPress={() => setScreen("auth")} />
          ) : null}
        </View>
      </View>
    );
  }

  function renderFooter() {
    if (!wide) return null;
    return (
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerBrand}>토다기 Todagi</Text>
          <Text style={styles.muted}>{text("aiNotice")} · © 2026</Text>
        </View>
        <View style={styles.footerLinks}>
          <Pressable onPress={() => setScreen("guidelines")}><Text style={styles.linkText}>{text("guidelines")}</Text></Pressable>
          <Pressable onPress={() => setScreen("friends")}><Text style={styles.linkText}>{text("myFriends")}</Text></Pressable>
          <Pressable onPress={() => setScreen("settings")}><Text style={styles.linkText}>{text("settings")}</Text></Pressable>
        </View>
      </View>
    );
  }

  function renderGate() {
    const preferences = data.preferences;
    const step = gateStep;
    return (
      <ScrollView contentContainerStyle={[styles.gatePage, wide && styles.gatePageWide]}>
        {renderHeader()}
        <View style={styles.gateCard}>
          <View style={styles.progressRow}>
            <View style={[styles.progressSegment, styles.progressActive]} />
            <View style={[styles.progressSegment, step === 2 && styles.progressActive]} />
          </View>
          <Text style={styles.pageTitle}>{text(step === 1 ? "stepOne" : "stepTwo")}</Text>
          <Text style={styles.pageSubTitle}>{text(step === 1 ? "stepOneSub" : "stepTwoSub")}</Text>
          {step === 1 ? (
            <>
              <ChoiceGroup
                label={text("myGender")}
                values={[
                  { label: text("male"), value: "male" },
                  { label: text("female"), value: "female" },
                ]}
                selected={preferences.myGender}
                onSelect={(value) => patchPreferences({ myGender: value as Gender })}
              />
              <ChoiceGroup
                label={text("myAge")}
                values={[
                  { label: "18-19", value: "teen" },
                  { label: text("twenties"), value: "twenties" },
                  { label: text("forties"), value: "forties" },
                ]}
                selected={preferences.myAge}
                onSelect={(value) => patchPreferences({ myAge: value as AgeGroup })}
              />
              <Pill
                label={text("next")}
                disabled={!preferences.myGender || !preferences.myAge}
                onPress={() => setGateStep(2)}
              />
            </>
          ) : (
            <>
              <ChoiceGroup
                label={text("friendGender")}
                values={[
                  { label: text("womenFriends"), value: "female" },
                  { label: text("menFriends"), value: "male" },
                ]}
                selected={preferences.gender}
                onSelect={(value) => patchPreferences({ gender: value as Gender })}
              />
              <ChoiceGroup
                label={text("friendAge")}
                values={[
                  { label: text("teen"), value: "teen" },
                  { label: text("twenties"), value: "twenties" },
                  { label: text("forties"), value: "forties" },
                ]}
                selected={preferences.ageGroup}
                onSelect={(value) => patchPreferences({ ageGroup: value as AgeGroup })}
              />
              <Pill
                label={text("next")}
                onPress={() => {
                  patchPreferences({ gateDone: true });
                  setScreen("home");
                }}
              />
              <Pill label={text("back")} variant="outline" onPress={() => setGateStep(1)} />
            </>
          )}
        </View>
      </ScrollView>
    );
  }

  function renderHome() {
    return (
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.main, wide && styles.mainWide]}>
        {!wide ? (
          <View style={styles.promo}>
            <Text style={styles.promoIcon}>◷</Text>
            <View style={styles.flexOne}>
              <Text style={styles.promoTitle}>{text("heroBadge")}</Text>
              <Text style={styles.promoSub}>{text("trialSub")}</Text>
            </View>
          </View>
        ) : (
          <View style={styles.hero}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>♡  {text("heroBadge")}</Text>
            </View>
            <Text style={[styles.heroTitle, !wide && styles.heroTitleMobile]}>{text("heroTitle")}</Text>
            <Text style={styles.heroSub}>{text("heroSub")}</Text>
            <View style={styles.heroActions}>
              <Pill label={text("browse")} onPress={() => scrollRef.current?.scrollTo({ y: 460, animated: true })} />
              <Pill label={authUser ? text("myFriends") : text("login")} variant="light" onPress={() => setScreen(authUser ? "friends" : "auth")} />
            </View>
            <View style={styles.heroFaces}>
              {characters.slice(0, 5).map((character, index) => (
                <Image
                  key={character.id}
                  source={character.photo}
                  style={[styles.heroFace, index % 2 === 0 && styles.heroFaceRaised]}
                />
              ))}
            </View>
          </View>
        )}
        {!wide ? (
          <View style={styles.mobileHero}>
            <Text style={styles.heroBadgeText}>♡  {text("heroBadge")}</Text>
            <Text style={[styles.heroTitle, styles.heroTitleMobile]}>{text("heroTitle")}</Text>
            <Text style={[styles.heroSub, styles.heroSubMobile]}>{text("heroSub")}</Text>
            <Pill label={text("browse")} onPress={() => scrollRef.current?.scrollTo({ y: 460, animated: true })} />
          </View>
        ) : null}
        <View style={[styles.friendsSection, wide && styles.friendsSectionWide]}>
          <Text style={styles.sectionTitle}>{text("friendsTitle")}</Text>
          <Text style={styles.sectionSub}>{text("friendsSub")}</Text>
          <View style={styles.filterRow}>
            <ChoicePill label={text("womenFriends")} active={data.preferences.gender === "female"} onPress={() => patchPreferences({ gender: "female" })} />
            <ChoicePill label={text("menFriends")} active={data.preferences.gender === "male"} onPress={() => patchPreferences({ gender: "male" })} />
          </View>
          {isAdmin ? <Text style={styles.adminNotice}>관리자 계정은 친구 수와 체험 시간 제한이 없어요.</Text> : null}
          <View style={styles.characterGrid}>
            {characters.map((character) => {
              const active = data.relationships.some((item) => item.characterId === character.id);
              const locked = !isAdmin && !active && activeRelationshipCount >= 2;
              return (
                <CharacterCard
                  key={character.id}
                  character={character}
                  wide={wide}
                  active={active}
                  locked={locked}
                  onProfile={() => {
                    setSelectedCharacter(character);
                    setModal("profile");
                  }}
                  onStart={() => startFriend(character)}
                  chatLabel={text(active ? "continueChat" : "chatNow")}
                  profileLabel={text("profile")}
                />
              );
            })}
          </View>
        </View>
        {wide ? (
          <View style={styles.howSection}>
            <Text style={styles.sectionTitle}>{text("howTitle")}</Text>
            <View style={styles.stepsRow}>
              {(["explore", "trial", "besties"] as const).map((key, index) => (
                <View key={key} style={styles.stepCard}>
                  <Text style={styles.stepNumber}>0{index + 1}</Text>
                  <Text style={styles.cardTitle}>{text(key)}</Text>
                  <Text style={styles.bodyText}>{text(`${key}Sub` as TranslationKey)}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {renderFooter()}
      </ScrollView>
    );
  }

  function renderChat() {
    if (!activeRelationship || !activeCharacter) {
      return (
        <EmptyState
          title={text("myFriends")}
          body="대화 중인 친구를 찾을 수 없어요."
          action={text("findFriends")}
          onPress={() => setScreen("home")}
        />
      );
    }
    return (
      <KeyboardAvoidingView
        style={styles.chatPage}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <View style={styles.chatHeader}>
          <Pressable onPress={() => setScreen("friends")} style={styles.backButton}>
            <Text style={styles.backGlyph}>‹</Text>
          </Pressable>
          <Image source={activeCharacter.photo} style={styles.chatAvatar} />
          <View style={styles.flexOne}>
            <Text style={styles.chatName}>{activeCharacter.name}</Text>
            <Text style={styles.chatPersonality}>{activeCharacter.personality}</Text>
          </View>
          {activeRelationship.status === "trial" && !isAdmin ? (
            <Text style={styles.timerBadge}>
              {`${Math.floor(remainingSeconds / 60).toString().padStart(2, "0")}:${(remainingSeconds % 60).toString().padStart(2, "0")}`}
            </Text>
          ) : null}
          <Pressable onPress={() => leaveFriend(activeRelationship)} style={styles.menuButton}>
            <Text style={styles.menuGlyph}>···</Text>
          </Pressable>
        </View>
        <View style={styles.aiBanner}>
          <Text style={styles.aiBannerText}>{text("aiNotice")}</Text>
        </View>
        <ScrollView
          ref={scrollRef}
          style={styles.messages}
          contentContainerStyle={styles.messageList}
          keyboardShouldPersistTaps="handled"
        >
          {activeRelationship.messages.map((message) => (
            <View
              key={message.id}
              style={[
                styles.messageRow,
                message.role === "user" ? styles.userMessageRow : styles.assistantMessageRow,
              ]}
            >
              {message.role === "assistant" ? (
                <Image source={activeCharacter.photo} style={styles.messageAvatar} />
              ) : null}
              <View
                style={[
                  styles.messageBubble,
                  message.role === "user" ? styles.userBubble : styles.assistantBubble,
                ]}
              >
                <Text style={message.role === "user" ? styles.userMessageText : styles.messageText}>
                  {message.content}
                </Text>
                {message.role === "assistant" ? (
                  <Pressable
                    disabled={message.reported}
                    onPress={() => {
                      setReportReason("inappropriate");
                      setReportMessageId(message.id);
                      setModal("report");
                    }}
                    style={styles.reportAction}
                  >
                    <Text style={styles.reportText}>{message.reported ? text("reported") : text("report")}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
          {busy ? (
            <View style={styles.waitingRow}>
              <ActivityIndicator color={colors.muted} />
              <Text style={styles.muted}>•••</Text>
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.composer}>
          <Pressable style={styles.voiceButton} onPress={() => setNotice("음성 입력은 서버 음성 기능 설정 후 사용할 수 있습니다.")}>
            <Text style={styles.voiceGlyph}>♩</Text>
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={(value) => setDraft(value.slice(0, 1000))}
            placeholder={text("chatInput")}
            placeholderTextColor={colors.muted}
            multiline
            maxLength={1000}
            editable={!busy && !trialExpired}
            onSubmitEditing={() => void sendMessage()}
            style={styles.composerInput}
          />
          <Pill
            label="↑"
            compact
            disabled={!draft.trim() || busy || trialExpired}
            onPress={() => void sendMessage()}
          />
        </View>
      </KeyboardAvoidingView>
    );
  }

  function renderFriends() {
    if (data.relationships.length === 0) {
      return (
        <EmptyState
          title={text("myFriends")}
          body="아직 대화 중인 친구가 없어요. 마음이 끌리는 친구를 찾아보세요."
          action={text("findFriends")}
          onPress={() => setScreen("home")}
        />
      );
    }
    return (
      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
        <PageHeading title={text("myFriends")} subtitle={`활성 친구 ${data.relationships.length} / ${isAdmin ? "∞" : "2"}`} />
        <View style={styles.characterGrid}>
          {data.relationships.map((relationship) => {
            const character = getCharacter(relationship.characterId);
            if (!character) return null;
            const lastMessage = relationship.messages[relationship.messages.length - 1];
            return (
              <Pressable
                key={relationship.id}
                style={styles.friendCard}
                onPress={() => {
                  setActiveRelationshipId(relationship.id);
                  setScreen("chat");
                }}
              >
                <Image source={character.photo} style={styles.friendCardImage} />
                <View style={styles.friendCardInfo}>
                  <Text style={styles.cardTitle}>{character.name}</Text>
                  <Text style={styles.bodyText}>{relationship.status === "trial" ? text("trial") : text("besties")}</Text>
                  <Text numberOfLines={1} style={styles.muted}>{lastMessage?.content ?? ""}</Text>
                  <Pill label={text("continueChat")} compact onPress={() => {
                    setActiveRelationshipId(relationship.id);
                    setScreen("chat");
                  }} />
                </View>
              </Pressable>
            );
          })}
        </View>
        {renderFooter()}
      </ScrollView>
    );
  }

  function renderSettings() {
    const ageOptions: Array<[AgeGroup, TranslationKey]> = [
      ["teen", "teen"],
      ["twenties", "twenties"],
      ["forties", "forties"],
    ];
    return (
      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
        <PageHeading title={text("settings")} />
        <SettingsSection title={text("account")}>
          <Text style={styles.bodyText}>{authUser?.email ?? text("guest")}</Text>
          <Text style={styles.muted}>{authUser ? "" : text("loginHint")}</Text>
          <Pill
            label={authUser ? "로그아웃" : text("login")}
            variant="outline"
            onPress={() => (authUser ? void logOut() : setScreen("auth"))}
          />
        </SettingsSection>
        <SettingsSection title={text("nickname")}>
          <TextInput
            value={data.preferences.nickname}
            maxLength={30}
            onChangeText={(nickname) => patchPreferences({ nickname })}
            placeholder={text("nickname")}
            style={styles.field}
          />
          <Pill label={text("save")} compact onPress={() => setNotice(text("save"))} />
        </SettingsSection>
        <SettingsSection title={text("settingsAge")} description={text("settingsAgeSub")}>
          <View style={styles.filterRow}>
            {ageOptions.map(([value, label]) => (
              <ChoicePill
                key={value}
                label={text(label)}
                active={data.preferences.ageGroup === value}
                onPress={() => patchPreferences({ ageGroup: value })}
              />
            ))}
          </View>
        </SettingsSection>
        <SettingsSection title={text("language")}>
          <View style={styles.filterRow}>
            <ChoicePill label="한국어" active={lang === "ko"} onPress={() => patchPreferences({ language: "ko" })} />
            <ChoicePill label="English" active={lang === "en"} onPress={() => patchPreferences({ language: "en" })} />
          </View>
        </SettingsSection>
        <SettingsSection title="소리">
          <Pressable style={styles.switchRow} onPress={() => patchPreferences({ autoVoice: !data.preferences.autoVoice })}>
            <Text style={styles.bodyText}>{text("autoVoice")}</Text>
            <Text style={styles.switchValue}>{data.preferences.autoVoice ? "●" : "○"}</Text>
          </Pressable>
        </SettingsSection>
        <SettingsSection title={text("memory")}>
          {data.relationships.length ? data.relationships.map((relationship) => {
            const character = getCharacter(relationship.characterId);
            return (
              <View key={relationship.id} style={styles.memoryRow}>
                <Text style={styles.bodyText}>{character?.name ?? ""}</Text>
                <Text style={styles.muted}>{relationship.memory || "저장된 기억이 없어요."}</Text>
                <Pill
                  label={text("clearMemory")}
                  compact
                  variant="outline"
                  onPress={() => updateRelationship(relationship.id, (item) => ({ ...item, memory: "" }))}
                />
              </View>
            );
          }) : <Text style={styles.muted}>대화 중인 친구가 없어요.</Text>}
        </SettingsSection>
        <SettingsSection title="안내">
          <Text style={styles.bodyText}>토다기는 전문 상담·응급 서비스가 아니며, AI 가상 친구와의 대화는 의료적·심리적 진단이나 치료를 대신하지 않습니다.</Text>
          <Pill label={text("guidelines")} variant="outline" onPress={() => setScreen("guidelines")} />
        </SettingsSection>
        {authUser ? (
          <Pill label="회원 탈퇴" variant="danger" onPress={() => Alert.alert("회원 탈퇴", "계정과 대화 데이터가 삭제됩니다. Supabase 계정 삭제 기능을 연결한 뒤 사용할 수 있습니다.")} />
        ) : null}
        {renderFooter()}
      </ScrollView>
    );
  }

  function renderGuidelines() {
    return (
      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
        <PageHeading title={text("guidelines")} subtitle="다정하고 안전한 대화를 위한 안내" />
        <SettingsSection title="AI 가상 친구">
          <Text style={styles.bodyText}>토다기 친구들은 실제 사람이 아닌 AI 가상 친구예요. 따뜻한 대화를 나눌 수 있지만 전문 상담이나 응급 서비스를 대신하지 않아요.</Text>
        </SettingsSection>
        <SettingsSection title="서로를 존중해요">
          <Text style={styles.bodyText}>성적인 대화, 폭력·범죄·불법 약물, 혐오나 괴롭힘을 돕는 대화는 함께할 수 없어요. 편안하고 안전한 주제로 이야기해 주세요.</Text>
        </SettingsSection>
        <SettingsSection title="위기 상황이라면">
          <Text style={styles.bodyText}>지금 즉시 위험하다면 112 또는 119에 연락해 주세요. 자해나 극단적 생각이 있다면 109 또는 1577-0199에 전문적인 도움을 요청할 수 있어요.</Text>
        </SettingsSection>
        <Pill label={text("findFriends")} onPress={() => setScreen("home")} />
        {renderFooter()}
      </ScrollView>
    );
  }

  function renderAuth() {
    return (
      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
        <PageHeading title={text("login")} subtitle="친구와 나눈 대화를 안전하게 저장해요." />
        <SettingsSection title={text("consentTitle")}>
          {CONSENT_KEYS.map((key, index) => (
            <Pressable
              key={key}
              style={styles.consentRow}
              onPress={() => setConsents((current) => current.map((value, i) => i === index ? !value : value))}
            >
              <Text style={styles.consentCheck}>{consents[index] ? "☑" : "□"}</Text>
              <Text style={styles.bodyText}>{text(key)}</Text>
            </Pressable>
          ))}
        </SettingsSection>
        <Pill label={text("signInGoogle")} variant="light" disabled={!consents.every(Boolean) || busy} onPress={() => void authenticate("google")} />
        <Pill label={text("signInApple")} variant="outline" disabled={!consents.every(Boolean) || busy} onPress={() => void authenticate("apple")} />
        <SettingsSection title={isSignUp ? text("signUp") : text("email")}>
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            placeholder={text("email")}
            style={styles.field}
          />
          <TextInput
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            placeholder={text("password")}
            style={styles.field}
          />
          <Pill label={isSignUp ? text("signUp") : text("signIn")} disabled={!consents.every(Boolean) || busy} onPress={() => void authenticateEmail()} />
          <Pressable onPress={() => setIsSignUp((current) => !current)}>
            <Text style={styles.linkText}>{isSignUp ? text("signIn") : text("signUp")}</Text>
          </Pressable>
          {!isSignUp ? (
            <Pressable onPress={() => void resetPassword()}>
              <Text style={styles.linkText}>{text("resetPassword")}</Text>
            </Pressable>
          ) : null}
        </SettingsSection>
        <Pill label={text("continueAsGuest")} variant="outline" onPress={() => setScreen("home")} />
        {renderFooter()}
      </ScrollView>
    );
  }

  function renderAdmin() {
    if (!isAdmin) {
      return (
        <EmptyState
          title={text("admin")}
          body={text("adminOnly")}
          action={text("findFriends")}
          onPress={() => setScreen("home")}
        />
      );
    }
    return (
      <ScrollView contentContainerStyle={[styles.page, wide && styles.pageWide]}>
        <PageHeading title={text("admin")} subtitle="친구 데이터·사진·신고를 관리합니다." />
        <View style={styles.metricsRow}>
          <MetricCard label="전체 친구" value={String(CHARACTERS.length)} />
          <MetricCard label="활성 대화방" value={String(data.relationships.length)} />
          <MetricCard label="신고" value="—" />
        </View>
        <SettingsSection title="친구 관리">
          <Text style={styles.muted}>친구 정보와 사진 편집은 Supabase 관리자 권한 및 Storage를 설정한 후 사용할 수 있습니다.</Text>
          {!supabase ? <Text style={styles.errorText}>Supabase 연결이 설정되지 않았습니다.</Text> : null}
          {CHARACTERS.slice(0, 8).map((character) => (
            <View key={character.id} style={styles.adminCharacterRow}>
              <Image source={character.photo} style={styles.adminAvatar} />
              <View style={styles.flexOne}>
                <Text style={styles.cardTitle}>{character.name}</Text>
                <Text style={styles.muted}>{character.personality}</Text>
              </View>
              <Text style={styles.muted}>편집</Text>
            </View>
          ))}
        </SettingsSection>
        <SettingsSection title="신고 내역">
          <Text style={styles.muted}>신고된 메시지는 서버 관리자 전용 화면에 연결됩니다.</Text>
        </SettingsSection>
        {renderFooter()}
      </ScrollView>
    );
  }

  if (!ready) {
    return (
      <View style={styles.loadingPage}>
        <StatusBar style="dark" />
        {bootError ? (
          <>
            <Text style={styles.pageTitle}>저장된 데이터를 불러오지 못했어요.</Text>
            <Text style={styles.errorText}>{bootError}</Text>
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.ink} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.app}>
      <StatusBar style="dark" />
      {data.preferences.gateDone && screen !== "chat" ? renderHeader() : null}
      {!data.preferences.gateDone
        ? renderGate()
        : screen === "home"
          ? renderHome()
          : screen === "chat"
            ? renderChat()
            : screen === "friends"
              ? renderFriends()
              : screen === "settings"
                ? renderSettings()
                : screen === "guidelines"
                  ? renderGuidelines()
                  : screen === "auth"
                    ? renderAuth()
                    : renderAdmin()}

      {screen !== "chat" && data.preferences.gateDone ? (
        <BottomNavigation
          active={screen}
          isAdmin={isAdmin}
          language={lang}
          wide={wide}
          onNavigate={(target) => setScreen(target)}
        />
      ) : null}

      <Modal
        visible={modal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (modal !== "trial") setModal(null);
        }}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => {
            if (modal !== "trial") setModal(null);
          }}
        >
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            {modal === "profile" && selectedCharacter ? (
              <>
                <Image source={selectedCharacter.photo} style={styles.profileImage} />
                <Text style={styles.modalTitle}>{selectedCharacter.name}</Text>
                <Text style={styles.modalSub}>{selectedCharacter.personality}</Text>
                <Text style={styles.profileBio}>“{selectedCharacter.bio}”</Text>
                <Text style={styles.muted}>{text("trial")} · 목소리 지원</Text>
                <Pill label={text("chatNow")} onPress={() => startFriend(selectedCharacter)} />
                <Pill label={text("close")} variant="outline" onPress={() => setModal(null)} />
              </>
            ) : null}
            {modal === "trial" ? (
              <>
                <Text style={styles.modalTitle}>{text("trialEnded")}</Text>
                <Text style={styles.modalSub}>{activeCharacter?.name}와 계속 이야기할까요?</Text>
                <Pill label={text("keepTalking")} onPress={() => finishTrial(true)} />
                <Pill label={text("findAnother")} variant="outline" onPress={() => finishTrial(false)} />
              </>
            ) : null}
            {modal === "report" && activeRelationship ? (
              <>
                <Text style={styles.modalTitle}>{text("reportTitle")}</Text>
                {(["inappropriate", "unsafe", "factual", "other"] as const).map((reason) => (
                  <ChoicePill
                    key={reason}
                    label={text(reason)}
                    active={reportReason === reason}
                    onPress={() => setReportReason(reason)}
                  />
                ))}
                <Pill
                  label={text("report")}
                  disabled={busy}
                  onPress={() => {
                    const targetMessage = activeRelationship.messages.find(
                      (message) => message.id === reportMessageId,
                    );
                    if (targetMessage) void submitReport(targetMessage);
                  }}
                />
                <Pill label={text("close")} variant="outline" onPress={() => setModal(null)} />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
      {notice ? (
        <Pressable style={styles.notice} onPress={() => setNotice("")}>
          <Text style={styles.noticeText}>{notice}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function NavButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.navButton, active && styles.navButtonActive]}>
      <Text style={[styles.navText, active && styles.navTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Pill({
  label,
  onPress,
  variant = "primary",
  compact = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "light" | "danger";
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.pill,
        compact && styles.pillCompact,
        variant === "outline" && styles.pillOutline,
        variant === "light" && styles.pillLight,
        variant === "danger" && styles.pillDanger,
        disabled && styles.pillDisabled,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          variant === "outline" && styles.pillOutlineText,
          variant === "light" && styles.pillLightText,
          variant === "danger" && styles.pillText,
          disabled && styles.pillDisabledText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ChoiceGroup({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: Array<{ label: string; value: string }>;
  selected: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.choiceGroup}>
      <Text style={styles.choiceLabel}>{label}</Text>
      {values.map((item) => (
        <Pressable
          key={item.value}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === item.value }}
          onPress={() => onSelect(item.value)}
          style={[styles.option, selected === item.value && styles.optionSelected]}
        >
          <Text style={[styles.optionText, selected === item.value && styles.optionTextSelected]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ChoicePill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function CharacterCard({
  character,
  wide,
  active,
  locked,
  onProfile,
  onStart,
  chatLabel,
  profileLabel,
}: {
  character: Character;
  wide: boolean;
  active: boolean;
  locked: boolean;
  onProfile: () => void;
  onStart: () => void;
  chatLabel: string;
  profileLabel: string;
}) {
  return (
    <View style={[styles.characterCard, wide && styles.characterCardWide]}>
      {wide ? (
        <View style={styles.characterCardHeading}>
          <Text style={styles.cardTitle}>{character.name}</Text>
          <Text style={styles.muted}>{character.personality}</Text>
        </View>
      ) : null}
      <Pressable onPress={onProfile} accessibilityRole="button">
        <View style={styles.characterPhotoWrap}>
          <Image source={character.photo} style={[styles.characterPhoto, locked && styles.lockedPhoto]} />
          <View style={styles.photoCaption}>
            {!wide ? <Text style={styles.photoName}>{character.name}</Text> : null}
            {!wide ? <Text style={styles.photoPersonality}>{character.personality}</Text> : null}
          </View>
          {active || locked ? (
            <View style={[styles.statusBadge, locked && styles.statusBadgeLocked]}>
              <Text style={styles.statusBadgeText}>{active ? "내 친구" : "🔒 잠김"}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      {wide ? (
        <>
          <Text style={styles.cardBio}>{character.bio}</Text>
          <View style={styles.cardActions}>
            <Pill label={locked ? "🔒 잠김" : chatLabel} compact onPress={onStart} disabled={locked} />
            <Pill label={profileLabel} variant="outline" compact onPress={onProfile} />
          </View>
        </>
      ) : null}
    </View>
  );
}

function BottomNavigation({
  active,
  isAdmin,
  language,
  wide,
  onNavigate,
}: {
  active: ScreenName;
  isAdmin: boolean;
  language: Language;
  wide: boolean;
  onNavigate: (screen: ScreenName) => void;
}) {
  const labels: Array<[ScreenName, TranslationKey, string]> = [
    ["home", "findFriends", "⌕"],
    ["friends", "myFriends", "♡"],
    ["settings", "settings", "⚙"],
  ];
  return (
    <View style={[styles.bottomBar, wide && styles.bottomBarWide]}>
      {labels.map(([screen, key, icon]) => (
        <Pressable key={screen} onPress={() => onNavigate(screen)} style={styles.bottomItem}>
          <Text style={[styles.bottomIcon, active === screen && styles.bottomIconActive]}>{icon}</Text>
          <Text style={[styles.bottomLabel, active === screen && styles.bottomLabelActive]}>{t(language, key)}</Text>
        </Pressable>
      ))}
      {isAdmin ? (
        <Pressable onPress={() => onNavigate("admin")} style={styles.bottomItem}>
          <Text style={[styles.bottomIcon, active === "admin" && styles.bottomIconActive]}>⌘</Text>
          <Text style={[styles.bottomLabel, active === "admin" && styles.bottomLabelActive]}>{t(language, "admin")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.pageHeading}>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.pageSubTitle}>{subtitle}</Text> : null}
    </View>
  );
}

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.settingsSection}>
      <Text style={styles.sectionTitleSmall}>{title}</Text>
      {description ? <Text style={styles.muted}>{description}</Text> : null}
      <View style={styles.settingsSectionBody}>{children}</View>
    </View>
  );
}

function EmptyState({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.pageSubTitle}>{body}</Text>
      <Pill label={action} onPress={onPress} />
    </View>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.paper },
  loadingPage: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, padding: 24 },
  flexOne: { flex: 1, minWidth: 0 },
  header: {
    minHeight: 66,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "web" ? 12 : 8,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: colors.paper,
  },
  headerWide: {
    marginHorizontal: 18,
    marginTop: 16,
    marginBottom: 10,
    paddingHorizontal: 24,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    minHeight: 72,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 9 },
  brandMark: { width: 32, height: 32, justifyContent: "center", alignItems: "center" },
  brandDotOne: { position: "absolute", left: 2, top: 3, width: 22, height: 22, borderRadius: 12, backgroundColor: "#B5A4F5" },
  brandDotTwo: { position: "absolute", right: 2, top: 3, width: 22, height: 22, borderRadius: 12, backgroundColor: "#F1BCD1", opacity: 0.92 },
  brandHeart: { color: colors.ink, fontSize: 13, zIndex: 1, marginTop: 7 },
  brandName: { color: colors.ink, fontWeight: "800", fontSize: 21, letterSpacing: -0.5 },
  desktopNav: { flexDirection: "row", alignItems: "center", gap: 4 },
  navButton: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: radii.pill },
  navButtonActive: { backgroundColor: colors.lilacLight },
  navText: { color: colors.muted, fontWeight: "600", fontSize: 13 },
  navTextActive: { color: colors.ink },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 7 },
  languageButton: { paddingHorizontal: 8, paddingVertical: 8 },
  languageText: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  main: { paddingHorizontal: 18, paddingBottom: 38, gap: 20, alignItems: "center" },
  mainWide: { width: "100%", maxWidth: 1120, alignSelf: "center", paddingHorizontal: 24, gap: 28 },
  promo: { backgroundColor: colors.peach, width: "100%", borderRadius: 25, padding: 16, flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  promoIcon: { fontSize: 26, color: colors.ink, backgroundColor: "#FFFFFFAA", width: 46, height: 46, textAlign: "center", textAlignVertical: "center", borderRadius: radii.pill, overflow: "hidden" },
  promoTitle: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  promoSub: { color: colors.muted, fontSize: 12, marginTop: 3 },
  hero: { width: "100%", backgroundColor: "#F8E9EF", borderRadius: 42, paddingHorizontal: 36, paddingTop: 44, alignItems: "center", overflow: "hidden", minHeight: 420 },
  heroBadge: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: "#FFFFFFC9" },
  heroBadgeText: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  heroTitle: { color: colors.ink, fontSize: 42, fontWeight: "900", lineHeight: 51, textAlign: "center", maxWidth: 720, marginTop: 22, letterSpacing: -1.3 },
  heroTitleMobile: { fontSize: 28, lineHeight: 36, marginTop: 14 },
  heroSub: { color: "#55556A", fontSize: 16, lineHeight: 25, textAlign: "center", maxWidth: 630, marginTop: 15 },
  heroSubMobile: { fontSize: 14, lineHeight: 22 },
  heroActions: { flexDirection: "row", gap: 11, marginTop: 22 },
  heroFaces: { height: 145, width: "78%", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 14, marginTop: 24 },
  heroFace: { width: 100, height: 100, borderRadius: 35, borderWidth: 4, borderColor: colors.surface },
  heroFaceRaised: { transform: [{ translateY: -16 }] },
  mobileHero: { width: "100%", borderRadius: 28, backgroundColor: "#F8E9EF", alignItems: "center", padding: 22 },
  friendsSection: { width: "100%", paddingTop: 8 },
  friendsSectionWide: { backgroundColor: "#FFFFFFC9", borderRadius: 40, padding: 32 },
  sectionTitle: { color: colors.ink, fontSize: 26, fontWeight: "800", textAlign: "center", letterSpacing: -0.5 },
  sectionSub: { color: colors.muted, textAlign: "center", fontSize: 13, marginTop: 7 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: colors.border, paddingVertical: 9, paddingHorizontal: 17, borderRadius: radii.pill, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontSize: 13, color: colors.muted, fontWeight: "700" },
  chipTextActive: { color: "#FFFFFF" },
  adminNotice: { alignSelf: "center", color: colors.ink, backgroundColor: colors.lilacLight, padding: 10, borderRadius: 14, overflow: "hidden", fontSize: 12, marginBottom: 12 },
  characterGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14, columnGap: 0 },
  characterCard: { width: "48.5%", borderRadius: 24, overflow: "hidden", backgroundColor: colors.surface },
  characterCardWide: { width: "23.5%", padding: 12, borderRadius: 28, shadowColor: colors.ink, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2 },
  characterCardHeading: { minHeight: 47, marginBottom: 10 },
  characterPhotoWrap: { position: "relative", width: "100%", aspectRatio: 0.75, backgroundColor: "#EEEAF2", overflow: "hidden", borderRadius: 22 },
  characterPhoto: { width: "100%", height: "100%", resizeMode: "cover" },
  lockedPhoto: { opacity: 0.42 },
  photoCaption: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 13, paddingTop: 34, paddingBottom: 13, backgroundColor: "#222044AA" },
  photoName: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  photoPersonality: { color: "#FFFFFFE8", fontSize: 11, marginTop: 3 },
  statusBadge: { position: "absolute", left: 9, top: 9, backgroundColor: "#EADCFB", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.pill },
  statusBadgeLocked: { backgroundColor: colors.ink },
  statusBadgeText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  cardBio: { color: colors.muted, fontSize: 12, lineHeight: 18, minHeight: 40, marginTop: 10 },
  cardActions: { gap: 7, marginTop: "auto", paddingTop: 10 },
  pill: { minHeight: 48, borderRadius: radii.pill, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12, width: "100%" },
  pillCompact: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 14 },
  pillOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.border },
  pillLight: { backgroundColor: colors.surface },
  pillDanger: { backgroundColor: colors.danger },
  pillDisabled: { backgroundColor: "#E6E3EA" },
  pillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", textAlign: "center" },
  pillOutlineText: { color: colors.ink },
  pillLightText: { color: colors.ink },
  pillDisabledText: { color: "#9995A3" },
  howSection: { width: "100%", marginTop: 8 },
  stepsRow: { flexDirection: "row", gap: 14, marginTop: 18 },
  stepCard: { flex: 1, borderRadius: 26, backgroundColor: "#FFFFFFC9", padding: 20, minHeight: 148 },
  stepNumber: { color: "#9387CC", fontWeight: "800", fontSize: 14 },
  bodyText: { color: "#4F4F63", fontSize: 14, lineHeight: 21 },
  footer: { width: "100%", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 22, marginTop: 22, flexDirection: "row", justifyContent: "space-between" },
  footerBrand: { color: colors.ink, fontWeight: "800", fontSize: 16, marginBottom: 5 },
  footerLinks: { flexDirection: "row", gap: 18, alignItems: "center" },
  linkText: { color: colors.ink, textDecorationLine: "underline", fontSize: 12, fontWeight: "700", paddingVertical: 6 },
  gatePage: { flexGrow: 1, paddingBottom: 26, backgroundColor: colors.paper, alignItems: "center" },
  gatePageWide: { width: "100%", maxWidth: 600, alignSelf: "center" },
  gateCard: { width: "100%", paddingHorizontal: 24, paddingTop: 22, paddingBottom: 30, flex: 1 },
  progressRow: { flexDirection: "row", gap: 6, marginBottom: 26 },
  progressSegment: { height: 6, borderRadius: radii.pill, backgroundColor: colors.border, flex: 1 },
  progressActive: { backgroundColor: colors.ink },
  pageTitle: { color: colors.ink, fontSize: 27, fontWeight: "800", letterSpacing: -0.5 },
  pageSubTitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 7 },
  choiceGroup: { marginTop: 24, gap: 9 },
  choiceLabel: { color: colors.ink, fontSize: 14, fontWeight: "700", marginBottom: 3 },
  option: { minHeight: 54, borderWidth: 1, borderColor: colors.border, borderRadius: 20, justifyContent: "center", paddingHorizontal: 18 },
  optionSelected: { borderColor: colors.ink, backgroundColor: colors.lilacLight },
  optionText: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  optionTextSelected: { color: colors.ink },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 45, gap: 15 },
  pageWide: { width: "100%", maxWidth: 1120, alignSelf: "center" },
  pageNarrow: { width: "100%", maxWidth: 680, alignSelf: "center" },
  pageHeading: { marginBottom: 8 },
  settingsSection: { backgroundColor: colors.surface, borderRadius: 23, padding: 17, gap: 9, borderWidth: 1, borderColor: "#F0EDF2" },
  sectionTitleSmall: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  settingsSectionBody: { gap: 10 },
  field: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14, color: colors.ink, backgroundColor: colors.surface, fontSize: 14 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  switchValue: { color: colors.ink, fontSize: 22 },
  memoryRow: { gap: 7, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  consentRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 3 },
  consentCheck: { color: colors.ink, fontSize: 20 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 15 },
  friendCard: { width: "100%", flexDirection: "row", gap: 14, backgroundColor: colors.surface, borderRadius: 23, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#F0EDF2" },
  friendCardImage: { width: 92, height: 110, borderRadius: 18 },
  friendCardInfo: { flex: 1, justifyContent: "center", gap: 6 },
  chatPage: { flex: 1, backgroundColor: colors.paper, width: "100%", maxWidth: 900, alignSelf: "center" },
  chatHeader: { minHeight: 72, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  backButton: { width: 35, height: 45, alignItems: "center", justifyContent: "center" },
  backGlyph: { color: colors.ink, fontSize: 34, lineHeight: 38 },
  chatAvatar: { width: 44, height: 44, borderRadius: 22 },
  chatName: { color: colors.ink, fontWeight: "800", fontSize: 16 },
  chatPersonality: { color: colors.muted, fontSize: 11, marginTop: 3 },
  timerBadge: { color: colors.ink, backgroundColor: colors.lilacLight, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radii.pill, fontWeight: "800", fontSize: 12 },
  menuButton: { paddingHorizontal: 7, paddingVertical: 6 },
  menuGlyph: { color: colors.ink, fontSize: 23, fontWeight: "800" },
  aiBanner: { backgroundColor: "#F8F5FF", alignItems: "center", paddingVertical: 8 },
  aiBannerText: { color: colors.muted, fontSize: 11 },
  messages: { flex: 1 },
  messageList: { paddingHorizontal: 15, paddingVertical: 18, gap: 13 },
  messageRow: { flexDirection: "row", alignItems: "flex-end", gap: 7, maxWidth: "90%" },
  userMessageRow: { alignSelf: "flex-end" },
  assistantMessageRow: { alignSelf: "flex-start" },
  messageAvatar: { width: 28, height: 28, borderRadius: 14 },
  messageBubble: { paddingHorizontal: 15, paddingVertical: 12, borderRadius: 21, maxWidth: "100%" },
  assistantBubble: { backgroundColor: "#F0EFF2", borderBottomLeftRadius: 6 },
  userBubble: { backgroundColor: colors.lilacLight, borderBottomRightRadius: 6 },
  messageText: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  userMessageText: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  reportAction: { paddingTop: 8, alignSelf: "flex-start" },
  reportText: { color: colors.muted, textDecorationLine: "underline", fontSize: 10 },
  waitingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 35 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  voiceButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.lilacLight },
  voiceGlyph: { color: colors.ink, fontSize: 20, fontWeight: "800" },
  composerInput: { flex: 1, minHeight: 42, maxHeight: 108, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22, backgroundColor: "#F6F4F7", color: colors.ink, fontSize: 14 },
  bottomBar: { display: "flex", flexDirection: "row", justifyContent: "space-around", paddingTop: 7, paddingBottom: 9, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  bottomBarWide: { display: "none" },
  bottomItem: { alignItems: "center", minWidth: 62, paddingHorizontal: 5 },
  bottomIcon: { color: colors.muted, fontSize: 18 },
  bottomIconActive: { color: colors.ink, fontWeight: "900" },
  bottomLabel: { color: colors.muted, fontSize: 9, marginTop: 1 },
  bottomLabelActive: { color: colors.ink, fontWeight: "800" },
  modalOverlay: { flex: 1, backgroundColor: "#18162A88", justifyContent: "center", alignItems: "center", padding: 18 },
  modalCard: { width: "100%", maxWidth: 440, backgroundColor: colors.surface, borderRadius: 29, padding: 23, gap: 12, alignItems: "stretch" },
  modalTitle: { color: colors.ink, fontSize: 23, fontWeight: "900", textAlign: "center", marginTop: 6 },
  modalSub: { color: colors.muted, textAlign: "center", fontSize: 14, marginBottom: 5 },
  profileImage: { width: 132, height: 174, borderRadius: 24, alignSelf: "center" },
  profileBio: { color: colors.ink, backgroundColor: colors.lilacLight, borderRadius: 20, padding: 14, textAlign: "center", fontSize: 15, lineHeight: 23 },
  notice: { position: "absolute", left: 16, right: 16, bottom: Platform.OS === "web" ? 18 : 74, padding: 14, borderRadius: 17, backgroundColor: colors.ink },
  noticeText: { color: "#FFFFFF", fontSize: 13, textAlign: "center" },
  metricsRow: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  metricCard: { flexGrow: 1, flexBasis: 105, backgroundColor: colors.surface, borderRadius: 20, padding: 16 },
  metricValue: { color: colors.ink, fontSize: 26, fontWeight: "900", marginTop: 8 },
  adminCharacterRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  adminAvatar: { width: 42, height: 52, borderRadius: 11 },
  errorText: { color: colors.danger, fontSize: 13, marginTop: 8 },
});
