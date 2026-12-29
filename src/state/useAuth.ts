import { useState } from "react";
import { Alert } from "react-native";
import {
  firebaseConfigured,
  getIsAdmin,
  markConsentPending,
  saveConsentToProfile,
  sendResetEmail,
  signInWithEmail,
  signInWithProvider,
  signUpWithEmail,
} from "../../lib/firebase";
import type { TranslationKey } from "../../lib/i18n";

/** Sign-in with Google, Apple or email, consent checkboxes and password reset (Firebase Auth). */
export function useAuth({
  text,
  setBusy,
  setNotice,
  setAuthUser,
  setIsAdmin,
  pendingContinuationCharacterId,
  onAuthSuccess,
}: {
  text: (key: TranslationKey) => string;
  setBusy: (busy: boolean) => void;
  setNotice: (message: string) => void;
  setAuthUser: (user: { id: string; email?: string | null } | null) => void;
  setIsAdmin: (isAdmin: boolean) => void;
  pendingContinuationCharacterId: string | null;
  onAuthSuccess: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [consents, setConsents] = useState<boolean[]>([false, false, false, false]);

  async function authenticate(provider: "google" | "apple") {
    if (!firebaseConfigured) {
      setNotice(text("firebaseNotConfigured"));
      return;
    }
    if (!consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("agree"));
      return;
    }
    setBusy(true);
    try {
      await markConsentPending();
      const user = await signInWithProvider(provider);
      if (user) {
        await saveConsentToProfile(consents, user);
        setAuthUser({ id: user.uid, email: user.email });
        setIsAdmin(await getIsAdmin(user));
        if (!pendingContinuationCharacterId) onAuthSuccess();
      }
    } catch (error) {
      console.error(error);
      setNotice(text("loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function authenticateEmail() {
    if (!firebaseConfigured) {
      setNotice(text("firebaseNotConfigured"));
      return;
    }
    if (!email.trim() || password.length < 8 || !consents.every(Boolean)) {
      Alert.alert(text("consentTitle"), text("signUpCheck"));
      return;
    }
    setBusy(true);
    try {
      const user = isSignUp
        ? await signUpWithEmail(email, password, consents)
        : await signInWithEmail(email, password);
      if (!isSignUp) {
        await saveConsentToProfile(consents, user);
      }
      setAuthUser({ id: user.uid, email: user.email });
      setIsAdmin(await getIsAdmin(user));
      if (!pendingContinuationCharacterId) onAuthSuccess();
    } catch (error) {
      console.error(error);
      setNotice(text("loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!firebaseConfigured || !email.trim()) {
      Alert.alert(text("error"), text("enterResetEmail"));
      return;
    }
    try {
      await sendResetEmail(email);
      setNotice(text("resetEmailSent"));
    } catch (error) {
      console.error(error);
      setNotice(text("error"));
    }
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
