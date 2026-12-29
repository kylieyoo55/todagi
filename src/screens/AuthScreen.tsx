import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { firebaseConfigured } from "../../lib/firebase";
import { GoogleLogo } from "../components/icons/GoogleLogo";
import { PageHeading } from "../components/PageHeading";
import { Pill } from "../components/Pill";
import { SettingsSection } from "../components/SettingsSection";
import { useAppContext } from "../state/AppContext";
import { CONSENT_KEYS } from "../state/appTypes";
import { styles } from "../styles";
import { Footer } from "./Footer";

export function AuthScreen() {
  const {
    wide,
    setScreen,
    pendingContinuationCharacterId,
    busy,
    email,
    setEmail,
    password,
    setPassword,
    isSignUp,
    setIsSignUp,
    consents,
    setConsents,
    text,
    authenticate,
    authenticateEmail,
    resetPassword,
  } = useAppContext();
  return (
    <ScrollView contentContainerStyle={[styles.page, wide && styles.pageNarrow]}>
      <PageHeading
        title={text("login")}
        subtitle={
          pendingContinuationCharacterId
            ? text("continueLoginHint")
            : text("authSub")
        }
      />
      {!firebaseConfigured ? (
        <View style={styles.memoryCard}>
          <Text style={styles.memoryCardBody}>{text("authFirebaseHint")}</Text>
        </View>
      ) : null}
      <SettingsSection title={text("consentTitle")}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consents.every(Boolean) }}
          style={[styles.consentRow, styles.consentAllRow]}
          onPress={() => {
            const next = !consents.every(Boolean);
            setConsents((current) => current.map(() => next));
          }}
        >
          <Text style={styles.consentCheck}>{consents.every(Boolean) ? "☑" : "□"}</Text>
          <Text style={[styles.bodyText, styles.consentAllText]}>{text("agreeAll")}</Text>
        </Pressable>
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text("signInGoogle")}
        disabled={!consents.every(Boolean) || busy}
        onPress={() => void authenticate("google")}
        style={({ pressed }) => [
          styles.googleButton,
          pressed && styles.googleButtonPressed,
          (!consents.every(Boolean) || busy) && styles.googleButtonDisabled,
        ]}
      >
        <View style={styles.googleLogoBadge}>
          <GoogleLogo size={20} />
        </View>
        <Text style={styles.googleButtonText}>{text("signInGoogle")}</Text>
      </Pressable>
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
      <Footer />
    </ScrollView>
  );
}
