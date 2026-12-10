import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { supabase } from "../utils/supabase"; // sesuaikan path supabase kamu

export type GuestCredentials = {
  email: string;
  password: string;
};

const GUEST_EMAIL_KEY = "ingetin_guest_email";
const GUEST_PASSWORD_KEY = "ingetin_guest_password";

export async function saveGuestCredentials(creds: GuestCredentials) {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(GUEST_EMAIL_KEY, creds.email);
    await AsyncStorage.setItem(GUEST_PASSWORD_KEY, creds.password);
  } else {
    await SecureStore.setItemAsync(GUEST_EMAIL_KEY, creds.email);
    await SecureStore.setItemAsync(GUEST_PASSWORD_KEY, creds.password);
  }
}

export async function getSavedGuestCredentials(): Promise<GuestCredentials | null> {
  const email =
    Platform.OS === "web"
      ? await AsyncStorage.getItem(GUEST_EMAIL_KEY)
      : await SecureStore.getItemAsync(GUEST_EMAIL_KEY);
  const password =
    Platform.OS === "web"
      ? await AsyncStorage.getItem(GUEST_PASSWORD_KEY)
      : await SecureStore.getItemAsync(GUEST_PASSWORD_KEY);

  if (email && password) {
    return { email, password };
  }
  return null;
}

export async function clearGuestCredentials() {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(GUEST_EMAIL_KEY);
    await AsyncStorage.removeItem(GUEST_PASSWORD_KEY);
  } else {
    await SecureStore.deleteItemAsync(GUEST_EMAIL_KEY);
    await SecureStore.deleteItemAsync(GUEST_PASSWORD_KEY);
  }
}

export async function loginAsAutoGuest(): Promise<{
  credentials: GuestCredentials;
}> {
  const saved = await getSavedGuestCredentials();

  if (saved) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: saved.email,
      password: saved.password,
    });
    if (!error && data.session) {
      return { credentials: saved };
    }
    await clearGuestCredentials();
  }

  const randomId = Math.floor(1000 + Math.random() * 9000);
  const timestamp = Date.now().toString().slice(-4);
  const guestEmail = `tamu_${randomId}${timestamp}@guest.ingetin.app`;
  const guestPassword = `Guest#${Math.random().toString(36).slice(-10)}!`;

  const { error: signUpError } = await supabase.auth.signUp({
    email: guestEmail,
    password: guestPassword,
    options: {
      data: {
        display_name: `Tamu_${randomId}`,
        is_guest: true,
      },
    },
  });

  if (signUpError) throw signUpError;

  const credentials = { email: guestEmail, password: guestPassword };
  await saveGuestCredentials(credentials);

  return { credentials };
}
