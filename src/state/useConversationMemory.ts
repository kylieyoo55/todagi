import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { summarizeChat } from "../../lib/firebase";
import type { AppData, Language, Relationship } from "../../lib/types";
import type { ScreenName } from "./appTypes";

/**
 * When a conversation ends (leaving the chat, switching friends, or the app
 * going to the background) its key points are summarized and saved as the
 * friend's memory, so the next conversation can pick up from there.
 */
export function useConversationMemory({
  data,
  chatLang,
  guestId,
  longTermMemory,
  screen,
  activeRelationshipId,
  updateRelationship,
}: {
  data: AppData;
  chatLang: Language;
  guestId: string;
  longTermMemory: boolean;
  screen: ScreenName;
  activeRelationshipId: string | null;
  updateRelationship: (id: string, update: (relationship: Relationship) => Relationship) => void;
}) {
  const dataRef = useRef(data);
  dataRef.current = data;
  const chatLangRef = useRef(chatLang);
  chatLangRef.current = chatLang;
  const guestIdRef = useRef(guestId);
  guestIdRef.current = guestId;
  const longTermMemoryRef = useRef(longTermMemory);
  longTermMemoryRef.current = longTermMemory;
  const chatStartCountRef = useRef(new Map<string, number>());
  const summarizingRef = useRef(new Set<string>());
  const openChatRef = useRef<string | null>(null);

  async function saveConversationMemory(relationshipId: string) {
    if (!longTermMemoryRef.current) return;
    const relationship = dataRef.current.relationships.find((item) => item.id === relationshipId);
    if (!relationship || summarizingRef.current.has(relationshipId)) return;
    const count = relationship.messages.length;
    const covered = Math.max(
      chatStartCountRef.current.get(relationshipId) ?? 0,
      relationship.memoryMessageCount ?? 0,
    );
    const newMessages = relationship.messages.slice(covered);
    if (!newMessages.some((message) => message.role === "user")) return;
    summarizingRef.current.add(relationshipId);
    try {
      const memory = await summarizeChat({
        relationshipId,
        characterId: relationship.characterId,
        guestId: guestIdRef.current,
        language: chatLangRef.current,
        memory: relationship.memory,
        history: relationship.messages.slice(-40).map((message) => ({
          role: message.role,
          content: message.content,
        })),
      });
      chatStartCountRef.current.set(relationshipId, count);
      updateRelationship(relationshipId, (item) => ({ ...item, memory, memoryMessageCount: count }));
    } catch (error) {
      console.warn("Could not save the conversation summary", error);
    } finally {
      summarizingRef.current.delete(relationshipId);
    }
  }

  useEffect(() => {
    const nowOpen = screen === "chat" ? activeRelationshipId : null;
    const wasOpen = openChatRef.current;
    if (wasOpen && wasOpen !== nowOpen) void saveConversationMemory(wasOpen);
    if (nowOpen && nowOpen !== wasOpen) {
      const relationship = dataRef.current.relationships.find((item) => item.id === nowOpen);
      if (relationship && !chatStartCountRef.current.has(nowOpen)) {
        chatStartCountRef.current.set(nowOpen, relationship.messages.length);
      }
    }
    openChatRef.current = nowOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activeRelationshipId]);

  useEffect(() => {
    const onHide = () => {
      if (openChatRef.current) void saveConversationMemory(openChatRef.current);
    };
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") onHide();
    });
    const doc = Platform.OS === "web" && typeof document !== "undefined" ? document : null;
    const onVisibility = () => {
      if (doc?.visibilityState === "hidden") onHide();
    };
    doc?.addEventListener("visibilitychange", onVisibility);
    return () => {
      subscription.remove();
      doc?.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
