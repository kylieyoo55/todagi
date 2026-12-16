import { Modal, Pressable, Text } from "react-native";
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
    reportReason,
    setReportReason,
    reportMessageId,
    activeRelationship,
    text,
    startFriend,
    submitReport,
    finishTrial,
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
        {modal === "trial" ? (
          <>
            <Text style={styles.modalTitle}>{text("trialEnded")}</Text>
            <Text style={styles.modalSub}>
              {text("trialEndedSub")}
            </Text>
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
