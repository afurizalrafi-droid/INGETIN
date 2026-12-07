import { useState } from "react";
import * as WebBrowser from "expo-web-browser";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { supabase } from "../utils/supabase";

WebBrowser.maybeCompleteAuthSession();

export default function AuthScreen() {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  
  async function handleAuth() {
    if (!email.trim() || !password) {
      Alert.alert("Data belum lengkap", "Isi email dan password.");
      return;
    }

    if (isRegister && !name.trim()) {
      Alert.alert("Nama belum diisi", "Masukkan nama kamu.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Password terlalu pendek", "Minimal 6 karakter.");
      return;
    }

    try {
      setLoading(true);

      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: name.trim() },
          },
        });

        if (error) throw error;

        if (!data.session) {
          Alert.alert(
            "Registrasi berhasil",
            "Silakan cek email untuk konfirmasi akun sebelum login."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
      }
    } catch (error: any) {
      console.log("SUPABASE AUTH ERROR:", error);
      Alert.alert("Gagal", error.message || "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleAuth() {
    try {
      setLoading(true);

      const redirectTo = "ingetin://google-auth";

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { prompt: "select_account" },
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error("URL Google Login tidak ditemukan.");

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        redirectTo
      );

      if (result.type !== "success") return;

      const callbackUrl = new URL(result.url);
      const code = callbackUrl.searchParams.get("code");

      if (code) {
        const { error: sessionError } =
          await supabase.auth.exchangeCodeForSession(code);
        if (sessionError) throw sessionError;
      } else {
        const params = new URLSearchParams(callbackUrl.hash.substring(1));
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");

        if (!access_token || !refresh_token) {
          throw new Error("Token login Google tidak ditemukan.");
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token,
          refresh_token,
        });

        if (sessionError) throw sessionError;
      }
    } catch (error: any) {
      Alert.alert("Google Login Gagal", error.message);
    } finally {
      setLoading(false);
    }
  }


  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView
        style={s.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={s.content}>
          <Text style={s.brand}>INGETIN</Text>
          <Text style={s.title}>
            {isRegister ? "Buat akun baru." : "Selamat datang kembali."}
          </Text>
          <Text style={s.subtitle}>
            {isRegister
              ? "Mulai perjalanan produktifmu bersama INGETIN."
              : "Masuk untuk melanjutkan aktivitasmu."}
          </Text>

          {isRegister && (
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Nama lengkap"
              placeholderTextColor="#7E887D"
              style={s.input}
              autoCapitalize="words"
            />
          )}

          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor="#7E887D"
            style={s.input}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor="#7E887D"
            style={s.input}
            secureTextEntry
          />

          <Pressable
            onPress={handleAuth}
            disabled={loading}
            style={[s.button, loading && { opacity: 0.6 }]}
          >
            <Text style={s.buttonText}>
              {loading
                ? "Memproses..."
                : isRegister
                  ? "Daftar akun"
                  : "Masuk"}
            </Text>
          </Pressable>
          <Pressable
  onPress={handleGoogleAuth}
  disabled={loading}
  style={[s.googleButton, loading && { opacity: 0.6 }]}
>
  <Text style={s.googleButtonText}>
    Lanjutkan dengan Google
  </Text>
</Pressable>
          <Pressable
            onPress={() => setIsRegister(!isRegister)}
            style={s.switchButton}
          >
            <Text style={s.switchText}>
              {isRegister
                ? "Sudah punya akun? Masuk"
                : "Belum punya akun? Daftar"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
    googleButton: {
  backgroundColor: "#FFFFFF",
  borderWidth: 1,
  borderColor: "#DADDD7",
  padding: 15,
  borderRadius: 12,
  alignItems: "center",
  marginTop: 12,
},
googleButtonText: {
  color: "#26352C",
  fontWeight: "700",
},
  safe: {
    flex: 1,
    backgroundColor: "#F4F3EC",
  },
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 25,
  },
  content: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 23,
  },
  brand: {
    color: "#405B49",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 4,
    marginBottom: 28,
  },
  title: {
    color: "#26352C",
    fontSize: 27,
    fontWeight: "800",
  },
  subtitle: {
    color: "#7E887D",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 25,
  },
  input: {
    backgroundColor: "#F4F5F0",
    borderRadius: 12,
    padding: 14,
    color: "#26352C",
    fontSize: 14,
    marginBottom: 13,
  },
  button: {
    backgroundColor: "#405B49",
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 5,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  switchButton: {
    alignItems: "center",
    paddingTop: 20,
  },
  switchText: {
    color: "#405B49",
    fontSize: 13,
    fontWeight: "700",
  },
});
