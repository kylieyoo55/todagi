import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { type Dispatch, type SetStateAction, useState } from "react";
import type { TranslationKey } from "../../lib/i18n";
import { saveEditableCharacterContent, uploadCharacterPhoto } from "../../lib/supabase";
import type { Character } from "../../lib/types";
import type { CharacterDraft } from "./appTypes";

/** Uploaded friend photos are scaled down to this width (cards show them at most ~360px wide). */
const PHOTO_MAX_WIDTH = 720;

/** Admin editor for a friend's name, gender, personality, intro, speaking style and photo. */
export function useCharacterEditor({
  characterCatalog,
  setCharacterCatalog,
  text,
  setNotice,
}: {
  characterCatalog: Character[];
  setCharacterCatalog: Dispatch<SetStateAction<Character[]>>;
  text: (key: TranslationKey) => string;
  setNotice: (message: string) => void;
}) {
  const [characterDrafts, setCharacterDrafts] = useState<Record<string, CharacterDraft>>({});
  const [photoDrafts, setPhotoDrafts] = useState<Record<string, ImagePicker.ImagePickerAsset>>({});
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [savingCharacterId, setSavingCharacterId] = useState<string | null>(null);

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
        gender: editingCharacter.gender,
      }
    : null;

  function updateCharacterDraft(
    character: Character,
    field: keyof Omit<CharacterDraft, "id">,
    value: CharacterDraft[keyof Omit<CharacterDraft, "id">],
  ) {
    setCharacterDrafts((current) => {
      const existing = current[character.id] ?? {
        id: character.id,
        name: character.name,
        personality: character.personality,
        bio: character.bio,
        toneGuide: character.toneGuide ?? "",
        gender: character.gender,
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
      setNotice(error instanceof Error ? error.message : text("error"));
    }
  }

  async function saveCharacterDraft(character: Character) {
    const draft = characterDrafts[character.id] ?? {
      id: character.id,
      name: character.name,
      personality: character.personality,
      bio: character.bio,
      toneGuide: character.toneGuide ?? "",
      gender: character.gender,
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
        const supportedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        let contentType =
          photoAsset.mimeType && supportedTypes.includes(photoAsset.mimeType)
            ? photoAsset.mimeType
            : "image/jpeg";
        // Store a small JPEG instead of the full camera photo, so it loads fast
        // for every user. GIFs are left alone to keep their animation.
        let uri = photoAsset.uri;
        if (contentType !== "image/gif" && photoAsset.width > PHOTO_MAX_WIDTH) {
          const resized = await ImageManipulator.manipulate(photoAsset.uri)
            .resize({ width: PHOTO_MAX_WIDTH })
            .renderAsync();
          const small = await resized.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
          uri = small.uri;
          contentType = "image/jpeg";
        }
        const response = await fetch(uri);
        if (!response.ok) throw new Error(text("photoReadFailed"));
        const bytes = await response.arrayBuffer();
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
                voice: `${saved.gender}-${item.ageGroup}`,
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

  return {
    characterDrafts,
    setCharacterDrafts,
    photoDrafts,
    setPhotoDrafts,
    editingCharacterId,
    setEditingCharacterId,
    savingCharacterId,
    setSavingCharacterId,
    editingCharacter,
    editingCharacterDraft,
    updateCharacterDraft,
    chooseCharacterPhoto,
    saveCharacterDraft,
  };
}
