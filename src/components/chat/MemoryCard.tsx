import { useState } from "react";
import { Pressable, Text } from "react-native";
import { useAppContext } from "../../state/AppContext";
import { styles } from "../../styles";

/** Tap to see the key points the friend remembers from earlier chats. */
export function MemoryCard({ memory }: { memory: string }) {
  const { text } = useAppContext();
  const [open, setOpen] = useState(false);
  if (!memory) return null;
  return (
    <Pressable onPress={() => setOpen((value) => !value)} style={styles.memoryCard}>
      <Text style={styles.memoryCardTitle}>{open ? text("memoryChipHide") : text("memoryChip")}</Text>
      {open ? <Text style={styles.memoryCardBody}>{memory}</Text> : null}
    </Pressable>
  );
}
