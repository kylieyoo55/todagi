import { useState } from "react";
import { Alert } from "react-native";
import type { TranslationKey } from "../../lib/i18n";
import { getIsAdmin, markConsentPending, saveConsentToProfile, signInWithProvider, supabase } from "../../lib/supabase";
import type { ScreenName } from "./appTypes";

/** Sign-in with Google, Apple or email, the consent checkboxes and password reset. */
export function useAuth({
  text,
  setBusy,
  setNotice,
  setScreen,
  setAuthUser,
  setIsAdmin,
  pendingContinuationCharacterId,
}: {
  text: (key: TranslationKey) => string;
  setBusy: (busy: boolean) => void;
  setNotice: (message: string) => void;
  setScreen: (screen: ScreenName) => void;
  setAuthUser: (user: { id: string; email?: string } | null) => void;
  setIsAdmin: (isAdmin: boolean) => void;
  pendingContinuationCharacterId: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [consents, setConsents] = useState<boolean[]>([false, false, false, false]);

  async function authenticate(provider: "google" | "apple") {
    if (!consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("agree"));
      return;
    }
    setBusy(true);
    try {
      // On web the page leaves for the provider and the lines below never run,
      // so remember the consent and save it when the user comes back.
      await markConsentPending();
      const session = await signInWithProvider(provider);
      if (session?.user) {
        await saveConsentToProfile(consents);
        setAuthUser({ id: session.user.id, email: session.user.email });
        setIsAdmin(await getIsAdmin(session.user.id));
        if (!pendingContinuationCharacterId) setScreen("home");
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function authenticateEmail() {
    if (!supabase) {
      Alert.alert(text("error"), text("supabaseNotConfigured"));
      return;
    }
    if (!email.trim() || password.length < 8 || !consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("signUpCheck"));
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
        if (!pendingContinuationCharacterId) setScreen("home");
      } else {
        setNotice(text("checkEmail"));
      }
    } catch (error) {
      Alert.alert(text("error"), error instanceof Error ? error.message : text("error"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!supabase || !email.trim()) {
      Alert.alert(text("error"), text("enterResetEmail"));
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) Alert.alert(text("error"), error.message);
    else setNotice(text("resetEmailSent"));
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    isSignUp,
    setIsSignUp,
    consents,
    setConsents,
    authenticate,
    authenticateEmail,
    resetPassword,
  };
}
