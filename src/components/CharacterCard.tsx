import { Pressable, Text, View } from "react-native";
import type { Character } from "../../lib/types";
import { Photo } from "./Photo";
import { styles } from "../styles";
import { Pill } from "./Pill";

export function CharacterCard({
  character,
  wide,
  active,
  isContinuing,
  busy,
  priority = false,
  locked = false,
  onStart,
  chatLabel,
  myFriendLabel,
}: {
  character: Character;
  wide: boolean;
  active: boolean;
  isContinuing: boolean;
  busy: boolean;
  priority?: boolean;
  /** Greyed out and not tappable: a regular user's friend box is full. */
  locked?: boolean;
  onStart: () => void;
  chatLabel: string;
  myFriendLabel: string;
}) {
  const photo = (
    <View style={styles.characterPhotoWrap}>
      <Photo
        source={character.photo}
        style={styles.characterPhoto}
        priority={priority ? "high" : "low"}
        loading={priority ? "eager" : "lazy"}
      />
      <View style={styles.photoCaption}>
        {!wide ? <Text style={styles.photoName}>{character.name}</Text> : null}
        {!wide ? <Text style={styles.photoPersonality}>{character.personality}</Text> : null}
      </View>
      {active ? (
        <View style={styles.statusBadge}>
          <Text style={styles.statusBadgeText}>{myFriendLabel}</Text>
        </View>
      ) : null}
    </View>
  );
  return (
    <View
      style={[styles.characterCard, wide && styles.characterCardWide, locked && styles.characterCardLocked]}
      accessibilityState={{ disabled: locked }}
    >
      {wide ? (
        <View style={styles.characterCardHeading}>
          <Text style={styles.cardTitle}>{character.name}</Text>
          <Text style={styles.muted}>{character.personality}</Text>
        </View>
      ) : null}
      {wide ? photo : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${character.name}, ${chatLabel}`}
          disabled={busy || locked}
          onPress={onStart}
          style={styles.mobilePhotoPressable}
        >
          {photo}
        </Pressable>
      )}
      {wide ? (
        <>
          <Text style={styles.cardBio}>{character.bio}</Text>
          <View style={styles.cardActions}>
            <Pill
              label={chatLabel}
              compact
              variant={isContinuing ? "continuing" : "primary"}
              disabled={busy || locked}
              onPress={onStart}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}
