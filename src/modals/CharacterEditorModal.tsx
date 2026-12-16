import { Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ChoicePill } from "../components/ChoicePill";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

export function CharacterEditorModal() {
  const {
    characterRowIds,
    photoDrafts,
    setEditingCharacterId,
    savingCharacterId,
    editingCharacter,
    editingCharacterDraft,
    updateCharacterDraft,
    chooseCharacterPhoto,
    saveCharacterDraft,
    text,
  } = useAppContext();
  return (
  <Modal
    visible={editingCharacter !== null && editingCharacterDraft !== null}
    animationType="slide"
    presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
    onRequestClose={() => setEditingCharacterId(null)}
  >
    <View style={styles.editorPage}>
      <View style={styles.editorModalHeader}>
        <Pressable onPress={() => setEditingCharacterId(null)}>
          <Text style={styles.linkText}>‹ {text("backToList")}</Text>
        </Pressable>
        <Text style={styles.editorModalTitle}>{text("editCharacter")}</Text>
        <View style={styles.editorHeaderSpacer} />
      </View>
      {editingCharacter && editingCharacterDraft ? (
        <ScrollView
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.editorPhotoSection}>
            <Image
              source={
                photoDrafts[editingCharacter.id]
                  ? { uri: photoDrafts[editingCharacter.id].uri }
                  : editingCharacter.photo
              }
              style={styles.editorPhoto}
            />
            <Pill
              label={photoDrafts[editingCharacter.id] ? text("choosePhotoAgain") : text("choosePhoto")}
              variant="outline"
              onPress={() => void chooseCharacterPhoto(editingCharacter.id)}
            />
            <Text style={styles.muted}>{text("photoLimits")}</Text>
            <Text style={styles.muted}>{text("photoUploadsOnSave")}</Text>
          </View>
          <Text style={styles.choiceLabel}>{text("fieldName")}</Text>
          <TextInput
            value={editingCharacterDraft.name}
            onChangeText={(value) => updateCharacterDraft(editingCharacter, "name", value)}
            maxLength={40}
            style={styles.field}
          />
          <Text style={styles.choiceLabel}>{text("fieldGender")}</Text>
          <View style={styles.filterRow}>
            <ChoicePill
              label={text("genderMale")}
              active={editingCharacterDraft.gender === "male"}
              onPress={() => updateCharacterDraft(editingCharacter, "gender", "male")}
            />
            <ChoicePill
              label={text("genderFemale")}
              active={editingCharacterDraft.gender === "female"}
              onPress={() => updateCharacterDraft(editingCharacter, "gender", "female")}
            />
          </View>
          <Text style={styles.choiceLabel}>{text("fieldPersonality")}</Text>
          <TextInput
            value={editingCharacterDraft.personality}
            onChangeText={(value) => updateCharacterDraft(editingCharacter, "personality", value)}
            maxLength={200}
            style={styles.field}
          />
          <Text style={styles.choiceLabel}>{text("fieldBio")}</Text>
          <TextInput
            value={editingCharacterDraft.bio}
            onChangeText={(value) => updateCharacterDraft(editingCharacter, "bio", value)}
            maxLength={500}
            multiline
            style={[styles.field, styles.adminMultilineField]}
          />
          <Text style={styles.choiceLabel}>{text("fieldToneGuide")}</Text>
          <TextInput
            value={editingCharacterDraft.toneGuide}
            onChangeText={(value) => updateCharacterDraft(editingCharacter, "toneGuide", value)}
            maxLength={1000}
            multiline
            style={[styles.field, styles.adminMultilineField]}
          />
          <Pill
            label={savingCharacterId === editingCharacter.id ? text("saving") : text("saveChanges")}
            disabled={
              !characterRowIds.includes(editingCharacter.id) ||
              !editingCharacterDraft.name.trim() ||
              savingCharacterId !== null
            }
            onPress={() => void saveCharacterDraft(editingCharacter)}
          />
        </ScrollView>
      ) : null}
    </View>
  </Modal>
  );
}
