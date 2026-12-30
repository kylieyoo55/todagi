import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { AgeGroup, Gender, RegionPack } from "../../lib/types";
import { ChoicePill } from "../components/ChoicePill";
import { Pill } from "../components/Pill";
import { useAppContext } from "../state/AppContext";
import { styles } from "../styles";

const REGION_OPTIONS: Array<[RegionPack, string]> = [
  ["kr", "한국"],
  ["en", "English"],
  ["jp", "日本語"],
  ["zh", "中文"],
  ["id", "ID"],
  ["es", "ES"],
];

export function CustomFriendModal() {
  const {
    customFriendModalOpen,
    setCustomFriendModalOpen,
    editingCustomFriend,
    savingCustomFriend,
    customFriends,
    tierLimits,
    isAdmin,
    saveCustomFriend,
    deleteCustomFriend,
    openUpgrade,
    text,
  } = useAppContext();

  const [name, setName] = useState("");
  const [personality, setPersonality] = useState("");
  const [bio, setBio] = useState("");
  const [toneGuide, setToneGuide] = useState("");
  const [gender, setGender] = useState<Gender>("female");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("twenties");
  const [regionPack, setRegionPack] = useState<RegionPack>("kr");
  const [photoDraft, setPhotoDraft] = useState<{ uri: string; mimeType: string } | null>(null);

  useEffect(() => {
    if (!customFriendModalOpen) return;
    if (editingCustomFriend) {
      setName(editingCustomFriend.name);
      setPersonality(editingCustomFriend.personality);
      setBio(editingCustomFriend.bio);
      setToneGuide(editingCustomFriend.toneGuide ?? "");
      setGender(editingCustomFriend.gender);
      setAgeGroup(editingCustomFriend.ageGroup);
      setRegionPack(editingCustomFriend.regionPack);
    } else {
      setName("");
      setPersonality("");
      setBio("");
      setToneGuide("");
      setGender("female");
      setAgeGroup("twenties");
      setRegionPack("kr");
    }
    setPhotoDraft(null);
  }, [customFriendModalOpen, editingCustomFriend]);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setPhotoDraft({
      uri: asset.uri,
      mimeType: asset.mimeType ?? "image/jpeg",
    });
  }

  const isPreviewOnly = !isAdmin && tierLimits.customCharacterLimit <= 0;
  const previewPhotoSource = photoDraft
    ? { uri: photoDraft.uri }
    : editingCustomFriend?.photo ?? require("../../assets/logo-mark.png");

  return (
    <Modal
      visible={customFriendModalOpen}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={() => setCustomFriendModalOpen(false)}
    >
      <View style={styles.editorPage}>
        <View style={styles.editorModalHeader}>
          <Pressable onPress={() => setCustomFriendModalOpen(false)}>
            <Text style={styles.linkText}>‹ {text("close")}</Text>
          </Pressable>
          <Text style={styles.editorModalTitle}>
            {text(editingCustomFriend ? "editCustomFriend" : "createCustomFriend")}
          </Text>
          <View style={styles.editorHeaderSpacer} />
        </View>
        <ScrollView
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
        >
          {isPreviewOnly ? (
            <Pressable
              style={styles.previewBanner}
              onPress={() => {
                setCustomFriendModalOpen(false);
                openUpgrade("custom_friend");
              }}
            >
              <Text style={styles.previewBannerText}>{text("customFriendPreviewNote")}</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>
              {`${text("myCustomFriends")}: ${customFriends.length} / ${isAdmin ? "∞" : tierLimits.customCharacterLimit}`}
            </Text>
          )}

          <View style={styles.editorPhotoSection}>
            <Image source={previewPhotoSource} style={styles.editorPhoto} />
            <Pill
              label={photoDraft ? text("choosePhotoAgain") : text("choosePhoto")}
              variant="outline"
              onPress={() => void pickPhoto()}
            />
            <Text style={styles.muted}>{text("photoLimits")}</Text>
          </View>

          <Text style={styles.choiceLabel}>{text("customFriendName")}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={30}
            placeholder="e.g. 소담 / Alex"
            style={styles.field}
          />

          <Text style={styles.choiceLabel}>{text("fieldGender")}</Text>
          <View style={styles.filterRowCompact}>
            <ChoicePill
              label={text("genderFemale")}
              active={gender === "female"}
              onPress={() => setGender("female")}
            />
            <ChoicePill
              label={text("genderMale")}
              active={gender === "male"}
              onPress={() => setGender("male")}
            />
          </View>

          <Text style={styles.choiceLabel}>{text("friendAge")}</Text>
          <View style={styles.filterRowCompact}>
            <ChoicePill label={text("teen")} active={ageGroup === "teen"} onPress={() => setAgeGroup("teen")} />
            <ChoicePill label={text("twenties")} active={ageGroup === "twenties"} onPress={() => setAgeGroup("twenties")} />
            <ChoicePill label={text("forties")} active={ageGroup === "forties"} onPress={() => setAgeGroup("forties")} />
          </View>

          <Text style={styles.choiceLabel}>{text("customFriendRegion")}</Text>
          <View style={styles.filterRowCompact}>
            {REGION_OPTIONS.map(([code, label]) => (
              <ChoicePill
                key={code}
                label={label}
                active={regionPack === code}
                onPress={() => setRegionPack(code)}
              />
            ))}
          </View>

          <Text style={styles.choiceLabel}>{text("customFriendPersonality")}</Text>
          <TextInput
            value={personality}
            onChangeText={setPersonality}
            maxLength={120}
            placeholder="따뜻함 · 유머 · 영화 좋아함"
            style={styles.field}
          />

          <Text style={styles.choiceLabel}>{text("customFriendBio")}</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            maxLength={300}
            multiline
            placeholder="오늘 하루 어땠어? 편하게 다 들려줘!"
            style={[styles.field, styles.adminMultilineField]}
          />

          <Text style={styles.choiceLabel}>{text("customFriendTone")}</Text>
          <TextInput
            value={toneGuide}
            onChangeText={setToneGuide}
            maxLength={800}
            multiline
            placeholder="친근한 반말, 현실적인 조언, 가끔 장난기 있게 반응..."
            style={[styles.field, styles.adminMultilineField]}
          />

          <Pill
            label={
              isPreviewOnly
                ? text("upgradeNow")
                : savingCustomFriend
                  ? text("saving")
                  : text("customFriendSave")
            }
            disabled={!isPreviewOnly && (!name.trim() || savingCustomFriend)}
            onPress={() => {
              if (isPreviewOnly) {
                setCustomFriendModalOpen(false);
                openUpgrade("custom_friend");
                return;
              }
              void saveCustomFriend(
                {
                  id: editingCustomFriend?.id,
                  name: name.trim(),
                  personality: personality.trim(),
                  bio: bio.trim(),
                  toneGuide: toneGuide.trim(),
                  gender,
                  ageGroup,
                  regionPack,
                  photoUrl: editingCustomFriend?.photoUrl ?? null,
                },
                photoDraft,
              );
            }}
          />

          {editingCustomFriend ? (
            <Pill
              label={text("deleteCustomFriend")}
              variant="danger"
              disabled={savingCustomFriend}
              onPress={() => {
                Alert.alert(text("deleteCustomFriend"), text("confirmDeleteCustomFriend"), [
                  { text: text("close"), style: "cancel" },
                  {
                    text: text("deleteCustomFriend"),
                    style: "destructive",
                    onPress: () => void deleteCustomFriend(editingCustomFriend.id),
                  },
                ]);
              }}
            />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
