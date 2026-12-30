import { Modal, Pressable, Text } from "react-native";
import { LANGUAGE_META, LANGUAGE_TO_REGION_PACK, SUPPORTED_LANGUAGES } from "../../lib/config";
import { ChoicePill } from "../components/ChoicePill";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

export function AppDialogs() {
  const {
    modal,
    setModal,
    pendingRechatCharacter,
    setPendingRechatCharacter,
    busy,
    authUser,
    lang,
    chatLang,
    data,
    patchPreferences,
    reportReason,
    setReportReason,
    reportMessageId,
    activeRelationship,
    upgradeReason,
    text,
    startFriend,
    submitReport,
    finishTrial,
    leaveChat,
    setScreen,
  } = useAppContext();
  return (
    <Modal
      visible={modal !== null}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (modal !== "trial") {
          setModal(null);
          setPendingRechatCharacter(null);
        }
      }}
    >
      <Pressable
        style={styles.modalOverlay}
        onPress={() => {
          if (modal !== "trial") {
            setModal(null);
            setPendingRechatCharacter(null);
          }
        }}
      >
        <Pressable style={styles.modalCard} onPress={() => undefined}>
          {modal === "language" ? (
            <>
              <Text style={styles.modalTitle}>{text("selectLanguage")}</Text>
              {SUPPORTED_LANGUAGES.map((code) => {
                const meta = LANGUAGE_META[code];
                return (
                  <ChoicePill
                    key={code}
                    label={`${meta.flag}  ${meta.nativeLabel}`}
                    active={lang === code}
                    onPress={() => {
                      patchPreferences({
                        language: code,
                        ...(chatLang === lang ? { chatLanguage: code } : {}),
                        ...(data.preferences.regionFilter === LANGUAGE_TO_REGION_PACK[lang]
                          ? { regionFilter: LANGUAGE_TO_REGION_PACK[code] }
                          : {}),
                      });
                      setModal(null);
                    }}
                  />
                );
              })}
              <Pill label={text("close")} variant="outline" onPress={() => setModal(null)} />
            </>
          ) : null}
          {modal === "trial" ? (
            <>
              <Text style={styles.modalTitle}>{text("trialEnded")}</Text>
              <Text style={styles.modalSub}>{text("trialEndedSub")}</Text>
              <Text style={styles.modalNote}>{text("friendBoxLimit")}</Text>
              <Pill
                label={text(authUser ? "keepTalking" : "loginToContinue")}
                disabled={busy}
                onPress={() => void finishTrial(true)}
              />
              <Pill
                label={text("findAnother")}
                variant="outline"
                disabled={busy}
                onPress={() => void finishTrial(false)}
              />
              <Pill
                label={`‹ ${text("back")}`}
                variant="outline"
                disabled={busy}
                onPress={() => {
                  setModal(null);
                  leaveChat();
                  setScreen("home");
                }}
              />
            </>
          ) : null}
          {modal === "rechat" && pendingRechatCharacter ? (
            <>
              <Text style={styles.modalTitle}>{text("rechatTitle")}</Text>
              <Text style={styles.modalSub}>{text("rechatSub")}</Text>
              <Pill
                label={text("restartChat")}
                onPress={() => {
                  const character = pendingRechatCharacter;
                  setPendingRechatCharacter(null);
                  setModal(null);
                  void startFriend(character, true);
                }}
              />
              <Pill
                label={text("close")}
                variant="outline"
                onPress={() => {
                  setPendingRechatCharacter(null);
                  setModal(null);
                }}
              />
            </>
          ) : null}
          {modal === "upgrade" ? (
            <>
              <Text style={styles.modalTitle}>
                {text(
                  upgradeReason === "tts"
                    ? "ttsUpgradeTitle"
                    : upgradeReason === "custom_friend"
                      ? "customFriendUpgradeTitle"
                      : upgradeReason === "friends"
                        ? "friendsUpgradeTitle"
                        : "turnUpgradeTitle",
                )}
              </Text>
              <Text style={styles.modalSub}>
                {text(
                  upgradeReason === "tts"
                    ? "ttsUpgradeBody"
                    : upgradeReason === "custom_friend"
                      ? "customFriendUpgradeBody"
                      : upgradeReason === "friends"
                        ? "friendsUpgradeBody"
                        : "turnUpgradeBody",
                )}
              </Text>
              <Pill
                label={text("viewPlans")}
                onPress={() => {
                  setModal(null);
                  setScreen("pricing");
                }}
              />
              <Pill label={text("close")} variant="outline" onPress={() => setModal(null)} />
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
  );
}
