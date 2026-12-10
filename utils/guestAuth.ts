import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase"; // sesuaikan path supabase kamu

export type GuestCredentials = {
  email: string;
  password: string;
};

const GUEST_EMAIL_KEY = "ingetin_guest_email";
const GUEST_PASSWORD_KEY = "ingetin_guest_password";

export async function saveGuestCredentials(creds: GuestCredentials) {
  await AsyncStorage.setItem(GUEST_EMAIL_KEY, creds.email);
  await AsyncStorage.setItem(GUEST_PASSWORD_KEY, creds.password);
}

export async function getSavedGuestCredentials(): Promise<GuestCredentials | null> {
  const email = await AsyncStorage.getItem(GUEST_EMAIL_KEY);
  const password = await AsyncStorage.getItem(GUEST_PASSWORD_KEY);

  return email && password ? { email, password } : null;
}

export async function clearGuestCredentials() {
  await AsyncStorage.removeItem(GUEST_EMAIL_KEY);
  await AsyncStorage.removeItem(GUEST_PASSWORD_KEY);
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
