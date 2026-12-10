import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import type { Session } from "@supabase/supabase-js";
import AuthScreen from "../components/AuthScreen";
import { supabase } from "../utils/supabase";

import {
  clearGuestCredentials,
  getSavedGuestCredentials,
  type GuestCredentials,
} from "../utils/guestAuth";
import DateTimePicker from "@react-native-community/datetimepicker";

import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { ComponentProps } from "react";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { localDb as db } from "../utils/localDb";
import CountdownTab, {
  getRemaining,
  type Countdown,
} from "../components/CountdownTab";
import {
  requestNotificationPermission,
  scheduleTaskReminders,
  cancelTaskReminders,
  scheduleHabitReminder,
  cancelHabitReminder,
  tesNotifikasi,
} from "../utils/notifications";

type Task = {
  id: number;
  title: string;
  completed: number;
  priority: string;
  category: string;
  due_date: string | null;
};

type TimePeriod = "Pagi" | "Siang" | "Sore" | "Malam";

type Habit = {
  id: number;
  title: string;
  frequency: string;
  time_of_day?: TimePeriod;
  icon?: string | null;
};

type HabitLog = {
  habit_id: number;
  log_date: string;
};

type SharedProfileSummary = {
  display_name: string;
  username: string;
  avatar_url?: string | null;
};

type SharedTask = {
  id: string;
  title: string;
  task_mode?: "individu" | "kelompok" | null;
  completed: boolean;
  completed_at: string | null;
  completed_by: string[];
  creator_id: string;
  member_ids: string[];
  created_at?: string;
};

type FriendItem = {
  id: string;
  friend_id: string;
  display_name: string;
  username: string;
  avatar_url?: string | null;
};

type Tab =
  | "Hari Ini"
  | "Tugas"
  | "Habit"
  | "Rapor"
  | "Hitung mundur"
  | "Pengaturan";

type ThemeMode = "Light" | "Dark";
type TaskFilter = "Semua" | "Aktif" | "Selesai" | "Terlambat";

const TABS: Tab[] = [
  "Hari Ini",
  "Tugas",
  "Habit",
  "Rapor",
  "Hitung mundur",
  "Pengaturan",
];

type IconName = ComponentProps<typeof Ionicons>["name"];

const TAB_ICONS: IconName[] = [
  "home-outline",
  "checkbox-outline",
  "repeat-outline",
  "stats-chart-outline",
  "hourglass-outline",
  "settings-outline",
];

const TAB_ICONS_ACTIVE: IconName[] = [
  "home",
  "checkbox",
  "repeat",
  "stats-chart",
  "hourglass",
  "settings",
];

const SHARED_TASK_XP = 50;
const SHARED_STREAK_BONUS_PER_DAY = 5;

const today = () => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

function toLocalDateIso(isoTimestamp: string): string | null {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return null;
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

const normalizeUsername = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]/g, "");

function friendlyDbError(err: any, fallback = "Terjadi kesalahan."): string {
  switch (err?.code) {
    case "23505":
      return "Data ini sudah ada (duplikat).";
    case "23503":
      return "Akun yang dituju tidak ditemukan di database.";
    case "23514":
      return "Data tidak memenuhi aturan database (cek format username/judul).";
    case "42501":
      return "Akses ditolak database. Jalankan ingetin_social_fix.sql (GRANT/RLS) di Supabase.";
    case "42P01":
      return "Tabel belum ada di database. Jalankan ingetin_social_fix.sql.";
    case "42703":
      return "Struktur kolom tabel belum sesuai. Jalankan ingetin_social_fix.sql.";
    default:
      return err?.message || fallback;
  }
}

type AccentName = "Indigo" | "Biru Laut" | "Violet" | "Grafit" | "WhatsApp";
type NeutralFamily = "slate" | "graphite" | "whatsapp";

type NeutralTokens = Pick<
  Palette,
  "bg" | "surface" | "surface2" | "text" | "muted" | "line" | "input"
>;

type AccentModeTokens = Pick<
  Palette,
  "primary" | "accent" | "onPrimary" | "info"
>;

type SemanticTokens = Pick<
  Palette,
  | "danger"
  | "dangerSoft"
  | "warning"
  | "warningSoft"
  | "success"
  | "streak"
  | "overlay"
  | "shadow"
>;

type AccentDefinition = {
  neutral: NeutralFamily;
  Light: AccentModeTokens;
  Dark: AccentModeTokens;
};

type Palette = {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  primary: string;
  accent: string;
  input: string;
  onPrimary: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  info: string;
  streak: string;
  overlay: string;
  shadow: string;
};

const ACCENT_STORAGE_KEY = "ingetin_accent";

const NEUTRALS: Record<NeutralFamily, Record<ThemeMode, NeutralTokens>> = {
  slate: {
    Light: {
      bg: "#F7F8FB",
      surface: "#FFFFFF",
      surface2: "#EEF0F6",
      text: "#12151F",
      muted: "#667085",
      line: "#E3E6EF",
      input: "#F1F3F8",
    },
    Dark: {
      bg: "#0E1015",
      surface: "#161922",
      surface2: "#1F2330",
      text: "#E9ECF5",
      muted: "#8A93A8",
      line: "#262B3A",
      input: "#1C202B",
    },
  },
  graphite: {
    Light: {
      bg: "#F7F7F5",
      surface: "#FFFFFF",
      surface2: "#EEEDEA",
      text: "#1A1A18",
      muted: "#6B6A64",
      line: "#E4E2DD",
      input: "#F2F1EE",
    },
    Dark: {
      bg: "#111110",
      surface: "#1A1A18",
      surface2: "#242422",
      text: "#ECEBE6",
      muted: "#98968D",
      line: "#2B2A27",
      input: "#20201E",
    },
  },
  whatsapp: {
    Light: {
      bg: "#F0F2F5",
      surface: "#FFFFFF",
      surface2: "#E9EDEF",
      text: "#111B21",
      muted: "#5E6E77",
      line: "#E1E6E8",
      input: "#F0F2F5",
    },
    Dark: {
      bg: "#111B21",
      surface: "#202C33",
      surface2: "#2A3942",
      text: "#E9EDEF",
      muted: "#8696A0",
      line: "#2A3942",
      input: "#2A3942",
    },
  },
};

const ACCENTS: Record<AccentName, AccentDefinition> = {
  Indigo: {
    neutral: "slate",
    Light: {
      primary: "#4F46E5",
      accent: "#ECEEFF",
      onPrimary: "#FFFFFF",
      info: "#0891B2",
    },
    Dark: {
      primary: "#8C95FF",
      accent: "#232850",
      onPrimary: "#0B0D26",
      info: "#22B8CF",
    },
  },
  "Biru Laut": {
    neutral: "slate",
    Light: {
      primary: "#2563EB",
      accent: "#E6EEFF",
      onPrimary: "#FFFFFF",
      info: "#0891B2",
    },
    Dark: {
      primary: "#6EA2FF",
      accent: "#1B2A4D",
      onPrimary: "#071326",
      info: "#22B8CF",
    },
  },
  Violet: {
    neutral: "slate",
    Light: {
      primary: "#7C3AED",
      accent: "#F1EAFE",
      onPrimary: "#FFFFFF",
      info: "#0891B2",
    },
    Dark: {
      primary: "#B79CFF",
      accent: "#2A2050",
      onPrimary: "#160B33",
      info: "#22B8CF",
    },
  },
  Grafit: {
    neutral: "graphite",
    Light: {
      primary: "#B45309",
      accent: "#FBF0DF",
      onPrimary: "#FFFFFF",
      info: "#0891B2",
    },
    Dark: {
      primary: "#F5A524",
      accent: "#3A2B10",
      onPrimary: "#1F1400",
      info: "#22B8CF",
    },
  },
  WhatsApp: {
    neutral: "whatsapp",
    Light: {
      primary: "#008069",
      accent: "#D9FDD3",
      onPrimary: "#FFFFFF",
      info: "#5B5BD6",
    },
    Dark: {
      primary: "#00A884",
      accent: "#005C4B",
      onPrimary: "#0B141A",
      info: "#9AA0FF",
    },
  },
};

const ACCENT_NAMES: AccentName[] = [
  "Indigo",
  "Biru Laut",
  "Violet",
  "Grafit",
  "WhatsApp",
];

const SEMANTIC_TOKENS: Record<ThemeMode, SemanticTokens> = {
  Light: {
    danger: "#C2413A",
    dangerSoft: "#FBEAE8",
    warning: "#A66A0B",
    warningSoft: "#FBF0D8",
    success: "#1b8a5f7b",
    streak: "#D9622B",
    overlay: "rgba(10,18,14,0.50)",
    shadow: "#0B1F16",
  },
  Dark: {
    danger: "#F0807A",
    dangerSoft: "#3A1F1E",
    warning: "#E0B050",
    warningSoft: "#3A2F16",
    success: "#4FC79B",
    streak: "#F08A57",
    overlay: "rgba(0,0,0,0.65)",
    shadow: "#000000",
  },
};

function isAccentName(value: string | null): value is AccentName {
  return (
    value === "Indigo" ||
    value === "Biru Laut" ||
    value === "Violet" ||
    value === "Grafit" ||
    value === "WhatsApp"
  );
}

function buildPalette(mode: ThemeMode, accent: AccentName): Palette {
  const accentDef = ACCENTS[accent];
  return {
    mode,
    ...NEUTRALS[accentDef.neutral][mode],
    ...accentDef[mode],
    ...SEMANTIC_TOKENS[mode],
  };
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) {
        setSession(session);
        setAuthLoading(false);
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const currentUserId = session?.user?.id ?? null;

  const [tab, setTab] = useState<Tab>("Hari Ini");
  const [theme, setTheme] = useState<ThemeMode>("Light");
  const [accent, setAccent] = useState<AccentName>("Indigo");
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [countdowns, setCountdowns] = useState<Countdown[]>([]);

  const [doneHabits, setDoneHabits] = useState<number[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);

  const [taskTitle, setTaskTitle] = useState("");
  const [habitTitle, setHabitTitle] = useState("");
  const [habitTimeOfDay, setHabitTimeOfDay] = useState<TimePeriod>("Pagi");
  const [showHabitPresets, setShowHabitPresets] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(
    today()
  );
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editHabitTitle, setEditHabitTitle] = useState("");
  const [editHabitTime, setEditHabitTime] = useState<TimePeriod>("Pagi");
  const [editHabitIcon, setEditHabitIcon] = useState<string>("💧");

  const HABIT_ICON_CHOICES = [
    "💧",
    "🕌",
    "🏃",
    "📚",
    "🌙",
    "🛏️",
    "💻",
    "🎯",
    "🌱",
    "✨",
  ];

  function openEditHabit(h: Habit) {
    const paletteItem = getHabitVisual(h.title, h.id, h.icon);
    setEditingHabit(h);
    setEditHabitTitle(h.title);
    setEditHabitTime(h.time_of_day ?? "Pagi");
    setEditHabitIcon(paletteItem.icon);
  }

  async function saveEditHabit() {
    if (!editingHabit) return;
    const cleanTitle = editHabitTitle.trim();
    if (!cleanTitle) {
      Alert.alert("Nama kosong", "Nama habit tidak boleh kosong.");
      return;
    }
    await db.runAsync(
      "UPDATE habits SET title = ?, time_of_day = ?, icon = ? WHERE id = ?",
      cleanTitle,
      editHabitTime,
      editHabitIcon,
      editingHabit.id
    );
    setEditingHabit(null);
    await load();
  }

  const HABIT_PRESETS: { title: string; time: TimePeriod; icon: string }[] = [
    { title: "Minum air 8 gelas", time: "Pagi", icon: "💧" },
    { title: "Rapikan tempat tidur", time: "Pagi", icon: "🛏️" },
    { title: "Fokus kerja / belajar 1 jam", time: "Siang", icon: "💻" },
    { title: "Istirahat mata 10 menit", time: "Siang", icon: "👀" },
    { title: "Olahraga ringan 15 menit", time: "Sore", icon: "🏃" },
    { title: "Evaluasi progres hari ini", time: "Sore", icon: "📝" },
    { title: "Baca 10 halaman buku", time: "Malam", icon: "📚" },
    { title: "Tidur sebelum 23.00", time: "Malam", icon: "🌙" },
  ];

  const [priority, setPriority] = useState("Normal");
  const [category, setCategory] = useState("Kuliah");
  const [dueDate, setDueDate] = useState("");

  const [customUsername, setCustomUsername] = useState<string | null>(null);
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState("");
  const [savingUsername, setSavingUsername] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("Semua");

  const [quickInput, setQuickInput] = useState("");
  const [showCompletedHabits, setShowCompletedHabits] = useState(false);
  const [habitViewMode, setHabitViewMode] = useState<"Minggu" | "Bulan">(
    "Minggu"
  );

  const currentWeekDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMonday);
    const dayNames = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
    const result = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      const iso = local.toISOString().slice(0, 10);
      result.push({
        label: dayNames[i],
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString("id-ID", { month: "short" }),
        iso,
        isToday: iso === today(),
        isFuture: iso > today(),
      });
    }
    return result;
  }, []);

  const [countdownNow, setCountdownNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const [sharedTasks, setSharedTasks] = useState<SharedTask[]>([]);
  const [sharedProfileMap, setSharedProfileMap] = useState<
    Record<string, SharedProfileSummary>
  >({});
  const [sharedTitle, setSharedTitle] = useState("");
  const [sharedTaskMode, setSharedTaskMode] = useState<"individu" | "kelompok">(
    "individu"
  );
  const [targetFriendUsername, setTargetFriendUsername] = useState("");
  const [sharingLoading, setSharingLoading] = useState(false);

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [addFriendUsernameInput, setAddFriendUsernameInput] = useState("");
  const [friendLoading, setFriendLoading] = useState(false);

  const c = useMemo(() => buildPalette(theme, accent), [theme, accent]);
  const styles = useMemo(() => makeStyles(c), [c]);

  const isSecuredGuestAccount =
    session?.user?.user_metadata?.guest_account === true;
  const isGuestUser = Boolean(
    !isSecuredGuestAccount &&
      (session?.user?.is_anonymous ||
        (session?.user?.email?.endsWith("@guest.ingetin.app") &&
          session?.user?.user_metadata?.is_guest !== false) ||
        session?.user?.user_metadata?.is_guest === true)
  );

  const [guestCredentials, setGuestCredentials] =
    useState<GuestCredentials | null>(null);
  const [showGuestPassword, setShowGuestPassword] = useState(false);

  useEffect(() => {
    let active = true;
    if (!session || !isGuestUser) {
      setGuestCredentials(null);
      return;
    }
    getSavedGuestCredentials().then((creds) => {
      if (!active) return;
      if (creds && creds.email === session.user?.email) {
        setGuestCredentials(creds);
      } else if (session.user?.email) {
        setGuestCredentials({
          email: session.user.email,
          password: creds?.password || "(tersimpan di sesi perangkat)",
        });
      }
    });
    return () => {
      active = false;
    };
  }, [session, isGuestUser]);

  const userMeta = session?.user?.user_metadata;
  const emailPrefix = session?.user?.email?.split("@")[0] || "";
  const googleFullName = String(
    userMeta?.full_name || userMeta?.name || ""
  ).trim();
  const customDisplayName = String(userMeta?.display_name || "").trim();
  const userName =
    customDisplayName ||
    googleFullName ||
    emailPrefix ||
    "Pengguna INGETIN";
  const fallbackUsername = currentUserId
    ? currentUserId.slice(0, 8).toLowerCase()
    : "-";
  const activeUsername = customUsername || fallbackUsername;

  const [editingName, setEditingName] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [guestPasswordInput, setGuestPasswordInput] = useState("");
  const [guestPasswordConfirm, setGuestPasswordConfirm] = useState("");
  const [savingGuestPassword, setSavingGuestPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadOwnProfileUsername = useCallback(async () => {
    if (!currentUserId) {
      setCustomUsername(null);
      setAvatarUrl(null);
      return;
    }
    let { data, error } = await supabase
      .from("profiles")
      .select("display_name, username, friend_code, avatar_url")
      .eq("id", currentUserId)
      .maybeSingle();

    if (error?.code === "42703") {
      const fallbackRes = await supabase
        .from("profiles")
        .select("display_name, username, friend_code")
        .eq("id", currentUserId)
        .maybeSingle();
      data = fallbackRes.data
        ? { ...fallbackRes.data, avatar_url: null }
        : null;
      error = fallbackRes.error;
    }

    if (error) {
      console.error("loadOwnProfileUsername:", error);
      return;
    }

    setAvatarUrl(data?.avatar_url ?? null);

    const defaultUsername = currentUserId.slice(0, 8).toLowerCase();
    const metadataUsername = String(session?.user?.user_metadata?.username || "")
      .trim()
      .toLowerCase();
    const resolvedUsername =
      data?.username ||
      metadataUsername ||
      (data?.friend_code ? String(data.friend_code).toLowerCase() : null) ||
      defaultUsername;

    setCustomUsername(resolvedUsername);

    const dbDisplayName = String(data?.display_name || "").trim();
    const preferredName = (
      customDisplayName ||
      googleFullName ||
      dbDisplayName ||
      emailPrefix ||
      "Pengguna INGETIN"
    ).trim();

    const shouldSyncProfile =
      !data ||
      !data.username ||
      !dbDisplayName ||
      (!customDisplayName &&
        Boolean(googleFullName) &&
        (dbDisplayName === "Pengguna INGETIN" ||
          (Boolean(emailPrefix) && dbDisplayName === emailPrefix)));

    if (shouldSyncProfile) {
      const { error: syncError } = await supabase.from("profiles").upsert(
        {
          id: currentUserId,
          display_name: preferredName,
          username: resolvedUsername,
          friend_code:
            data?.friend_code || resolvedUsername.toUpperCase().slice(0, 8),
        },
        { onConflict: "id" }
      );
      if (syncError) {
        console.error("Sync profile error:", syncError);
      }
    }
  }, [
    currentUserId,
    customDisplayName,
    emailPrefix,
    googleFullName,
    session?.user?.user_metadata?.username,
  ]);

  useEffect(() => {
    loadOwnProfileUsername();
  }, [loadOwnProfileUsername]);

  async function handleSaveUsername() {
    if (!currentUserId || savingUsername) return;
    const cleanUsername = normalizeUsername(usernameInput);
    if (cleanUsername.length < 3 || cleanUsername.length > 16) {
      Alert.alert(
        "Username tidak sesuai",
        "Gunakan 3 sampai 16 karakter huruf kecil, angka, atau underscore (contoh: radit_6)."
      );
      return;
    }
    try {
      setSavingUsername(true);
      const { data: existing, error: checkErr } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", cleanUsername)
        .neq("id", currentUserId)
        .maybeSingle();
      if (checkErr) throw checkErr;
      if (existing) {
        Alert.alert(
          "Username sudah dipakai",
          `@${cleanUsername} sudah digunakan akun lain. Coba nama lain.`
        );
        return;
      }
      const { error: upsertErr } = await supabase.from("profiles").upsert(
        {
          id: currentUserId,
          display_name: userName,
          username: cleanUsername,
          friend_code: cleanUsername.toUpperCase().slice(0, 8),
        },
        { onConflict: "id" }
      );
      if (upsertErr) throw upsertErr;
      setCustomUsername(cleanUsername);
      setEditingUsername(false);
      Alert.alert("Berhasil!", `Username kamu sekarang @${cleanUsername}.`);
    } catch (err: any) {
      console.error("Save username error:", err);
      Alert.alert(
        "Gagal simpan username",
        err?.code === "23505"
          ? `@${cleanUsername} baru saja dipakai akun lain. Coba nama lain.`
          : friendlyDbError(err, "Terjadi kesalahan saat menyimpan username.")
      );
    } finally {
      setSavingUsername(false);
    }
  }

  async function toggleHabitDate(habitId: number, dateIso: string) {
    if (dateIso > today()) {
      Alert.alert(
        "Belum waktunya",
        "Kamu hanya bisa mencentang hari ini atau menyusulkan hari yang sudah lewat."
      );
      return;
    }
    const exists = habitLogs.some(
      (l) => l.habit_id === habitId && l.log_date === dateIso
    );
    if (exists) {
      await db.runAsync(
        "DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?",
        habitId,
        dateIso
      );
    } else {
      await db.runAsync(
        "INSERT OR REPLACE INTO habit_logs (habit_id, log_date, completed) VALUES (?, ?, 1)",
        habitId,
        dateIso
      );
    }
    await load();
  }

  function copyToClipboard(text: string) {
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      navigator.clipboard
    ) {
      navigator.clipboard.writeText(text).catch(() => {
        Clipboard.setString(text);
      });
    } else {
      Clipboard.setString(text);
    }
  }

  async function handleSaveDisplayName() {
    const cleanName = newDisplayName.trim();
    if (!cleanName) {
      Alert.alert("Nama kosong", "Masukkan nama tampilan terlebih dahulu.");
      return;
    }
    try {
      setSavingProfile(true);
      const { error: authError } = await supabase.auth.updateUser({
        data: { display_name: cleanName },
      });
      if (authError) throw authError;
      if (currentUserId) {
        await supabase.from("profiles").upsert(
          {
            id: currentUserId,
            display_name: cleanName,
            username: activeUsername !== "-" ? activeUsername : fallbackUsername,
          },
          { onConflict: "id" }
        );
      }
      setEditingName(false);
      Alert.alert(
        "Profil diperbarui",
        `Nama tampilan diubah menjadi "${cleanName}".`
      );
    } catch (err: any) {
      Alert.alert(
        "Gagal memperbarui profil",
        friendlyDbError(err, "Terjadi kesalahan.")
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function pickAndUploadAvatar() {
    if (!currentUserId || avatarUploading) return;

    try {
      if (Platform.OS !== "web") {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            "Izin galeri ditolak",
            "Aktifkan izin akses foto agar kamu bisa memilih foto profil."
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      if (
        typeof asset.fileSize === "number" &&
        asset.fileSize > 2 * 1024 * 1024
      ) {
        Alert.alert("Foto terlalu besar", "Foto terlalu besar (maks 2 MB).");
        return;
      }

      setAvatarUploading(true);
      const buf = await (await fetch(asset.uri)).arrayBuffer();
      if (buf.byteLength > 2 * 1024 * 1024) {
        Alert.alert("Foto terlalu besar", "Foto terlalu besar (maks 2 MB).");
        return;
      }

      const path = `${currentUserId}/avatar`;
      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(path, buf, {
          contentType: asset.mimeType ?? "image/jpeg",
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(path);
      const freshUrl = `${urlData.publicUrl}?v=${Date.now()}`;

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({ avatar_url: freshUrl })
        .eq("id", currentUserId);
      if (updateErr) throw updateErr;

      setAvatarUrl(freshUrl);
    } catch (err: any) {
      console.error("pickAndUploadAvatar:", err);
      Alert.alert("Gagal mengunggah foto", friendlyDbError(err));
    } finally {
      setAvatarUploading(false);
    }
  }

  async function removeAvatarConfirmed() {
    if (!currentUserId || avatarUploading) return;
    try {
      setAvatarUploading(true);
      const { error: removeErr } = await supabase.storage
        .from("avatars")
        .remove([`${currentUserId}/avatar`]);
      if (removeErr) throw removeErr;

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", currentUserId);
      if (updateErr) throw updateErr;

      setAvatarUrl(null);
    } catch (err: any) {
      console.error("handleRemoveAvatar:", err);
      Alert.alert("Gagal menghapus foto", friendlyDbError(err));
    } finally {
      setAvatarUploading(false);
    }
  }

  function handleRemoveAvatar() {
    if (!currentUserId || avatarUploading || !avatarUrl) return;
    if (Platform.OS === "web") {
      const ok =
        typeof window !== "undefined" && typeof window.confirm === "function"
          ? window.confirm("Hapus foto profil?")
          : true;
      if (ok) {
        void removeAvatarConfirmed();
      }
      return;
    }
    Alert.alert("Hapus foto profil?", "Foto profil akan diganti ke inisial.", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: () => {
          void removeAvatarConfirmed();
        },
      },
    ]);
  }

  const loadFriends = useCallback(async () => {
    if (!currentUserId) {
      setFriends([]);
      return;
    }

    const { data: rows, error } = await supabase
      .from("friendships")
      .select("id, friend_id")
      .eq("user_id", currentUserId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("loadFriends (friendships):", error);
      return;
    }
    if (!rows || rows.length === 0) {
      setFriends([]);
      return;
    }

    const friendIds = rows.map(
      (r: { id: string | number; friend_id: string }) => r.friend_id
    );

    let { data: profilesData, error: profilesErr } = await supabase
      .from("profiles")
      .select("id, display_name, username, friend_code, avatar_url")
      .in("id", friendIds);

    if (profilesErr?.code === "42703") {
      const fallbackProfiles = await supabase
        .from("profiles")
        .select("id, display_name, username, friend_code")
        .in("id", friendIds);
      profilesData = (fallbackProfiles.data ?? []).map((p) => ({
        ...p,
        avatar_url: null,
      }));
      profilesErr = fallbackProfiles.error;
    }

    if (profilesErr) {
      console.error("loadFriends (profiles):", profilesErr);
    }

    const profileMap = new Map<
      string,
      {
        display_name?: string;
        username?: string;
        friend_code?: string;
        avatar_url?: string | null;
      }
    >();
    (profilesData ?? []).forEach((p: any) => {
      profileMap.set(p.id, p);
    });

    setFriends(
      rows.map((r: { id: string | number; friend_id: string }) => {
        const prof = profileMap.get(r.friend_id);
        const resolvedUsername =
          prof?.username ||
          prof?.friend_code?.toLowerCase() ||
          r.friend_id.slice(0, 8).toLowerCase();
        return {
          id: String(r.id),
          friend_id: r.friend_id,
          display_name: prof?.display_name || "Teman INGETIN",
          username: resolvedUsername,
          avatar_url: prof?.avatar_url ?? null,
        };
      })
    );
  }, [currentUserId]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  async function handleAddFriend() {
    if (!currentUserId || friendLoading) return;
    const cleanTarget = normalizeUsername(addFriendUsernameInput);

    if (cleanTarget.length < 3 || cleanTarget.length > 16) {
      Alert.alert(
        "Username tidak valid",
        "Masukkan 3–16 karakter username teman (contoh: radit_6)."
      );
      return;
    }

    if (cleanTarget === activeUsername) {
      Alert.alert(
        "Username sendiri",
        "Kamu tidak bisa menambahkan username milikmu sendiri."
      );
      return;
    }

    try {
      setFriendLoading(true);

      const { data: friendProfile, error: findErr } = await supabase
        .from("profiles")
        .select("id, display_name, username")
        .eq("username", cleanTarget)
        .maybeSingle();

      if (findErr) throw findErr;

      if (!friendProfile) {
        Alert.alert(
          "Tidak ditemukan",
          `Username @${cleanTarget} belum terdaftar.`
        );
        return;
      }

      const friendLabel = friendProfile.display_name || `@${cleanTarget}`;

      if (friendProfile.id === currentUserId) {
        Alert.alert(
          "Username sendiri",
          "Kamu tidak bisa menambahkan dirimu sendiri."
        );
        return;
      }

      if (friends.some((f) => f.friend_id === friendProfile.id)) {
        Alert.alert(
          "Sudah berteman",
          `${friendLabel} sudah ada di daftar temanmu.`
        );
        return;
      }

      const { error: insertErr } = await supabase.from("friendships").insert({
        user_id: currentUserId,
        friend_id: friendProfile.id,
      });

      if (insertErr) {
        if (insertErr.code === "23505") {
          await loadFriends();
          Alert.alert(
            "Sudah berteman",
            `${friendLabel} sudah ada di daftar temanmu.`
          );
          return;
        }
        throw insertErr;
      }

      setAddFriendUsernameInput("");
      await loadFriends();
      Alert.alert(
        "Berhasil berteman!",
        `${friendLabel} ditambahkan ke daftar teman.`
      );
    } catch (err: any) {
      console.error("handleAddFriend:", err);
      Alert.alert("Gagal menambah teman", friendlyDbError(err));
    } finally {
      setFriendLoading(false);
    }
  }

  async function handleRemoveFriend(item: FriendItem) {
    if (!currentUserId) return;
    const { error } = await supabase
      .from("friendships")
      .delete()
      .eq("id", item.id)
      .eq("user_id", currentUserId);

    if (error) {
      console.error("handleRemoveFriend:", error);
      Alert.alert("Gagal menghapus teman", friendlyDbError(error));
      return;
    }
    await loadFriends();
  }

  const loadSharedTasks = useCallback(
    async (notifyOnError = false) => {
      if (!currentUserId) {
        setSharedTasks([]);
        setSharedProfileMap({});
        return;
      }

      try {
        const { data, error } = await supabase
          .from("shared_tasks")
          .select("*")
          .order("created_at", { ascending: false });

        if (error) throw error;

        const rows = ((data ?? []) as any[]).map((row) => ({
          ...row,
          task_mode: row.task_mode === "kelompok" ? "kelompok" : "individu",
          completed_by: Array.isArray(row.completed_by) ? row.completed_by : [],
          member_ids: Array.isArray(row.member_ids) ? row.member_ids : [],
        })) as SharedTask[];
        setSharedTasks(rows);

        const relatedIds = Array.from(
          new Set(
            rows
              .flatMap((t) => [
                t.creator_id,
                ...(Array.isArray(t.member_ids) ? t.member_ids : []),
              ])
              .filter((id) => Boolean(id) && id !== currentUserId)
          )
        );

        if (relatedIds.length === 0) {
          setSharedProfileMap({});
          return;
        }

        let { data: profilesData, error: profilesErr } = await supabase
          .from("profiles")
          .select("id, display_name, username, friend_code, avatar_url")
          .in("id", relatedIds);

        if (profilesErr?.code === "42703") {
          const fallbackProfiles = await supabase
            .from("profiles")
            .select("id, display_name, username, friend_code")
            .in("id", relatedIds);
          profilesData = (fallbackProfiles.data ?? []).map((p) => ({
            ...p,
            avatar_url: null,
          }));
          profilesErr = fallbackProfiles.error;
        }

        if (profilesErr) {
          console.error("loadSharedTasks (profiles):", profilesErr);
          if (notifyOnError) {
            Alert.alert(
              "Gagal memuat profil teman",
              friendlyDbError(profilesErr)
            );
          }
          return;
        }

        const nextMap: Record<string, SharedProfileSummary> = {};
        (profilesData ?? []).forEach((p: any) => {
          const resolvedUsername =
            p?.username ||
            (p?.friend_code ? String(p.friend_code).toLowerCase() : null) ||
            String(p.id).slice(0, 8).toLowerCase();
          nextMap[p.id] = {
            display_name: p?.display_name || `@${resolvedUsername}`,
            username: resolvedUsername,
            avatar_url: p?.avatar_url ?? null,
          };
        });
        setSharedProfileMap(nextMap);
      } catch (err: any) {
        console.error("loadSharedTasks:", err);
        if (notifyOnError) {
          Alert.alert("Gagal memuat tugas bersama", friendlyDbError(err));
        }
      }
    },
    [currentUserId]
  );

  useEffect(() => {
    loadSharedTasks();
  }, [loadSharedTasks]);

  useEffect(() => {
    if (tab === "Tugas") {
      loadSharedTasks();
    }
  }, [tab, loadSharedTasks]);

  async function handleAddSharedTask() {
    if (!currentUserId || sharingLoading) return;

    const cleanTitle = sharedTitle.trim();
    if (!cleanTitle) {
      Alert.alert("Judul kosong", "Tulis judul tugas bersama dulu.");
      return;
    }

    const cleanTarget = normalizeUsername(targetFriendUsername);
    if (!cleanTarget) {
      Alert.alert(
        "Username kosong",
        "Masukkan username teman tujuan dulu (contoh: @radit_6)."
      );
      return;
    }
    if (cleanTarget.length < 3 || cleanTarget.length > 16) {
      Alert.alert(
        "Username tidak valid",
        "Masukkan 3–16 karakter username teman (contoh: radit_6)."
      );
      return;
    }
    const ownUsernames = [
      activeUsername !== "-" ? normalizeUsername(activeUsername) : "",
      fallbackUsername !== "-" ? normalizeUsername(fallbackUsername) : "",
    ].filter(Boolean);
    if (ownUsernames.includes(cleanTarget)) {
      Alert.alert(
        "Username sendiri",
        "Masukkan username milik temanmu, bukan username-mu sendiri."
      );
      return;
    }

    try {
      setSharingLoading(true);

      const { data: friendProfile, error: friendError } = await supabase
        .from("profiles")
        .select("id, display_name, username")
        .eq("username", cleanTarget)
        .maybeSingle();

      if (friendError) throw friendError;

      if (!friendProfile) {
        Alert.alert(
          "Teman tidak ditemukan",
          `Username @${cleanTarget} tidak terdaftar.`
        );
        return;
      }
      if (friendProfile.id === currentUserId) {
        Alert.alert(
          "Username sendiri",
          "Pilih teman lain, bukan dirimu sendiri."
        );
        return;
      }

      const { error: insertError } = await supabase
        .from("shared_tasks")
        .insert({
          title: cleanTitle,
          task_mode: sharedTaskMode,
          completed: false,
          completed_by: [],
          creator_id: currentUserId,
          member_ids: [friendProfile.id],
        });
      if (insertError) throw insertError;

      Alert.alert(
        "Berhasil!",
        `Tugas (${
          sharedTaskMode === "kelompok" ? "Kelompok" : "Individu"
        }) dibagikan ke ${friendProfile.display_name || `@${cleanTarget}`}.`
      );
      setSharedTitle("");
      setTargetFriendUsername("");
      await loadSharedTasks();
    } catch (err: any) {
      console.error("handleAddSharedTask:", err);
      Alert.alert("Gagal berbagi tugas", friendlyDbError(err));
    } finally {
      setSharingLoading(false);
    }
  }

  async function handleToggleSharedTask(item: SharedTask) {
    if (!currentUserId) return;
    try {
      const participants = Array.from(
        new Set(
          [
            item.creator_id,
            ...(Array.isArray(item.member_ids) ? item.member_ids : []),
          ].filter(Boolean)
        )
      );
      const mode = item.task_mode === "kelompok" ? "kelompok" : "individu";

      if (mode === "kelompok") {
        const nextCompleted = !item.completed;
        const nextCompletedBy = nextCompleted ? participants : [];
        const { error } = await supabase
          .from("shared_tasks")
          .update({
            completed: nextCompleted,
            completed_by: nextCompletedBy,
            completed_at: nextCompleted ? new Date().toISOString() : null,
          })
          .eq("id", item.id);

        if (error) throw error;
      } else {
        const currentDone = Array.isArray(item.completed_by)
          ? item.completed_by
          : [];
        const alreadyDoneByMe = currentDone.includes(currentUserId);
        const nextCompletedBy = alreadyDoneByMe
          ? currentDone.filter((uid) => uid !== currentUserId)
          : Array.from(new Set([...currentDone, currentUserId]));
        const allDone =
          participants.length > 0 &&
          participants.every((uid) => nextCompletedBy.includes(uid));

        const { error } = await supabase
          .from("shared_tasks")
          .update({
            completed_by: nextCompletedBy,
            completed: allDone,
            completed_at: allDone
              ? item.completed_at || new Date().toISOString()
              : null,
          })
          .eq("id", item.id);

        if (error) throw error;
      }

      await loadSharedTasks();
    } catch (err: any) {
      console.error("handleToggleSharedTask:", err);
      Alert.alert("Gagal memperbarui tugas", friendlyDbError(err));
    }
  }

  async function handleDeleteSharedTask(item: SharedTask) {
    if (!currentUserId || item.creator_id !== currentUserId) return;
    try {
      const { error } = await supabase
        .from("shared_tasks")
        .delete()
        .eq("id", item.id)
        .eq("creator_id", currentUserId);

      if (error) throw error;
      await loadSharedTasks();
    } catch (err: any) {
      console.error("handleDeleteSharedTask:", err);
      Alert.alert("Gagal menghapus tugas", friendlyDbError(err));
    }
  }

  function formatSharedParticipant(uid: string): string {
    const prof = participantProfileMap[uid];
    if (prof) {
      return `${prof.display_name} (@${prof.username})`;
    }
    return `@${uid.slice(0, 8).toLowerCase()}`;
  }

  function formatShortParticipant(uid: string): string {
    if (uid === currentUserId) return "Kamu";
    const prof = participantProfileMap[uid];
    if (prof) return prof.display_name;
    return `@${uid.slice(0, 8).toLowerCase()}`;
  }

  async function performLogout() {
    if (loggingOut) return;
    try {
      setLoggingOut(true);
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.warn("Global signOut fallback to local:", error);
        await supabase.auth.signOut({ scope: "local" });
      }
    } catch (err) {
      console.warn("signOut error, forcing local signOut:", err);
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Abaikan jika local storage sudah bersih
      }
    } finally {
      setShowLogoutConfirm(false);
      setGuestCredentials(null);
      setCustomUsername(null);
      setAvatarUrl(null);
      setUsernameInput("");
      setEditingUsername(false);
      setEditingName(false);
      setNewDisplayName("");
      setFriends([]);
      setSharedTasks([]);
      setSharedProfileMap({});
      setSession(null);
      setLoggingOut(false);
    }
  }

  function handleLogout() {
    if (loggingOut || deletingAccount) return;
    if (Platform.OS === "web") {
      setShowLogoutConfirm(true);
      return;
    }
    Alert.alert(
      "Keluar Akun?",
      isGuestUser
        ? "Akun tamu belum diamankan. Buat password terlebih dahulu sebelum logout agar akun ini bisa digunakan kembali."
        : isSecuredGuestAccount
          ? `Login kembali menggunakan username @${activeUsername} dan password akunmu.`
          : "Kamu harus login kembali untuk masuk ke akun ini.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Keluar",
          style: "destructive",
          onPress: () => {
            void performLogout();
          },
        },
      ]
    );
  }

  async function handleSaveGuestPassword() {
    if (!currentUserId || savingGuestPassword) return;
    if (guestPasswordInput.length < 8) {
      Alert.alert("Password terlalu pendek", "Gunakan minimal 8 karakter.");
      return;
    }
    if (guestPasswordInput !== guestPasswordConfirm) {
      Alert.alert("Password tidak cocok", "Ulangi password dengan benar.");
      return;
    }
    try {
      setSavingGuestPassword(true);
      await loadOwnProfileUsername();
      const { data, error } = await supabase.functions.invoke("guest-auth", {
        body: { action: "set_password", password: guestPasswordInput },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Gagal mengamankan akun.");

      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) throw refreshError;

      setGuestPasswordInput("");
      setGuestPasswordConfirm("");
      setAccountModalVisible(false);
      Alert.alert(
        "Akun berhasil diamankan",
        `Sekarang kamu bisa login kembali menggunakan username @${activeUsername} dan password yang dibuat.`
      );
    } catch (err: any) {
      console.error("handleSaveGuestPassword:", err);
      Alert.alert(
        "Gagal mengamankan akun",
        err?.message || "Periksa koneksi dan konfigurasi backend."
      );
    } finally {
      setSavingGuestPassword(false);
    }
  }

  async function executeDeleteAccount() {
    if (deletingAccount || loggingOut) return;
    try {
      setDeletingAccount(true);
      const { error } = await supabase.rpc("delete_own_account");
      if (error) throw error;

      await clearGuestCredentials();
      await supabase.auth.signOut();
    } catch (err: any) {
      console.error("handleDeleteAccount:", err);
      const msg = friendlyDbError(err, "Gagal menghapus akun.");
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.alert(msg);
      } else {
        Alert.alert("Gagal menghapus akun", msg);
      }
      return;
    } finally {
      setDeletingAccount(false);
    }

    setShowLogoutConfirm(false);
    setGuestCredentials(null);
    setCustomUsername(null);
    setAvatarUrl(null);
    setUsernameInput("");
    setEditingUsername(false);
    setEditingName(false);
    setNewDisplayName("");
    setFriends([]);
    setSharedTasks([]);
    setSharedProfileMap({});
    setSession(null);
  }

  function handleDeleteAccount() {
    if (deletingAccount || loggingOut) return;

    if (Platform.OS === "web") {
      if (typeof window === "undefined") return;
      const step1 = window.confirm(
        "Hapus Akun Permanen?\n\nProfil, daftar teman, dan tugas bersama akan dihapus permanen dan tidak bisa dikembalikan."
      );
      if (!step1) return;
      const step2 = window.confirm(
        "Konfirmasi Terakhir\n\nYakin ingin menghapus akun ini secara permanen?"
      );
      if (step2) {
        void executeDeleteAccount();
      }
      return;
    }

    Alert.alert(
      "Hapus Akun Permanen?",
      "Profil, daftar teman, dan tugas bersama akan dihapus permanen dan tidak bisa dikembalikan.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Lanjutkan",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Konfirmasi Terakhir",
              "Apakah kamu benar-benar yakin ingin menghapus akun ini secara permanen?",
              [
                { text: "Batal", style: "cancel" },
                {
                  text: "Hapus Permanen",
                  style: "destructive",
                  onPress: () => {
                    void executeDeleteAccount();
                  },
                },
              ]
            );
          },
        },
      ]
    );
  }

  const load = useCallback(async () => {
    const taskRows = await db.getAllAsync<Task>(
      "SELECT id, title, completed, priority, category, due_date FROM tasks ORDER BY completed ASC, id DESC"
    );
    const habitRows = await db.getAllAsync<Habit>(
      "SELECT id, title, frequency, time_of_day, icon FROM habits ORDER BY id"
    );
    const countdownRows = await db.getAllAsync<Countdown>(
      "SELECT id, title, target_date, target_time, category FROM countdowns ORDER BY target_date ASC, target_time ASC"
    );
    const allLogRows = await db.getAllAsync<HabitLog>(
      "SELECT habit_id, log_date FROM habit_logs WHERE completed = 1 ORDER BY log_date DESC"
    );
    const logRows = await db.getAllAsync<{ habit_id: number }>(
      "SELECT habit_id FROM habit_logs WHERE log_date = ? AND completed = 1",
      today()
    );
    const [savedTheme, savedAccent] = await Promise.all([
      db.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'theme'"
      ),
      AsyncStorage.getItem(ACCENT_STORAGE_KEY),
    ]);
    setTasks(taskRows);
    setHabits(habitRows);
    setCountdowns(countdownRows);
    setDoneHabits(logRows.map((row) => row.habit_id));
    setHabitLogs(allLogRows);
    if (savedTheme?.value === "Dark" || savedTheme?.value === "Light") {
      setTheme(savedTheme.value);
    }
    setAccent(isAccentName(savedAccent) ? savedAccent : "Indigo");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const todayTasks = useMemo(
    () => tasks.filter((t) => !t.due_date || t.due_date === today()),
    [tasks]
  );
  const completedTasks = tasks.filter((t) => t.completed).length;
  const completedHabits = doneHabits.length;

  const greetingInfo = useMemo(() => {
    const hour = countdownNow.getHours();
    let greet = "Malam";
    if (hour >= 4 && hour < 11) greet = "Pagi";
    else if (hour >= 11 && hour < 15) greet = "Siang";
    else if (hour >= 15 && hour < 19) greet = "Sore";
    const sleepTarget = new Date(countdownNow);
    sleepTarget.setHours(23, 0, 0, 0);
    if (sleepTarget <= countdownNow) {
      sleepTarget.setDate(sleepTarget.getDate() + 1);
    }
    const diffMs = sleepTarget.getTime() - countdownNow.getTime();
    const remH = Math.floor(diffMs / 3600000);
    const remM = Math.floor((diffMs % 3600000) / 60000);
    return { greet, remH, remM };
  }, [countdownNow]);

  const sharedStreak = useMemo(
    () => getSharedStreak(sharedTasks),
    [sharedTasks]
  );

  const participantProfileMap = useMemo(() => {
    const map: Record<string, SharedProfileSummary> = { ...sharedProfileMap };
    friends.forEach((f) => {
      map[f.friend_id] = {
        display_name: f.display_name,
        username: f.username,
        avatar_url: f.avatar_url ?? map[f.friend_id]?.avatar_url ?? null,
      };
    });
    if (currentUserId) {
      map[currentUserId] = {
        display_name: userName,
        username: activeUsername,
        avatar_url: avatarUrl,
      };
    }
    return map;
  }, [
    sharedProfileMap,
    friends,
    currentUserId,
    userName,
    activeUsername,
    avatarUrl,
  ]);

  const gamification = useMemo(() => {
    const activeHabitIds = new Set(habits.map((h) => h.id));
    const validHabitLogsCount = habitLogs.filter((log) =>
      activeHabitIds.has(log.habit_id)
    ).length;
    const sharedDone = sharedTasks.filter((t) => t.completed).length;
    const sharedXP =
      sharedDone * SHARED_TASK_XP +
      Math.min(sharedStreak.currentStreak, 10) * SHARED_STREAK_BONUS_PER_DAY;
    const totalXP = completedTasks * 35 + validHabitLogsCount * 20 + sharedXP;
    const level = Math.floor(totalXP / 150) + 1;
    const currentXP = totalXP % 150;
    const nextXP = 150;
    const titles = [
      "Perintis Langkah",
      "Penjaga Ritme",
      "Pejuang Konsisten",
      "Pembawa Bendera",
      "Master Fokus",
    ];
    const rankTitle = titles[Math.min(level - 1, titles.length - 1)];
    return { level, currentXP, nextXP, rankTitle, sharedXP };
  }, [completedTasks, habits, habitLogs, sharedTasks, sharedStreak]);

  const visibleTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (taskFilter === "Aktif") return !task.completed;
      if (taskFilter === "Selesai") return !!task.completed;
      if (taskFilter === "Terlambat") {
        return !task.completed && !!task.due_date && task.due_date < today();
      }
      return true;
    });
    return filtered.sort((a, b) => {
      if (a.completed !== b.completed) {
        return a.completed - b.completed;
      }
      if (a.due_date && b.due_date) {
        return a.due_date.localeCompare(b.due_date);
      }
      if (a.due_date) return -1;
      if (b.due_date) return 1;
      return b.id - a.id;
    });
  }, [tasks, taskFilter]);

  const nextCountdown = useMemo(() => {
    return (
      countdowns.find((cd) => !getRemaining(cd, countdownNow).done) ?? null
    );
  }, [countdowns, countdownNow]);

  const nextRemaining = nextCountdown
    ? getRemaining(nextCountdown, countdownNow)
    : null;

  async function handleQuickAdd() {
    const title = quickInput.trim();
    if (!title) return;
    await db.runAsync(
      "INSERT INTO tasks (title, due_date, priority, category) VALUES (?, ?, 'Tinggi', 'Pribadi')",
      title,
      today()
    );
    setQuickInput("");
    await load();
  }

  function formatDueDate(date: string) {
    if (!date) return "Pilih tanggal deadline";
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function validDate(value: string) {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  }

  function resetTaskForm() {
    setTaskTitle("");
    setDueDate("");
    setPriority("Normal");
    setCategory("Kuliah");
    setEditingTaskId(null);
  }

  function startEditTask(task: Task) {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setDueDate(task.due_date ?? "");
    setPriority(task.priority);
    setCategory(task.category);
    setTab("Tugas");
  }

  async function addTask() {
    const title = taskTitle.trim();
    if (!title) {
      Alert.alert("Judul belum diisi", "Tulis nama tugas terlebih dahulu.");
      return;
    }
    if (!validDate(dueDate)) {
      Alert.alert(
        "Format tanggal tidak valid",
        "Gunakan format YYYY-MM-DD, contoh 2026-12-15."
      );
      return;
    }
    try {
      let taskId: number | null = editingTaskId;
      if (editingTaskId !== null) {
        await db.runAsync(
          "UPDATE tasks SET title = ?, due_date = ?, priority = ?, category = ? WHERE id = ?",
          title,
          dueDate || null,
          priority,
          category,
          editingTaskId
        );
      } else {
        const result = await db.runAsync(
          "INSERT INTO tasks (title, due_date, priority, category) VALUES (?, ?, ?, ?)",
          title,
          dueDate || null,
          priority,
          category
        );
        taskId = result.lastInsertRowId;
      }
      if (taskId !== null) {
        const savedTask = await db.getFirstAsync<Task>(
          "SELECT id, title, completed, priority, category, due_date FROM tasks WHERE id = ?",
          taskId
        );
        if (savedTask) {
          await scheduleTaskReminders(savedTask);
        }
      }
      resetTaskForm();
      await load();
    } catch (error) {
      console.error("Save task error:", error);
      Alert.alert("Gagal menyimpan", "Tugas belum berhasil disimpan.");
    }
  }

  async function toggleTask(task: Task) {
    const nextCompleted = task.completed ? 0 : 1;
    await db.runAsync(
      "UPDATE tasks SET completed = ? WHERE id = ?",
      nextCompleted,
      task.id
    );
    if (nextCompleted) {
      await cancelTaskReminders(task.id);
    } else {
      await scheduleTaskReminders(task);
    }
    await load();
  }

  async function deleteTask(id: number) {
    await cancelTaskReminders(id);
    await db.runAsync("DELETE FROM tasks WHERE id = ?", id);
    await load();
  }

  async function addHabit() {
    const title = habitTitle.trim();
    if (!title) return;
    try {
      const result = await db.runAsync(
        "INSERT INTO habits (title, frequency, time_of_day) VALUES (?, ?, ?)",
        title,
        "Harian",
        habitTimeOfDay
      );
      await scheduleHabitReminder({
        id: result.lastInsertRowId,
        title,
      });
      setHabitTitle("");
      setShowHabitPresets(false);
      await load();
    } catch (error) {
      console.error("Add habit error:", error);
      Alert.alert("Gagal", "Habit belum berhasil ditambahkan.");
    }
  }

  async function addPresetHabit(preset: { title: string; time: TimePeriod }) {
    const alreadyExists = habits.some(
      (h) => h.title.toLowerCase() === preset.title.toLowerCase()
    );
    if (alreadyExists) {
      Alert.alert(
        "Sudah ada",
        `Habit "${preset.title}" sudah ada di daftarmu.`
      );
      return;
    }
    const result = await db.runAsync(
      "INSERT INTO habits (title, frequency, time_of_day) VALUES (?, ?, ?)",
      preset.title,
      "Harian",
      preset.time
    );
    await scheduleHabitReminder({
      id: result.lastInsertRowId,
      title: preset.title,
    });
    await load();
  }

  async function toggleHabit(id: number) {
    if (doneHabits.includes(id)) {
      await db.runAsync(
        "DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?",
        id,
        today()
      );
    } else {
      await db.runAsync(
        "INSERT OR REPLACE INTO habit_logs (habit_id, log_date, completed) VALUES (?, ?, 1)",
        id,
        today()
      );
    }
    await load();
  }

  async function deleteHabit(id: number) {
    await cancelHabitReminder(id);
    await db.runAsync("DELETE FROM habit_logs WHERE habit_id = ?", id);
    await db.runAsync("DELETE FROM habits WHERE id = ?", id);
    await load();
  }

  async function changeTheme(next: ThemeMode) {
    setTheme(next);
    await db.runAsync(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('theme', ?)",
      next
    );
  }

  async function changeAccent(next: AccentName) {
    setAccent(next);
    await AsyncStorage.setItem(ACCENT_STORAGE_KEY, next);
  }

  if (authLoading) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: c.bg,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text
          style={{ color: c.primary, fontWeight: "600", letterSpacing: 0.5 }}
        >
          Memuat INGETIN...
        </Text>
      </SafeAreaView>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  const header = (
    <View style={styles.header}>
      <View>
        <Text style={styles.brand}>INGETIN</Text>
        <Text style={styles.date}>
          {new Date().toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </Text>
      </View>
      <Pressable
        onPress={() => setTab("Pengaturan")}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel="Buka Pengaturan"
        style={{
          minWidth: 44,
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Avatar uri={avatarUrl} name={userName} size={40} c={c} />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={isDesktop ? styles.desktopLayout : { flex: 1 }}>
          {isDesktop && (
            <View style={styles.desktopSidebar}>
              <Text style={styles.brand}>INGETIN</Text>
              <Text style={[styles.date, { marginBottom: 24 }]}>
                {userName}
              </Text>
              {TABS.map((item, index) => (
                <Pressable
                  key={item}
                  style={[
                    styles.desktopNavItem,
                    tab === item && styles.desktopNavActive,
                  ]}
                  onPress={() => setTab(item)}
                >
                  <Ionicons
                    name={
                      tab === item ? TAB_ICONS_ACTIVE[index] : TAB_ICONS[index]
                    }
                    size={19}
                    color={tab === item ? c.primary : c.muted}
                  />
                  <Text
                    style={[
                      styles.desktopNavLabel,
                      tab === item && styles.desktopNavLabelActive,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={isDesktop ? styles.desktopMain : { flex: 1 }}>
            {!isDesktop && tab !== "Hari Ini" && header}
            <ScrollView
              contentContainerStyle={[
                styles.container,
                isDesktop && styles.desktopContent,
              ]}
              keyboardShouldPersistTaps="handled"
            >
              {/* ================= HARI INI ================= */}
              {tab === "Hari Ini" && (
                <>
                  <View
                    style={{
                      backgroundColor: c.surface,
                      borderRadius: 22,
                      overflow: "hidden",
                      marginBottom: 14,
                    }}
                  >
                    <View
                      style={{
                        backgroundColor: c.accent,
                        padding: 18,
                        paddingBottom: 24,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "700",
                            fontSize: 13,
                          }}
                        >
                          {greetingInfo.greet}, {userName}.
                        </Text>
                        <Pressable
                          onPress={() => setTab("Pengaturan")}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            backgroundColor: c.surface,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: c.primary, fontSize: 16 }}>
                            ⚙
                          </Text>
                        </Pressable>
                      </View>
                      <Text
                        style={{
                          color: c.text,
                          fontSize: 28,
                          fontWeight: "900",
                          lineHeight: 33,
                          marginTop: 2,
                        }}
                      >
                        {new Date().toLocaleDateString("id-ID", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}
                      </Text>
                      <Text
                        style={{ color: c.muted, fontSize: 12, marginTop: 6 }}
                      >
                        ◔ {greetingInfo.remH} j {greetingInfo.remM} m lagi sampai
                        tidur
                      </Text>
                    </View>
                    <View style={{ padding: 16, paddingTop: 12 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <View
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 14,
                            backgroundColor: c.primary,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: themeText(c),
                              fontSize: 9,
                              fontWeight: "800",
                            }}
                          >
                            LV
                          </Text>
                          <Text
                            style={{
                              color: themeText(c),
                              fontSize: 18,
                              fontWeight: "900",
                            }}
                          >
                            {gamification.level}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: c.text,
                              fontWeight: "800",
                              fontSize: 15,
                            }}
                          >
                            {gamification.rankTitle}
                          </Text>
                          <Text style={{ color: c.muted, fontSize: 12 }}>
                            {gamification.currentXP} / {gamification.nextXP} XP
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.progressTrack, { marginTop: 10 }]}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${
                                (gamification.currentXP / gamification.nextXP) *
                                100
                              }%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.muted, { marginTop: 8 }]}>
                        Dari tugas bareng: +{gamification.sharedXP} EXP
                      </Text>
                    </View>
                  </View>

                  {nextCountdown && nextRemaining && (
                    <Pressable
                      onPress={() => setTab("Hitung mundur")}
                      style={[styles.countdownBanner, { marginBottom: 12 }]}
                    >
                      <Text style={styles.countdownBannerIcon}>⏳</Text>
                      <Text
                        style={styles.countdownBannerTitle}
                        numberOfLines={1}
                      >
                        {nextCountdown.title}
                      </Text>
                      <Text style={styles.countdownBannerDays}>
                        {nextRemaining.days > 0
                          ? `${nextRemaining.days}h `
                          : ""}
                        {String(nextRemaining.hours).padStart(2, "0")}j{" "}
                        {String(nextRemaining.minutes).padStart(2, "0")}m{" "}
                        {String(nextRemaining.seconds).padStart(2, "0")}d ›
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => setTab("Habit")}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: c.surface,
                      borderRadius: 16,
                      padding: 12,
                      marginBottom: 14,
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        backgroundColor: c.accent,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 10,
                      }}
                    >
                      <Text
                        style={{
                          color: c.primary,
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        ⚑ HARIAN
                      </Text>
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        color: c.text,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                    >
                      Selesaikan {Math.max(habits.length, 2)} habit hari ini
                    </Text>
                    <Text
                      style={{
                        color: c.warning,
                        fontWeight: "700",
                        fontSize: 12,
                      }}
                    >
                      🪙 +20 ›
                    </Text>
                  </Pressable>

                  <View style={styles.card}>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <Text
                        style={{
                          color: c.primary,
                          fontWeight: "900",
                          fontSize: 12,
                          letterSpacing: 1,
                        }}
                      >
                        ● TUGAS HARI INI
                      </Text>
                      <Text
                        style={{
                          color: c.muted,
                          fontWeight: "700",
                          fontSize: 12,
                        }}
                      >
                        {todayTasks.filter((t) => t.completed).length}/
                        {todayTasks.length}
                      </Text>
                    </View>
                    {todayTasks.slice(0, 5).map((task, idx) => (
                      <Pressable
                        key={task.id}
                        onPress={() => toggleTask(task)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          paddingVertical: 11,
                          borderTopWidth: idx === 0 ? 0 : 1,
                          borderTopColor: c.line,
                          gap: 11,
                        }}
                      >
                        {idx < 3 ? (
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 6,
                              backgroundColor: c.warningSoft,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Text
                              style={{
                                color: c.warning,
                                fontWeight: "900",
                                fontSize: 11,
                              }}
                            >
                              {idx + 1}
                            </Text>
                          </View>
                        ) : (
                          <View style={{ width: 22 }} />
                        )}
                        <Text
                          style={{
                            flex: 1,
                            color: task.completed ? c.muted : c.text,
                            textDecorationLine: task.completed
                              ? "line-through"
                              : "none",
                            fontWeight: "600",
                            fontSize: 14,
                          }}
                        >
                          {task.title}
                        </Text>
                        <View
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 12,
                            borderWidth: 2,
                            borderColor: task.completed ? c.primary : c.muted,
                            backgroundColor: task.completed
                              ? c.primary
                              : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {task.completed ? (
                            <Text
                              style={{
                                color: themeText(c),
                                fontSize: 12,
                                fontWeight: "900",
                              }}
                            >
                              ✓
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    ))}
                    {todayTasks.length === 0 && (
                      <Text style={styles.empty}>
                        Belum ada tugas hari ini. Ketik cepat di kolom bawah!
                      </Text>
                    )}
                    <Text
                      style={{ color: c.muted, fontSize: 11, marginTop: 8 }}
                    >
                      3 teratas = prioritas utama hari ini.
                    </Text>
                  </View>

                  <View style={styles.card}>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                      }}
                    >
                      <Text
                        style={{
                          color: c.primary,
                          fontWeight: "900",
                          fontSize: 12,
                          letterSpacing: 1,
                        }}
                      >
                        ● HABIT HARI INI
                      </Text>
                      <Text
                        style={{
                          color: c.muted,
                          fontWeight: "700",
                          fontSize: 12,
                        }}
                      >
                        {completedHabits}/{habits.length}
                      </Text>
                    </View>
                    {habits.length > 0 && (
                      <View
                        style={{
                          flexDirection: "row",
                          gap: 4,
                          marginBottom: 12,
                        }}
                      >
                        {habits.map((h) => (
                          <View
                            key={h.id}
                            style={{
                              flex: 1,
                              height: 4,
                              borderRadius: 4,
                              backgroundColor: doneHabits.includes(h.id)
                                ? c.primary
                                : c.input,
                            }}
                          />
                        ))}
                      </View>
                    )}
                    {habits
                      .filter((h) => !doneHabits.includes(h.id))
                      .map((h) => {
                        const streak = getHabitStreak(h.id, habitLogs);
                        return (
                          <Pressable
                            key={h.id}
                            onPress={() => toggleHabit(h.id)}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              paddingVertical: 10,
                              gap: 10,
                            }}
                          >
                            <View
                              style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                backgroundColor: c.accent,
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <Text
                                style={{ color: c.primary, fontWeight: "900" }}
                              >
                                ◷
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={{
                                  color: c.text,
                                  fontWeight: "700",
                                  fontSize: 14,
                                }}
                              >
                                {h.title}
                              </Text>
                              <Text style={{ color: c.muted, fontSize: 11 }}>
                                {h.frequency} · Rekor {streak.bestStreak} hari
                              </Text>
                            </View>
                            <Text
                              style={{
                                color: c.streak,
                                fontWeight: "800",
                                fontSize: 13,
                              }}
                            >
                              🔥 {streak.currentStreak}
                            </Text>
                            <View
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 12,
                                borderWidth: 2,
                                borderColor: c.muted,
                              }}
                            />
                          </Pressable>
                        );
                      })}
                    {habits.length === 0 && (
                      <Text style={styles.empty}>
                        Belum ada habit. Tambahkan di menu Habit.
                      </Text>
                    )}
                    {completedHabits > 0 && (
                      <View style={{ marginTop: 8 }}>
                        <Pressable
                          onPress={() =>
                            setShowCompletedHabits(!showCompletedHabits)
                          }
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            backgroundColor: c.accent,
                            borderRadius: 14,
                            padding: 12,
                            gap: 10,
                          }}
                        >
                          <View
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              backgroundColor: c.primary,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Text
                              style={{
                                color: themeText(c),
                                fontSize: 12,
                                fontWeight: "900",
                              }}
                            >
                              ✓
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{
                                color: c.text,
                                fontWeight: "800",
                                fontSize: 13,
                              }}
                            >
                              {completedHabits} habit sudah beres
                            </Text>
                            <Text style={{ color: c.muted, fontSize: 11 }}>
                              Ketuk untuk{" "}
                              {showCompletedHabits ? "sembunyikan" : "lihat"}
                            </Text>
                          </View>
                          <Text style={{ color: c.primary, fontWeight: "800" }}>
                            {showCompletedHabits ? "⌃" : "⌄"}
                          </Text>
                        </Pressable>
                        {showCompletedHabits &&
                          habits
                            .filter((h) => doneHabits.includes(h.id))
                            .map((h) => (
                              <Pressable
                                key={h.id}
                                onPress={() => toggleHabit(h.id)}
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  paddingVertical: 10,
                                  paddingHorizontal: 8,
                                  gap: 10,
                                }}
                              >
                                <Text
                                  style={{
                                    flex: 1,
                                    color: c.muted,
                                    textDecorationLine: "line-through",
                                  }}
                                >
                                  {h.title}
                                </Text>
                                <Text
                                  style={{
                                    color: c.primary,
                                    fontWeight: "800",
                                    fontSize: 12,
                                  }}
                                >
                                  Batal ✓
                                </Text>
                              </Pressable>
                            ))}
                      </View>
                    )}
                    <Pressable
                      onPress={() => setTab("Rapor")}
                      style={{ marginTop: 12 }}
                    >
                      <Text
                        style={{
                          color: c.primary,
                          fontWeight: "800",
                          fontSize: 12,
                        }}
                      >
                        Lihat rapor minggu ini ›
                      </Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => setTab("Tugas")}
                    accessibilityRole="button"
                    accessibilityLabel="Buka Tugas Bareng Teman di tab Tugas"
                    style={[
                      styles.card,
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        minHeight: 44,
                        gap: 12,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 6,
                        }}
                      >
                        <Text style={styles.rowText}>
                          Tugas bareng:{" "}
                          {sharedTasks.filter((t) => !t.completed).length} aktif
                        </Text>
                        <Text style={styles.muted}>·</Text>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <Ionicons name="flame" size={14} color={c.streak} />
                          <Text
                            style={{
                              color: c.streak,
                              fontSize: 12,
                              fontWeight: "700",
                            }}
                          >
                            {sharedStreak.currentStreak}
                          </Text>
                        </View>
                      </View>
                      {sharedStreak.currentStreak === 0 ? (
                        <Text style={styles.muted}>
                          Selesaikan 1 tugas bareng hari ini untuk mulai streak
                        </Text>
                      ) : (
                        <Text style={styles.muted}>
                          Terbaik: {sharedStreak.bestStreak} hari
                        </Text>
                      )}
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={c.muted}
                    />
                  </Pressable>
                </>
              )}

              {/* ================= TUGAS ================= */}
              {tab === "Tugas" && (
                <>
                  <Text style={styles.heading}>Daftar tugas</Text>
                  <Text style={styles.subtitle}>
                    Catat, prioritaskan, lalu selesaikan satu per satu.
                  </Text>
                  <View style={styles.card}>
                    <TextInput
                      value={taskTitle}
                      onChangeText={setTaskTitle}
                      placeholder="Tulis tugas baru..."
                      placeholderTextColor={c.muted}
                      style={styles.input}
                      onSubmitEditing={addTask}
                      returnKeyType="done"
                    />
                    <Text style={styles.fieldLabel}>Deadline (opsional)</Text>
                    {Platform.OS === "web" ? (
                      <TextInput
                        value={dueDate}
                        onChangeText={setDueDate}
                        placeholder="YYYY-MM-DD (contoh: 2026-12-20)"
                        placeholderTextColor={c.muted}
                        style={styles.input}
                      />
                    ) : (
                      <>
                        <Pressable
                          onPress={() => setShowDatePicker(true)}
                          style={styles.input}
                        >
                          <Text
                            style={{
                              color: dueDate ? c.text : c.muted,
                              fontSize: 14,
                            }}
                          >
                            {dueDate
                              ? `📅 ${formatDueDate(dueDate)}`
                              : "📅 Pilih tanggal deadline"}
                          </Text>
                        </Pressable>
                        {showDatePicker && (
                          <DateTimePicker
                            value={
                              dueDate
                                ? new Date(`${dueDate}T12:00:00`)
                                : new Date()
                            }
                            mode="date"
                            display="default"
                            onChange={(_event, selectedDate) => {
                              setShowDatePicker(false);
                              if (selectedDate) {
                                const year = selectedDate.getFullYear();
                                const month = String(
                                  selectedDate.getMonth() + 1
                                ).padStart(2, "0");
                                const day = String(
                                  selectedDate.getDate()
                                ).padStart(2, "0");
                                setDueDate(`${year}-${month}-${day}`);
                              }
                            }}
                          />
                        )}
                      </>
                    )}
                    {dueDate !== "" && (
                      <Pressable
                        onPress={() => setDueDate("")}
                        style={{ marginBottom: 12 }}
                      >
                        <Text style={{ color: c.muted, fontSize: 12 }}>
                          × Hapus deadline
                        </Text>
                      </Pressable>
                    )}
                    <Text style={styles.fieldLabel}>Prioritas</Text>
                    <View style={styles.chips}>
                      {["Rendah", "Normal", "Tinggi"].map((p) => (
                        <Chip
                          key={p}
                          label={p}
                          active={priority === p}
                          onPress={() => setPriority(p)}
                          styles={styles}
                        />
                      ))}
                    </View>
                    <Text style={styles.fieldLabel}>Kategori</Text>
                    <View style={styles.chips}>
                      {["Kuliah", "Pribadi", "Organisasi"].map((cat) => (
                        <Chip
                          key={cat}
                          label={cat}
                          active={category === cat}
                          onPress={() => setCategory(cat)}
                          styles={styles}
                        />
                      ))}
                    </View>
                    <Pressable onPress={addTask} style={styles.primaryButton}>
                      <Text style={styles.primaryButtonText}>
                        {editingTaskId !== null
                          ? "Simpan perubahan"
                          : "+ Tambah tugas"}
                      </Text>
                    </Pressable>
                    {editingTaskId !== null && (
                      <Pressable
                        onPress={resetTaskForm}
                        style={styles.cancelButton}
                      >
                        <Text style={styles.cancelButtonText}>
                          Batal mengedit
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  <Section
                    title="Daftar tugas"
                    right={`${completedTasks}/${tasks.length} selesai`}
                    styles={styles}
                  />
                  <View style={styles.chips}>
                    {(
                      ["Semua", "Aktif", "Selesai", "Terlambat"] as TaskFilter[]
                    ).map((filter) => (
                      <Chip
                        key={filter}
                        label={filter}
                        active={taskFilter === filter}
                        onPress={() => setTaskFilter(filter)}
                        styles={styles}
                      />
                    ))}
                  </View>
                  <View style={styles.card}>
                    {visibleTasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onToggle={() => toggleTask(task)}
                        onEdit={() => startEditTask(task)}
                        onDelete={() =>
                          Alert.alert("Hapus tugas?", task.title, [
                            { text: "Batal", style: "cancel" },
                            {
                              text: "Hapus",
                              style: "destructive",
                              onPress: () => deleteTask(task.id),
                            },
                          ])
                        }
                        styles={styles}
                      />
                    ))}
                    {visibleTasks.length === 0 && (
                      <Text style={styles.empty}>
                        {tasks.length === 0
                          ? "Belum ada tugas. Tambahkan tugas pertamamu."
                          : "Tidak ada tugas dalam filter ini."}
                      </Text>
                    )}
                  </View>

                  <View
                    style={[
                      styles.sectionHeader,
                      { alignItems: "center", gap: 8 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sectionTitle}>
                        Tugas Bareng Teman
                      </Text>
                      <Text style={styles.muted}>
                        {sharedStreak.currentStreak === 0
                          ? `Selesaikan 1 tugas bareng hari ini untuk mulai streak${
                              sharedStreak.bestStreak > 0
                                ? ` · Terbaik: ${sharedStreak.bestStreak} hari`
                                : ""
                            }`
                          : `Terbaik: ${sharedStreak.bestStreak} hari`}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        backgroundColor: c.accent,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                      }}
                    >
                      <Ionicons name="flame" size={14} color={c.streak} />
                      <Text
                        style={{
                          color: c.streak,
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {sharedStreak.currentStreak}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.card}>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <Text style={[styles.cardTitle, { marginBottom: 0 }]}>
                        Bagikan & Kelola Tugas
                      </Text>
                      <Pressable
                        onPress={() => loadSharedTasks(true)}
                        hitSlop={10}
                        style={{
                          minHeight: 44,
                          justifyContent: "center",
                          paddingHorizontal: 4,
                        }}
                      >
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "700",
                            fontSize: 12,
                          }}
                        >
                          Refresh ↻
                        </Text>
                      </Pressable>
                    </View>
                    <TextInput
                      value={sharedTitle}
                      onChangeText={setSharedTitle}
                      placeholder="Nama tugas bersama (cth: Kerja kelompok)"
                      placeholderTextColor={c.muted}
                      style={[styles.input, { marginBottom: 8 }]}
                    />
                    <Text style={styles.fieldLabel}>Mode Tugas</Text>
                    <View style={[styles.chips, { marginBottom: 8 }]}>
                      {(
                        [
                          { key: "individu", label: "Individu" },
                          { key: "kelompok", label: "Kelompok" },
                        ] as const
                      ).map((m) => (
                        <Chip
                          key={m.key}
                          label={m.label}
                          active={sharedTaskMode === m.key}
                          onPress={() => setSharedTaskMode(m.key)}
                          styles={styles}
                        />
                      ))}
                    </View>
                    <Text style={[styles.muted, { marginBottom: 10 }]}>
                      {sharedTaskMode === "individu"
                        ? "Individu: semua peserta harus ceklis agar tugas selesai."
                        : "Kelompok: cukup 1 ceklis untuk menyelesaikan bagi semua."}
                    </Text>
                    <View
                      style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}
                    >
                      <TextInput
                        value={targetFriendUsername}
                        onChangeText={setTargetFriendUsername}
                        placeholder="Username teman (cth: @radit_6)"
                        placeholderTextColor={c.muted}
                        autoCapitalize="none"
                        maxLength={17}
                        returnKeyType="done"
                        onSubmitEditing={handleAddSharedTask}
                        style={[styles.input, { flex: 1, marginBottom: 0 }]}
                      />
                      <Pressable
                        onPress={handleAddSharedTask}
                        disabled={sharingLoading}
                        style={{
                          backgroundColor: c.primary,
                          borderRadius: 12,
                          paddingHorizontal: 16,
                          minHeight: 44,
                          justifyContent: "center",
                          opacity: sharingLoading ? 0.6 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: themeText(c),
                            fontWeight: "800",
                            fontSize: 13,
                          }}
                        >
                          {sharingLoading ? "..." : "Kirim"}
                        </Text>
                      </Pressable>
                    </View>
                    {friends.length > 0 && (
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 6,
                          marginBottom: 12,
                        }}
                      >
                        {friends.map((f) => {
                          const active =
                            normalizeUsername(targetFriendUsername) ===
                            f.username;
                          return (
                            <Pressable
                              key={f.id}
                              onPress={() =>
                                setTargetFriendUsername(`@${f.username}`)
                              }
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                minHeight: 44,
                                borderRadius: 10,
                                backgroundColor: active ? c.primary : c.input,
                              }}
                            >
                              <Avatar
                                uri={f.avatar_url}
                                name={f.display_name}
                                size={24}
                                c={c}
                              />
                              <Text
                                style={{
                                  color: active ? themeText(c) : c.text,
                                  fontSize: 11,
                                  fontWeight: "700",
                                }}
                              >
                                {f.display_name} (@{f.username})
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                    {sharedTasks.length === 0 ? (
                      <Text style={styles.smallMuted}>
                        Belum ada tugas bersama. Tambah teman atau minta username
                        temanmu di menu Pengaturan!
                      </Text>
                    ) : (
                      sharedTasks.map((item) => {
                        const isCreator = item.creator_id === currentUserId;
                        const mode =
                          item.task_mode === "kelompok"
                            ? "kelompok"
                            : "individu";
                        const completedByIds = Array.isArray(item.completed_by)
                          ? item.completed_by
                          : [];
                        const isChecked =
                          mode === "kelompok"
                            ? item.completed
                            : Boolean(
                                currentUserId &&
                                  completedByIds.includes(currentUserId)
                              );
                        const otherMemberIds = (
                          Array.isArray(item.member_ids) ? item.member_ids : []
                        ).filter((id) => id !== currentUserId);
                        const participantIds = Array.from(
                          new Set([
                            item.creator_id,
                            ...(Array.isArray(item.member_ids)
                              ? item.member_ids
                              : []),
                          ])
                        ).filter(Boolean);
                        const creatorInfo = isCreator
                          ? `Dibuat oleh Kamu${
                              otherMemberIds.length > 0
                                ? ` · Untuk ${otherMemberIds
                                    .map(formatSharedParticipant)
                                    .join(", ")}`
                                : ""
                            }`
                          : `Dari ${formatSharedParticipant(item.creator_id)}`;
                        const doneNames = participantIds
                          .filter((uid) => completedByIds.includes(uid))
                          .map(formatShortParticipant);
                        const pendingNames = participantIds
                          .filter((uid) => !completedByIds.includes(uid))
                          .map(formatShortParticipant);
                        const modeStatusText =
                          mode === "kelompok"
                            ? `Kelompok · ${
                                item.completed
                                  ? "Selesai untuk semua"
                                  : "Belum selesai"
                              }`
                            : item.completed
                            ? `Individu · Selesai semua (${participantIds.length}/${participantIds.length})`
                            : `Individu (${doneNames.length}/${participantIds.length}) · Sudah: ${
                                doneNames.length > 0
                                  ? doneNames.join(", ")
                                  : "-"
                              } · Belum: ${
                                pendingNames.length > 0
                                  ? pendingNames.join(", ")
                                  : "-"
                              }`;

                        return (
                          <View key={item.id} style={styles.listRow}>
                            <Pressable
                              onPress={() => handleToggleSharedTask(item)}
                              hitSlop={10}
                              style={{
                                minWidth: 44,
                                minHeight: 44,
                                alignItems: "center",
                                justifyContent: "center",
                                marginLeft: -10,
                              }}
                            >
                              <View
                                style={[
                                  styles.checkbox,
                                  isChecked && styles.checked,
                                ]}
                              >
                                {isChecked ? (
                                  <Text style={styles.checkmark}>✓</Text>
                                ) : null}
                              </View>
                            </Pressable>
                            <Pressable
                              onPress={() => handleToggleSharedTask(item)}
                              style={{ flex: 1, marginLeft: -6 }}
                            >
                              <Text
                                style={[
                                  styles.rowText,
                                  item.completed && styles.strike,
                                ]}
                              >
                                {item.title}
                              </Text>
                              <Text style={styles.rowDescription}>
                                {creatorInfo}
                              </Text>
                              <Text style={styles.rowDescription}>
                                {modeStatusText}
                              </Text>
                            </Pressable>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                              }}
                            >
                              {participantIds.map((uid, idx) => {
                                const prof = participantProfileMap[uid];
                                return (
                                  <View
                                    key={uid}
                                    style={{
                                      marginLeft: idx === 0 ? 0 : -6,
                                      borderRadius: 12,
                                      borderWidth: 1.5,
                                      borderColor: c.surface,
                                    }}
                                  >
                                    <Avatar
                                      uri={prof?.avatar_url}
                                      name={prof?.display_name ?? uid}
                                      size={22}
                                      c={c}
                                    />
                                  </View>
                                );
                              })}
                            </View>
                            <View
                              style={{
                                alignItems: "flex-end",
                                gap: 3,
                              }}
                            >
                              <View
                                style={{
                                  backgroundColor: item.completed
                                    ? c.accent
                                    : c.warningSoft,
                                  paddingHorizontal: 9,
                                  paddingVertical: 4,
                                  borderRadius: 999,
                                }}
                              >
                                <Text
                                  style={{
                                    color: item.completed
                                      ? c.success
                                      : c.warning,
                                    fontSize: 11,
                                    fontWeight: "700",
                                  }}
                                >
                                  {item.completed ? "Selesai" : "Aktif"}
                                </Text>
                              </View>
                              {item.completed ? (
                                <Text
                                  style={{
                                    color: c.success,
                                    fontSize: 10,
                                    fontWeight: "700",
                                  }}
                                >
                                  +{SHARED_TASK_XP} EXP
                                </Text>
                              ) : null}
                            </View>
                            {isCreator && (
                              <Pressable
                                onPress={() =>
                                  Alert.alert(
                                    "Hapus tugas bersama?",
                                    item.title,
                                    [
                                      { text: "Batal", style: "cancel" },
                                      {
                                        text: "Hapus",
                                        style: "destructive",
                                        onPress: () =>
                                          handleDeleteSharedTask(item),
                                      },
                                    ]
                                  )
                                }
                                hitSlop={10}
                                style={{
                                  minWidth: 44,
                                  minHeight: 44,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  marginRight: -10,
                                }}
                              >
                                <Text style={styles.deleteText}>×</Text>
                              </Pressable>
                            )}
                          </View>
                        );
                      })
                    )}
                  </View>
                </>
              )}

              {/* ================= HABIT ================= */}
              {tab === "Habit" &&
                (() => {
                  const periodMeta: Record<
                    TimePeriod,
                    {
                      icon: string;
                      badgeBg: string;
                      badgeText: string;
                      range: string;
                    }
                  > = {
                    Pagi: {
                      icon: "🌅",
                      badgeBg: "#FEF3C7",
                      badgeText: "#B45309",
                      range: "04.00 – 11.00",
                    },
                    Siang: {
                      icon: "☀️",
                      badgeBg: "#E0F2FE",
                      badgeText: "#0369A1",
                      range: "11.00 – 15.00",
                    },
                    Sore: {
                      icon: "🌇",
                      badgeBg: "#FFEDD5",
                      badgeText: "#C2410C",
                      range: "15.00 – 19.00",
                    },
                    Malam: {
                      icon: "🌙",
                      badgeBg: "#EDE9FE",
                      badgeText: "#6D28D9",
                      range: "19.00 – 24.00",
                    },
                  };
                  const rangeLabel =
                    currentWeekDays.length === 7
                      ? `${currentWeekDays[0].dayNum} ${currentWeekDays[0].monthShort} – ${currentWeekDays[6].dayNum} ${currentWeekDays[6].monthShort}`
                      : "";
                  const now = new Date();
                  const year = now.getFullYear();
                  const month = now.getMonth();
                  const monthName = now.toLocaleDateString("id-ID", {
                    month: "long",
                    year: "numeric",
                  });
                  const firstDayIndex = (() => {
                    const d = new Date(year, month, 1).getDay();
                    return d === 0 ? 6 : d - 1;
                  })();
                  const totalDaysInMonth = new Date(
                    year,
                    month + 1,
                    0
                  ).getDate();
                  const calendarCells: (
                    | { dayNum: number; iso: string }
                    | null
                  )[] = [
                    ...Array(firstDayIndex).fill(null),
                    ...Array.from({ length: totalDaysInMonth }, (_, i) => {
                      const dayNum = i + 1;
                      const mm = String(month + 1).padStart(2, "0");
                      const dd = String(dayNum).padStart(2, "0");
                      return { dayNum, iso: `${year}-${mm}-${dd}` };
                    }),
                  ];
                  return (
                    <>
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text style={styles.heading}>Habit</Text>
                        <Pressable
                          onPress={() =>
                            Alert.alert(
                              "Panduan Papan Habit",
                              "• Mode Minggu: ketuk lingkaran hari untuk mencentang atau menyusulkan habit.\n• Mode Bulan: 1 kalender gabungan untuk memantau konsistensi bulanan. Ketuk tanggal mana pun untuk melihat & mencentang habit pada tanggal tersebut."
                            )
                          }
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            backgroundColor: c.surface,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: c.primary,
                              fontWeight: "900",
                              fontSize: 15,
                            }}
                          >
                            ?
                          </Text>
                        </Pressable>
                      </View>
                      <Text style={[styles.subtitle, { marginBottom: 14 }]}>
                        Semua habit dikelompokkan berdasarkan waktu Pagi, Siang,
                        Sore, dan Malam. Hari yang terlewat tetap bisa
                        disusulkan.
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignSelf: "flex-start",
                          backgroundColor: c.input,
                          borderRadius: 22,
                          padding: 4,
                          marginBottom: 14,
                        }}
                      >
                        {(["Minggu", "Bulan"] as const).map((mode) => {
                          const active = habitViewMode === mode;
                          return (
                            <Pressable
                              key={mode}
                              onPress={() => setHabitViewMode(mode)}
                              style={{
                                paddingHorizontal: 18,
                                paddingVertical: 8,
                                borderRadius: 18,
                                backgroundColor: active
                                  ? c.surface
                                  : "transparent",
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? c.text : c.muted,
                                  fontWeight: active ? "800" : "600",
                                  fontSize: 13,
                                }}
                              >
                                {mode}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <Pressable
                        onPress={() => setShowHabitPresets(!showHabitPresets)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          backgroundColor: c.accent,
                          borderRadius: 14,
                          paddingHorizontal: 14,
                          paddingVertical: 11,
                          marginBottom: 14,
                        }}
                      >
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "800",
                            fontSize: 13,
                          }}
                        >
                          ✨ Bantu buat habit (Pilih ide cepat)
                        </Text>
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "900",
                            fontSize: 12,
                          }}
                        >
                          {showHabitPresets ? "Tutup ⌃" : "Lihat ⌄"}
                        </Text>
                      </Pressable>
                      {showHabitPresets && (
                        <View style={[styles.card, { marginBottom: 14 }]}>
                          <Text style={[styles.smallMuted, { marginTop: 0 }]}>
                            Ketuk rekomendasi untuk menambahkan ke waktu yang
                            sesuai:
                          </Text>
                          <View
                            style={{
                              flexDirection: "row",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            {HABIT_PRESETS.map((preset) => (
                              <Pressable
                                key={preset.title}
                                onPress={() => addPresetHabit(preset)}
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  backgroundColor: c.input,
                                  paddingHorizontal: 11,
                                  paddingVertical: 8,
                                  borderRadius: 12,
                                  gap: 6,
                                }}
                              >
                                <Text style={{ fontSize: 13 }}>
                                  {preset.icon}
                                </Text>
                                <View>
                                  <Text
                                    style={{
                                      color: c.text,
                                      fontWeight: "700",
                                      fontSize: 12,
                                    }}
                                  >
                                    + {preset.title}
                                  </Text>
                                  <Text
                                    style={{ color: c.muted, fontSize: 10 }}
                                  >
                                    {preset.time}
                                  </Text>
                                </View>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      )}
                      {habitViewMode === "Minggu" && (
                        <View style={styles.card}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "baseline",
                              gap: 8,
                              marginBottom: 14,
                            }}
                          >
                            <Text
                              style={[
                                styles.cardTitle,
                                { marginBottom: 0, fontSize: 16 },
                              ]}
                            >
                              Minggu ini
                            </Text>
                            <Text
                              style={{
                                color: c.muted,
                                fontSize: 12,
                                fontWeight: "600",
                              }}
                            >
                              {rangeLabel}
                            </Text>
                          </View>
                          <View
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              paddingBottom: 12,
                              borderBottomWidth: 1,
                              borderBottomColor: c.line,
                              marginBottom: 6,
                            }}
                          >
                            {currentWeekDays.map((d) => (
                              <View
                                key={d.iso}
                                style={{ alignItems: "center", width: 36 }}
                              >
                                <Text
                                  style={{
                                    color: d.isToday ? c.primary : c.muted,
                                    fontSize: 11,
                                    fontWeight: "700",
                                    marginBottom: 4,
                                  }}
                                >
                                  {d.label}
                                </Text>
                                <View
                                  style={{
                                    width: 28,
                                    height: 28,
                                    borderRadius: 14,
                                    backgroundColor: d.isToday
                                      ? c.primary
                                      : "transparent",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  <Text
                                    style={{
                                      color: d.isToday ? c.onPrimary : c.text,
                                      fontWeight: "800",
                                      fontSize: 12,
                                    }}
                                  >
                                    {d.dayNum}
                                  </Text>
                                </View>
                              </View>
                            ))}
                          </View>
                          {(
                            ["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]
                          ).map((period) => {
                            const groupHabits = habits.filter(
                              (h) => (h.time_of_day ?? "Pagi") === period
                            );
                            if (groupHabits.length === 0) return null;
                            const meta = periodMeta[period];
                            const isNow = greetingInfo.greet === period;
                            return (
                              <View key={period} style={{ marginTop: 12 }}>
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    backgroundColor: meta.badgeBg,
                                    paddingHorizontal: 12,
                                    paddingVertical: 7,
                                    borderRadius: 10,
                                    marginBottom: 6,
                                  }}
                                >
                                  <View
                                    style={{
                                      flexDirection: "row",
                                      alignItems: "center",
                                      gap: 6,
                                    }}
                                  >
                                    <Text style={{ fontSize: 13 }}>
                                      {meta.icon}
                                    </Text>
                                    <Text
                                      style={{
                                        color: meta.badgeText,
                                        fontWeight: "900",
                                        fontSize: 12,
                                        letterSpacing: 0.8,
                                      }}
                                    >
                                      {period.toUpperCase()}
                                    </Text>
                                    <Text
                                      style={{
                                        color: meta.badgeText,
                                        fontSize: 10,
                                        opacity: 0.8,
                                      }}
                                    >
                                      ({meta.range})
                                    </Text>
                                  </View>
                                  {isNow && (
                                    <View
                                      style={{
                                        backgroundColor: meta.badgeText,
                                        paddingHorizontal: 8,
                                        paddingVertical: 2,
                                        borderRadius: 8,
                                      }}
                                    >
                                      <Text
                                        style={{
                                          color: "#FFFFFF",
                                          fontSize: 10,
                                          fontWeight: "800",
                                        }}
                                      >
                                        sekarang
                                      </Text>
                                    </View>
                                  )}
                                </View>
                                {groupHabits.map((h, index) => {
                                  const streak = getHabitStreak(
                                    h.id,
                                    habitLogs
                                  );
                                  const paletteItem = getHabitVisual(
                                    h.title,
                                    h.id,
                                    h.icon
                                  );
                                  const doneToday = doneHabits.includes(h.id);
                                  return (
                                    <View
                                      key={h.id}
                                      style={{
                                        paddingVertical: 11,
                                        borderTopWidth: index === 0 ? 0 : 1,
                                        borderTopColor: c.line,
                                      }}
                                    >
                                      <View
                                        style={{
                                          flexDirection: "row",
                                          alignItems: "center",
                                          gap: 10,
                                          marginBottom: 10,
                                        }}
                                      >
                                        <Pressable
                                          onPress={() => openEditHabit(h)}
                                          style={{
                                            width: 34,
                                            height: 34,
                                            borderRadius: 11,
                                            backgroundColor: paletteItem.bg,
                                            alignItems: "center",
                                            justifyContent: "center",
                                          }}
                                        >
                                          <Text style={{ fontSize: 15 }}>
                                            {paletteItem.icon}
                                          </Text>
                                        </Pressable>
                                        <Pressable
                                          style={{ flex: 1 }}
                                          onPress={() => openEditHabit(h)}
                                        >
                                          <Text
                                            style={{
                                              color: c.text,
                                              fontWeight: "800",
                                              fontSize: 14,
                                            }}
                                          >
                                            {h.title}
                                          </Text>
                                          <Text
                                            style={{
                                              color: c.muted,
                                              fontSize: 11,
                                            }}
                                          >
                                            {period} · Rekor {streak.bestStreak}{" "}
                                            hari · Ketuk untuk edit
                                          </Text>
                                        </Pressable>
                                        <Text
                                          style={{
                                            color: c.streak,
                                            fontWeight: "800",
                                            fontSize: 13,
                                          }}
                                        >
                                          🔥 {streak.currentStreak}
                                        </Text>
                                        <Text
                                          style={{
                                            color: doneToday
                                              ? c.success
                                              : c.muted,
                                            fontWeight: "800",
                                            fontSize: 12,
                                            marginLeft: 4,
                                          }}
                                        >
                                          {doneToday ? "✓ 1/1" : "0/1"}
                                        </Text>
                                      </View>
                                      <View
                                        style={{
                                          flexDirection: "row",
                                          justifyContent: "space-between",
                                        }}
                                      >
                                        {currentWeekDays.map((d) => {
                                          const checked = habitLogs.some(
                                            (l) =>
                                              l.habit_id === h.id &&
                                              l.log_date === d.iso
                                          );
                                          return (
                                            <Pressable
                                              key={d.iso}
                                              onPress={() =>
                                                toggleHabitDate(h.id, d.iso)
                                              }
                                              style={{
                                                width: 36,
                                                height: 36,
                                                borderRadius: 18,
                                                backgroundColor: checked
                                                  ? paletteItem.fg
                                                  : d.isToday
                                                  ? paletteItem.bg
                                                  : c.input,
                                                borderWidth:
                                                  d.isToday && !checked
                                                    ? 1.5
                                                    : 0,
                                                borderColor: paletteItem.fg,
                                                alignItems: "center",
                                                justifyContent: "center",
                                                opacity: d.isFuture ? 0.45 : 1,
                                              }}
                                            >
                                              {checked && (
                                                <Text
                                                  style={{
                                                    color: "#FFFFFF",
                                                    fontWeight: "900",
                                                    fontSize: 14,
                                                  }}
                                                >
                                                  ✓
                                                </Text>
                                              )}
                                            </Pressable>
                                          );
                                        })}
                                      </View>
                                    </View>
                                  );
                                })}
                              </View>
                            );
                          })}
                          {habits.length === 0 && (
                            <Text style={styles.empty}>
                              Belum ada habit. Pilih waktu
                              (Pagi/Siang/Sore/Malam) di bawah lalu tambah
                              habit!
                            </Text>
                          )}
                        </View>
                      )}
                      {habitViewMode === "Bulan" && (
                        <>
                          <View style={styles.card}>
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginBottom: 14,
                              }}
                            >
                              <Text
                                style={[
                                  styles.cardTitle,
                                  {
                                    marginBottom: 0,
                                    fontSize: 16,
                                    textTransform: "capitalize",
                                  },
                                ]}
                              >
                                {monthName}
                              </Text>
                              <Text
                                style={{
                                  color: c.muted,
                                  fontSize: 11,
                                  fontWeight: "700",
                                }}
                              >
                                Ketuk tanggal untuk detail
                              </Text>
                            </View>
                            <View
                              style={{ flexDirection: "row", marginBottom: 8 }}
                            >
                              {[
                                "Sen",
                                "Sel",
                                "Rab",
                                "Kam",
                                "Jum",
                                "Sab",
                                "Min",
                              ].map((d) => (
                                <Text
                                  key={d}
                                  style={{
                                    width: "14.28%",
                                    textAlign: "center",
                                    color: c.muted,
                                    fontSize: 11,
                                    fontWeight: "800",
                                  }}
                                >
                                  {d}
                                </Text>
                              ))}
                            </View>
                            <View
                              style={{
                                flexDirection: "row",
                                flexWrap: "wrap",
                              }}
                            >
                              {calendarCells.map((cell, idx) => {
                                if (!cell) {
                                  return (
                                    <View
                                      key={`empty-${idx}`}
                                      style={{ width: "14.28%", height: 44 }}
                                    />
                                  );
                                }
                                const doneCount = habitLogs.filter(
                                  (l) => l.log_date === cell.iso
                                ).length;
                                const totalHabits = habits.length;
                                const ratio =
                                  totalHabits > 0 ? doneCount / totalHabits : 0;
                                const isSelected =
                                  selectedCalendarDate === cell.iso;
                                const isToday = cell.iso === today();
                                let cellBg = c.input;
                                let cellText = c.text;
                                if (ratio >= 1) {
                                  cellBg = c.primary;
                                  cellText = themeText(c);
                                } else if (ratio > 0) {
                                  cellBg = c.accent;
                                  cellText = c.primary;
                                }
                                return (
                                  <View
                                    key={cell.iso}
                                    style={{
                                      width: "14.28%",
                                      height: 46,
                                      alignItems: "center",
                                      justifyContent: "center",
                                      padding: 2,
                                    }}
                                  >
                                    <Pressable
                                      onPress={() =>
                                        setSelectedCalendarDate(cell.iso)
                                      }
                                      style={{
                                        width: "100%",
                                        height: "100%",
                                        borderRadius: 11,
                                        backgroundColor: cellBg,
                                        borderWidth: isSelected
                                          ? 2
                                          : isToday
                                          ? 1
                                          : 0,
                                        borderColor: isSelected
                                          ? c.info
                                          : c.primary,
                                        alignItems: "center",
                                        justifyContent: "center",
                                      }}
                                    >
                                      <Text
                                        style={{
                                          color: cellText,
                                          fontWeight:
                                            isToday || isSelected
                                              ? "900"
                                              : "700",
                                          fontSize: 12,
                                        }}
                                      >
                                        {cell.dayNum}
                                      </Text>
                                      {totalHabits > 0 && doneCount > 0 && (
                                        <Text
                                          style={{
                                            color: cellText,
                                            fontSize: 8,
                                            fontWeight: "800",
                                            marginTop: 1,
                                          }}
                                        >
                                          {doneCount}/{totalHabits}
                                        </Text>
                                      )}
                                    </Pressable>
                                  </View>
                                );
                              })}
                            </View>
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "flex-end",
                                gap: 12,
                                marginTop: 12,
                                paddingTop: 10,
                                borderTopWidth: 1,
                                borderTopColor: c.line,
                              }}
                            >
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <View
                                  style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 3,
                                    backgroundColor: c.input,
                                  }}
                                />
                                <Text style={{ color: c.muted, fontSize: 10 }}>
                                  0%
                                </Text>
                              </View>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <View
                                  style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 3,
                                    backgroundColor: c.accent,
                                  }}
                                />
                                <Text style={{ color: c.muted, fontSize: 10 }}>
                                  Sebagian
                                </Text>
                              </View>
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <View
                                  style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 3,
                                    backgroundColor: c.primary,
                                  }}
                                />
                                <Text style={{ color: c.muted, fontSize: 10 }}>
                                  100% Beres
                                </Text>
                              </View>
                            </View>
                          </View>
                          <View style={styles.card}>
                            <Text style={styles.cardTitle}>
                              Habit Tanggal{" "}
                              {new Date(
                                `${selectedCalendarDate}T12:00:00`
                              ).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                              })}
                            </Text>
                            {(
                              ["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]
                            ).map((period) => {
                              const groupHabits = habits.filter(
                                (h) => (h.time_of_day ?? "Pagi") === period
                              );
                              if (groupHabits.length === 0) return null;
                              const meta = periodMeta[period];
                              return (
                                <View key={period} style={{ marginTop: 8 }}>
                                  <Text
                                    style={{
                                      color: meta.badgeText,
                                      fontWeight: "900",
                                      fontSize: 11,
                                      marginBottom: 4,
                                    }}
                                  >
                                    {meta.icon} {period.toUpperCase()}
                                  </Text>
                                  {groupHabits.map((h) => {
                                    const checked = habitLogs.some(
                                      (l) =>
                                        l.habit_id === h.id &&
                                        l.log_date === selectedCalendarDate
                                    );
                                    return (
                                      <Pressable
                                        key={h.id}
                                        onPress={() =>
                                          toggleHabitDate(
                                            h.id,
                                            selectedCalendarDate
                                          )
                                        }
                                        style={{
                                          flexDirection: "row",
                                          alignItems: "center",
                                          paddingVertical: 9,
                                          borderTopWidth: 1,
                                          borderTopColor: c.line,
                                          gap: 10,
                                        }}
                                      >
                                        <View
                                          style={[
                                            styles.checkbox,
                                            checked && styles.checked,
                                          ]}
                                        >
                                          {checked && (
                                            <Text style={styles.checkmark}>
                                              ✓
                                            </Text>
                                          )}
                                        </View>
                                        <Text
                                          style={{
                                            flex: 1,
                                            color: checked ? c.muted : c.text,
                                            textDecorationLine: checked
                                              ? "line-through"
                                              : "none",
                                            fontWeight: "600",
                                            fontSize: 13,
                                          }}
                                        >
                                          {h.title}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              );
                            })}
                            {habits.length === 0 && (
                              <Text style={styles.empty}>
                                Belum ada habit yang ditambahkan.
                              </Text>
                            )}
                          </View>
                        </>
                      )}
                    </>
                  );
                })()}

              {/* ================= RAPOR ================= */}
              {tab === "Rapor" && (
                <>
                  <Text style={styles.heading}>Rapor progres</Text>
                  <Text style={styles.subtitle}>
                    Ringkasan pencapaian berdasarkan data yang tersimpan.
                  </Text>
                  <View style={styles.stats}>
                    <Stat
                      value={`${completedTasks}`}
                      label="Total tugas selesai"
                      styles={styles}
                    />
                    <Stat
                      value={`${completedHabits}`}
                      label="Habit hari ini"
                      styles={styles}
                    />
                  </View>
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Penyelesaian tugas</Text>
                    <Text style={styles.bigNumber}>
                      {tasks.length
                        ? Math.round((completedTasks / tasks.length) * 100)
                        : 0}
                      %
                    </Text>
                    <Text style={styles.smallMuted}>
                      {completedTasks} dari {tasks.length} tugas telah selesai
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${
                              tasks.length
                                ? (completedTasks / tasks.length) * 100
                                : 0
                            }%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                  <View style={styles.card}>
                    <Text style={[styles.cardTitle, { color: c.text }]}>
                      Habit hari ini
                    </Text>
                    <Text style={[styles.bigNumber, { color: c.text }]}>
                      {habits.length
                        ? Math.round((completedHabits / habits.length) * 100)
                        : 0}
                      %
                    </Text>
                    <Text style={[styles.smallMuted, { color: c.muted }]}>
                      {completedHabits} dari {habits.length} habit ditandai
                      selesai hari ini
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${
                              habits.length
                                ? (completedHabits / habits.length) * 100
                                : 0
                            }%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                  <Text style={styles.note}>
                    Catatan: statistik mingguan dan bulanan akan ditambahkan
                    pada tahap berikutnya. Data rapor saat ini dihitung dari
                    data tugas dan habit yang tersimpan.
                  </Text>
                </>
              )}

              {/* ================= COUNTDOWN ================= */}
              {tab === "Hitung mundur" && (
                <CountdownTab
                  onChanged={load}
                  isDark={theme === "Dark"}
                  palette={c}
                  currentUserId={currentUserId}
                  friends={friends}
                  friendlyDbError={friendlyDbError}
                />
              )}

              {/* ================= PENGATURAN ================= */}
              {tab === "Pengaturan" && (
                <>
                  <Text style={styles.heading}>Pengaturan</Text>
                  <Text style={styles.subtitle}>
                    Atur tampilan, pertemanan, dan preferensi INGETIN.
                  </Text>
                  <View style={styles.card}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 14,
                      }}
                    >
                      <Pressable
                        onPress={pickAndUploadAvatar}
                        disabled={avatarUploading}
                        accessibilityRole="button"
                        accessibilityLabel="Ubah foto profil"
                        style={{
                          width: 72,
                          height: 72,
                          borderRadius: 36,
                          position: "relative",
                        }}
                      >
                        <Avatar
                          uri={avatarUrl}
                          name={userName}
                          size={72}
                          c={c}
                        />
                        <View
                          style={{
                            position: "absolute",
                            right: 0,
                            bottom: 0,
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            backgroundColor: c.primary,
                            borderWidth: 2,
                            borderColor: c.surface,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Ionicons
                            name="camera"
                            size={13}
                            color={c.onPrimary}
                          />
                        </View>
                        {avatarUploading ? (
                          <View
                            style={{
                              position: "absolute",
                              top: 0,
                              left: 0,
                              right: 0,
                              bottom: 0,
                              borderRadius: 36,
                              backgroundColor: c.overlay,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <ActivityIndicator
                              size="small"
                              color={c.onPrimary}
                            />
                          </View>
                        ) : null}
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { marginBottom: 2 }]}>
                          {userName}
                        </Text>
                        <Text style={[styles.smallMuted, { marginBottom: 0 }]}>
                          {isGuestUser
                            ? "Mode Tamu (Guest)"
                            : session?.user?.email}
                        </Text>
                        {avatarUrl ? (
                          <Pressable
                            onPress={handleRemoveAvatar}
                            disabled={avatarUploading}
                            hitSlop={10}
                            style={{
                              alignSelf: "flex-start",
                              minHeight: 44,
                              justifyContent: "center",
                              marginTop: 2,
                            }}
                          >
                            <Text
                              style={{
                                color: c.danger,
                                fontSize: 12,
                                fontWeight: "700",
                              }}
                            >
                              Hapus foto
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={() => {
                          setNewDisplayName(userName);
                          setEditingName(!editingName);
                        }}
                        style={{
                          backgroundColor: c.input,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 10,
                        }}
                      >
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "800",
                            fontSize: 11,
                          }}
                        >
                          {editingName ? "Batal" : "Edit"}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setAccountModalVisible(true)}
                        accessibilityRole="button"
                        accessibilityLabel="Pengaturan Akun"
                        hitSlop={8}
                        style={{
                          minWidth: 44,
                          minHeight: 44,
                          alignItems: "center",
                          justifyContent: "center",
                          marginRight: -8,
                        }}
                      >
                        <Ionicons
                          name="settings-outline"
                          size={20}
                          color={c.muted}
                        />
                      </Pressable>
                    </View>
                    {editingName && (
                      <View style={{ marginBottom: 14 }}>
                        <TextInput
                          value={newDisplayName}
                          onChangeText={setNewDisplayName}
                          placeholder="Nama tampilan baru..."
                          placeholderTextColor={c.muted}
                          style={[styles.input, { marginBottom: 8 }]}
                        />
                        <Pressable
                          onPress={handleSaveDisplayName}
                          disabled={savingProfile}
                          style={[
                            styles.primaryButton,
                            { opacity: savingProfile ? 0.6 : 1 },
                          ]}
                        >
                          <Text style={styles.primaryButtonText}>
                            {savingProfile ? "Menyimpan..." : "Simpan Nama"}
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    {/* KREDENSIAL OTOMATIS AKUN TAMU */}
                    {isGuestUser && guestCredentials && (
                      <View
                        style={{
                          backgroundColor: c.input,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: c.line,
                          padding: 12,
                          marginBottom: 14,
                          gap: 6,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: c.muted,
                              fontSize: 10,
                              fontWeight: "700",
                              letterSpacing: 0.5,
                            }}
                          >
                            KREDENSIAL LOGIN AKUN TAMU
                          </Text>
                          <Pressable
                            onPress={() =>
                              setShowGuestPassword(!showGuestPassword)
                            }
                            hitSlop={8}
                          >
                            <Text
                              style={{
                                color: c.primary,
                                fontSize: 11,
                                fontWeight: "700",
                              }}
                            >
                              {showGuestPassword ? "Sembunyikan" : "Lihat Sandi"}
                            </Text>
                          </Pressable>
                        </View>
                        <Text
                          style={{
                            color: c.text,
                            fontSize: 12,
                            fontWeight: "600",
                          }}
                        >
                          Email: {guestCredentials.email}
                        </Text>
                        <Text
                          style={{
                            color: c.text,
                            fontSize: 12,
                            fontWeight: "600",
                          }}
                        >
                          Password:{" "}
                          {showGuestPassword
                            ? guestCredentials.password
                            : "••••••••••••"}
                        </Text>
                        <Text style={{ color: c.muted, fontSize: 11 }}>
                          Simpan email & password ini jika ingin login ulang di
                          perangkat lain.
                        </Text>
                        <Pressable
                          onPress={() => {
                            copyToClipboard(
                              `Email: ${guestCredentials.email}\nPassword: ${guestCredentials.password}`
                            );
                            Alert.alert(
                              "Kredensial Disalin! 📋",
                              "Email dan password akun tamu sudah disalin ke clipboard."
                            );
                          }}
                          style={{
                            alignSelf: "flex-start",
                            backgroundColor: c.surface,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 8,
                            marginTop: 2,
                          }}
                        >
                          <Text
                            style={{
                              color: c.primary,
                              fontSize: 11,
                              fontWeight: "800",
                            }}
                          >
                            Salin Email & Password 📋
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    <View
                      style={{
                        flexDirection: "row",
                        backgroundColor: c.input,
                        borderRadius: 12,
                        paddingVertical: 10,
                        marginBottom: 14,
                      }}
                    >
                      <View style={{ flex: 1, alignItems: "center" }}>
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          {completedTasks}
                        </Text>
                        <Text style={{ color: c.muted, fontSize: 10 }}>
                          Tugas Selesai
                        </Text>
                      </View>
                      <View style={{ flex: 1, alignItems: "center" }}>
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          {habits.length}
                        </Text>
                        <Text style={{ color: c.muted, fontSize: 10 }}>
                          Habit Aktif
                        </Text>
                      </View>
                      <View style={{ flex: 1, alignItems: "center" }}>
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          {friends.length}
                        </Text>
                        <Text style={{ color: c.muted, fontSize: 10 }}>
                          Teman
                        </Text>
                      </View>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        backgroundColor: c.accent,
                        paddingHorizontal: 14,
                        paddingVertical: 11,
                        borderRadius: 12,
                      }}
                    >
                      <View>
                        <Text
                          style={{
                            color: c.muted,
                            fontSize: 10,
                            fontWeight: "700",
                          }}
                        >
                          USERNAME
                        </Text>
                        <Text
                          style={{
                            color: c.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          {activeUsername === "-" ? "-" : `@${activeUsername}`}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            setUsernameInput(
                              activeUsername === "-" ? "" : activeUsername
                            );
                            setEditingUsername(!editingUsername);
                          }}
                          style={{
                            backgroundColor: c.surface,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 9,
                          }}
                        >
                          <Text
                            style={{
                              color: c.primary,
                              fontWeight: "800",
                              fontSize: 11,
                            }}
                          >
                            {editingUsername ? "Batal" : "Ubah"}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            const toCopy =
                              activeUsername === "-"
                                ? "-"
                                : `@${activeUsername}`;
                            copyToClipboard(toCopy);
                            Alert.alert(
                              "Username Disalin! 📋",
                              `Username "${toCopy}" sudah disalin ke clipboard.`
                            );
                          }}
                          style={{ justifyContent: "center" }}
                        >
                          <Text
                            style={{
                              color: c.primary,
                              fontWeight: "800",
                              fontSize: 12,
                            }}
                          >
                            Salin 📋
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                    {editingUsername && (
                      <View style={{ marginTop: 10 }}>
                        <TextInput
                          value={usernameInput}
                          onChangeText={(val) =>
                            setUsernameInput(normalizeUsername(val))
                          }
                          placeholder="Username baru (3-16 huruf kecil/angka/_)"
                          placeholderTextColor={c.muted}
                          autoCapitalize="none"
                          maxLength={16}
                          returnKeyType="done"
                          onSubmitEditing={handleSaveUsername}
                          style={[styles.input, { marginBottom: 8 }]}
                        />
                        <Pressable
                          onPress={handleSaveUsername}
                          disabled={savingUsername}
                          style={[
                            styles.primaryButton,
                            { opacity: savingUsername ? 0.6 : 1 },
                          ]}
                        >
                          <Text style={styles.primaryButtonText}>
                            {savingUsername
                              ? "Menyimpan..."
                              : "Simpan Username"}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>

                  {/* KARTU DAFTAR TEMAN */}
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>
                      Daftar Teman ({friends.length})
                    </Text>
                    <Text
                      style={[
                        styles.smallMuted,
                        { marginTop: 0, marginBottom: 10 },
                      ]}
                    >
                      Simpan teman dengan username (@nama) agar mudah dipilih
                      saat membuat tugas bareng.
                    </Text>
                    <View
                      style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}
                    >
                      <TextInput
                        value={addFriendUsernameInput}
                        onChangeText={setAddFriendUsernameInput}
                        placeholder="Username teman (cth: @radit_6)"
                        placeholderTextColor={c.muted}
                        autoCapitalize="none"
                        maxLength={17}
                        returnKeyType="done"
                        onSubmitEditing={handleAddFriend}
                        style={[styles.input, { flex: 1, marginBottom: 0 }]}
                      />
                      <Pressable
                        onPress={handleAddFriend}
                        disabled={friendLoading}
                        style={{
                          backgroundColor: c.primary,
                          borderRadius: 12,
                          paddingHorizontal: 16,
                          justifyContent: "center",
                          opacity: friendLoading ? 0.6 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: themeText(c),
                            fontWeight: "800",
                            fontSize: 13,
                          }}
                        >
                          {friendLoading ? "..." : "Tambah"}
                        </Text>
                      </Pressable>
                    </View>
                    {friends.length === 0 ? (
                      <Text style={styles.smallMuted}>
                        Belum ada teman tersimpan.
                      </Text>
                    ) : (
                      friends.map((f) => (
                        <View
                          key={f.id}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingVertical: 10,
                            borderTopWidth: 1,
                            borderTopColor: c.line,
                            gap: 10,
                          }}
                        >
                          <Avatar
                            uri={f.avatar_url}
                            name={f.display_name}
                            size={36}
                            c={c}
                          />
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{
                                color: c.text,
                                fontWeight: "700",
                                fontSize: 13,
                              }}
                            >
                              {f.display_name}
                            </Text>
                            <Text style={{ color: c.muted, fontSize: 11 }}>
                              @{f.username}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              setTargetFriendUsername(`@${f.username}`);
                              setTab("Tugas");
                            }}
                            style={{
                              backgroundColor: c.accent,
                              paddingHorizontal: 12,
                              minHeight: 44,
                              justifyContent: "center",
                              borderRadius: 10,
                            }}
                          >
                            <Text
                              style={{
                                color: c.primary,
                                fontWeight: "800",
                                fontSize: 11,
                              }}
                            >
                              Pilih
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleRemoveFriend(f)}
                            hitSlop={8}
                          >
                            <Text
                              style={{
                                color: c.danger,
                                fontWeight: "800",
                                fontSize: 16,
                              }}
                            >
                              ×
                            </Text>
                          </Pressable>
                        </View>
                      ))
                    )}
                  </View>

                  <Pressable
                    onPress={() => setThemeModalOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ubah tema, saat ini ${accent} ${
                      theme === "Dark" ? "Gelap" : "Terang"
                    }`}
                    style={[styles.card, styles.themeTriggerRow]}
                  >
                    <View
                      style={[
                        styles.themeTriggerDot,
                        { backgroundColor: c.primary },
                      ]}
                    />
                    <View style={styles.themeTriggerTextWrap}>
                      <Text style={styles.rowText}>Tema</Text>
                      <Text style={styles.rowDescription}>
                        {accent} · {theme === "Dark" ? "Gelap" : "Terang"}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={c.muted}
                    />
                  </Pressable>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>
                      Pengingat & Notifikasi 🔔
                    </Text>
                    <Text style={styles.rowDescription}>
                      Aktifkan pengingat deadline tugas, rutinitas habit, dan
                      hari penting.
                    </Text>
                    <Pressable
                      onPress={async () => {
                        try {
                          const granted = await requestNotificationPermission();
                          if (!granted) {
                            Alert.alert(
                              "Izin ditolak",
                              "Aktifkan izin notifikasi dulu."
                            );
                            return;
                          }
                          await tesNotifikasi();
                          Alert.alert(
                            "Tes dijadwalkan",
                            "Notifikasi akan muncul dalam 5 detik."
                          );
                        } catch (error) {
                          console.error("Tes notifikasi gagal:", error);
                          Alert.alert("Gagal", "Notifikasi gagal dijadwalkan.");
                        }
                      }}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>
                        Tes Notifikasi (5 Detik)
                      </Text>
                    </Pressable>
                    <Text style={styles.smallMuted}>
                      Tugas: H-1 dan hari deadline pukul 09.00. Habit: setiap
                      hari pukul 20.00. Countdown: H-1 pukul 09.00.
                    </Text>
                  </View>
                </>
              )}
            </ScrollView>

            {tab === "Hari Ini" && (
              <View
                style={[
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: c.surface,
                    marginHorizontal: 16,
                    marginBottom: 8,
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                    borderRadius: 28,
                    borderWidth: 1,
                    borderColor: c.line,
                    gap: 8,
                  },
                  isDesktop && styles.desktopQuickBar,
                ]}
              >
                <TextInput
                  value={quickInput}
                  onChangeText={setQuickInput}
                  placeholder="Tulis tugas hari ini..."
                  placeholderTextColor={c.muted}
                  onSubmitEditing={handleQuickAdd}
                  returnKeyType="done"
                  style={{
                    flex: 1,
                    color: c.text,
                    fontSize: 14,
                    paddingVertical: 8,
                  }}
                />
                <Pressable
                  onPress={handleQuickAdd}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: c.primary,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: themeText(c),
                      fontSize: 22,
                      fontWeight: "700",
                      lineHeight: 24,
                    }}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            )}

            {tab === "Habit" && (
              <View
                style={[
                  {
                    backgroundColor: c.surface,
                    marginHorizontal: 16,
                    marginBottom: 8,
                    paddingHorizontal: 14,
                    paddingTop: 8,
                    paddingBottom: 6,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: c.line,
                  },
                  isDesktop && styles.desktopQuickBar,
                ]}
              >
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map(
                    (t) => {
                      const active = habitTimeOfDay === t;
                      const icon =
                        t === "Pagi"
                          ? "🌅"
                          : t === "Siang"
                          ? "☀️"
                          : t === "Sore"
                          ? "🌇"
                          : "🌙";
                      return (
                        <Pressable
                          key={t}
                          onPress={() => setHabitTimeOfDay(t)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 12,
                            backgroundColor: active ? c.accent : c.input,
                          }}
                        >
                          <Text
                            style={{
                              color: active ? c.primary : c.muted,
                              fontSize: 11,
                              fontWeight: "800",
                            }}
                          >
                            {icon} {t}
                          </Text>
                        </Pressable>
                      );
                    }
                  )}
                </View>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <TextInput
                    value={habitTitle}
                    onChangeText={setHabitTitle}
                    placeholder={`Tambah habit ${habitTimeOfDay.toLowerCase()}...`}
                    placeholderTextColor={c.muted}
                    onSubmitEditing={addHabit}
                    returnKeyType="done"
                    style={{
                      flex: 1,
                      color: c.text,
                      fontSize: 14,
                      paddingVertical: 6,
                    }}
                  />
                  <Pressable
                    onPress={addHabit}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: c.primary,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: c.onPrimary,
                        fontSize: 22,
                        fontWeight: "700",
                        lineHeight: 24,
                      }}
                    >
                      +
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            <Modal
              visible={editingHabit !== null}
              transparent
              animationType="fade"
              onRequestClose={() => setEditingHabit(null)}
            >
              <Pressable
                onPress={() => setEditingHabit(null)}
                style={{
                  flex: 1,
                  backgroundColor: c.overlay,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 22,
                }}
              >
                <Pressable
                  onPress={() => {}}
                  style={{
                    width: "100%",
                    maxWidth: 460,
                    backgroundColor: c.surface,
                    borderRadius: 22,
                    padding: 18,
                  }}
                >
                  <Text
                    style={[
                      styles.cardTitle,
                      { fontSize: 17, marginBottom: 12 },
                    ]}
                  >
                    Edit Habit
                  </Text>
                  <Text style={styles.fieldLabel}>Nama Habit</Text>
                  <TextInput
                    value={editHabitTitle}
                    onChangeText={setEditHabitTitle}
                    placeholder="Nama habit..."
                    placeholderTextColor={c.muted}
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>Pilih Ikon</Text>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 14,
                    }}
                  >
                    {HABIT_ICON_CHOICES.map((ic) => {
                      const active = editHabitIcon === ic;
                      return (
                        <Pressable
                          key={ic}
                          onPress={() => setEditHabitIcon(ic)}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: active ? c.accent : c.input,
                            borderWidth: active ? 2 : 0,
                            borderColor: c.primary,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ fontSize: 18 }}>{ic}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.fieldLabel}>Waktu Pelaksanaan</Text>
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 18,
                    }}
                  >
                    {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map(
                      (t) => {
                        const active = editHabitTime === t;
                        const icon =
                          t === "Pagi"
                            ? "🌅"
                            : t === "Siang"
                            ? "☀️"
                            : t === "Sore"
                            ? "🌇"
                            : "🌙";
                        return (
                          <Pressable
                            key={t}
                            onPress={() => setEditHabitTime(t)}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              borderRadius: 12,
                              backgroundColor: active ? c.accent : c.input,
                            }}
                          >
                            <Text
                              style={{
                                color: active ? c.primary : c.muted,
                                fontWeight: "800",
                                fontSize: 12,
                              }}
                            >
                              {icon} {t}
                            </Text>
                          </Pressable>
                        );
                      }
                    )}
                  </View>
                  <Pressable
                    onPress={saveEditHabit}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      Simpan Perubahan
                    </Text>
                  </Pressable>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      marginTop: 12,
                    }}
                  >
                    <Pressable
                      onPress={() => {
                        if (!editingHabit) return;
                        const target = editingHabit;
                        setEditingHabit(null);
                        Alert.alert(
                          "Hapus Habit?",
                          `Hapus "${target.title}"?`,
                          [
                            { text: "Batal", style: "cancel" },
                            {
                              text: "Hapus",
                              style: "destructive",
                              onPress: () => deleteHabit(target.id),
                            },
                          ]
                        );
                      }}
                    >
                      <Text
                        style={{
                          color: c.danger,
                          fontWeight: "800",
                          fontSize: 12,
                        }}
                      >
                        Hapus Habit
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setEditingHabit(null)}>
                      <Text
                        style={{
                          color: c.muted,
                          fontWeight: "700",
                          fontSize: 12,
                        }}
                      >
                        Batal
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              </Pressable>
            </Modal>

            <Modal
              visible={showLogoutConfirm}
              transparent
              animationType="fade"
              onRequestClose={() => {
                if (!loggingOut) setShowLogoutConfirm(false);
              }}
            >
              <Pressable
                onPress={() => {
                  if (!loggingOut) setShowLogoutConfirm(false);
                }}
                style={{
                  flex: 1,
                  backgroundColor: c.overlay,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 22,
                }}
              >
                <Pressable
                  onPress={() => {}}
                  style={{
                    width: "100%",
                    maxWidth: 400,
                    backgroundColor: c.surface,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: c.line,
                    padding: 18,
                  }}
                >
                  <Text
                    style={[
                      styles.cardTitle,
                      { fontSize: 17, marginBottom: 8 },
                    ]}
                  >
                    Keluar Akun?
                  </Text>
                  <Text style={[styles.note, { marginBottom: 18 }]}>
                    {isGuestUser
                      ? "Akun tamu belum diamankan. Buat password terlebih dahulu sebelum logout agar akun ini bisa digunakan kembali."
                      : isSecuredGuestAccount
                        ? `Login kembali menggunakan username @${activeUsername} dan password akunmu.`
                        : "Kamu harus login kembali untuk masuk ke akun ini."}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "flex-end",
                      gap: 10,
                    }}
                  >
                    <Pressable
                      onPress={() => setShowLogoutConfirm(false)}
                      disabled={loggingOut}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: c.input,
                        opacity: loggingOut ? 0.6 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: c.muted,
                          fontWeight: "700",
                          fontSize: 13,
                        }}
                      >
                        Batal
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={performLogout}
                      disabled={loggingOut}
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: c.dangerSoft,
                        opacity: loggingOut ? 0.6 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: c.danger,
                          fontWeight: "800",
                          fontSize: 13,
                        }}
                      >
                        {loggingOut ? "Keluar..." : "Keluar"}
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              </Pressable>
            </Modal>

            <Modal
              visible={accountModalVisible}
              transparent
              animationType="fade"
              onRequestClose={() => setAccountModalVisible(false)}
            >
              <Pressable
                onPress={() => setAccountModalVisible(false)}
                style={{
                  flex: 1,
                  backgroundColor: c.overlay,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 22,
                }}
              >
                <Pressable
                  onPress={(e) => e.stopPropagation()}
                  style={{
                    width: "100%",
                    maxWidth: 400,
                    backgroundColor: c.surface,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: c.line,
                    padding: 18,
                  }}
                >
                  <Text
                    style={[
                      styles.cardTitle,
                      { fontSize: 17, marginBottom: 4 },
                    ]}
                  >
                    Pengaturan Akun
                  </Text>
                  <Text style={[styles.note, { marginBottom: 16 }]}>
                    {activeUsername !== "-" ? `@${activeUsername}` : userName}
                  </Text>
                  {isGuestUser && (
                    <View
                      style={{
                        backgroundColor: c.input,
                        borderRadius: 12,
                        padding: 12,
                        marginBottom: 12,
                        gap: 8,
                      }}
                    >
                      <Text style={{ color: c.text, fontWeight: "800", fontSize: 13 }}>
                        Amankan Akun Tamu
                      </Text>
                      <Text style={{ color: c.muted, fontSize: 11, lineHeight: 16 }}>
                        Buat password agar akun ini bisa dibuka kembali dengan username. Akun tamu tidak memiliki email pemulihan, jadi simpan password dengan aman.
                      </Text>
                      <TextInput
                        value={guestPasswordInput}
                        onChangeText={setGuestPasswordInput}
                        placeholder="Password baru (min. 8 karakter)"
                        placeholderTextColor={c.muted}
                        secureTextEntry
                        autoCapitalize="none"
                        style={[styles.input, { marginBottom: 0 }]}
                      />
                      <TextInput
                        value={guestPasswordConfirm}
                        onChangeText={setGuestPasswordConfirm}
                        placeholder="Ulangi password"
                        placeholderTextColor={c.muted}
                        secureTextEntry
                        autoCapitalize="none"
                        style={[styles.input, { marginBottom: 0 }]}
                      />
                      <Pressable
                        onPress={handleSaveGuestPassword}
                        disabled={savingGuestPassword}
                        style={[
                          styles.primaryButton,
                          { opacity: savingGuestPassword ? 0.6 : 1 },
                        ]}
                      >
                        <Text style={styles.primaryButtonText}>
                          {savingGuestPassword ? "Menyimpan..." : "Simpan Password"}
                        </Text>
                      </Pressable>
                    </View>
                  )}
                  <Pressable
                    onPress={() => {
                      setAccountModalVisible(false);
                      handleLogout();
                    }}
                    disabled={loggingOut || deletingAccount}
                    style={{
                      backgroundColor: c.dangerSoft,
                      borderRadius: 12,
                      paddingVertical: 12,
                      minHeight: 44,
                      justifyContent: "center",
                      alignItems: "center",
                      opacity: loggingOut || deletingAccount ? 0.6 : 1,
                    }}
                  >
                    <Text
                      style={{
                        color: c.danger,
                        fontWeight: "800",
                        fontSize: 13,
                      }}
                    >
                      {loggingOut ? "Keluar..." : "Keluar Akun (Logout)"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setAccountModalVisible(false);
                      handleDeleteAccount();
                    }}
                    disabled={loggingOut || deletingAccount}
                    style={{
                      borderWidth: 1,
                      borderColor: c.danger,
                      borderRadius: 12,
                      paddingVertical: 12,
                      minHeight: 44,
                      justifyContent: "center",
                      alignItems: "center",
                      marginTop: 10,
                      opacity: loggingOut || deletingAccount ? 0.6 : 1,
                    }}
                  >
                    <Text
                      style={{
                        color: c.danger,
                        fontWeight: "800",
                        fontSize: 13,
                      }}
                    >
                      {deletingAccount
                        ? "Menghapus Akun..."
                        : "Hapus Akun Permanen"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setAccountModalVisible(false)}
                    style={{
                      backgroundColor: c.input,
                      borderRadius: 12,
                      paddingVertical: 11,
                      minHeight: 44,
                      justifyContent: "center",
                      alignItems: "center",
                      marginTop: 10,
                    }}
                  >
                    <Text
                      style={{
                        color: c.muted,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                    >
                      Tutup
                    </Text>
                  </Pressable>
                </Pressable>
              </Pressable>
            </Modal>

            <ThemePickerModal
              c={c}
              styles={styles}
              theme={theme}
              accent={accent}
              onChangeTheme={changeTheme}
              onChangeAccent={changeAccent}
              visible={themeModalOpen}
              onClose={() => setThemeModalOpen(false)}
              isDesktop={isDesktop}
            />

            {!isDesktop && (
              <View style={styles.nav}>
                {TABS.map((item, index) => (
                  <Pressable
                    key={item}
                    style={styles.navItem}
                    onPress={() => setTab(item)}
                  >
                    <Ionicons
                      name={
                        tab === item
                          ? TAB_ICONS_ACTIVE[index]
                          : TAB_ICONS[index]
                      }
                      size={22}
                      color={tab === item ? c.primary : c.muted}
                    />
                    <Text
                      style={[
                        styles.navLabel,
                        tab === item && styles.navActive,
                      ]}
                      numberOfLines={1}
                    >
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type AvatarProps = {
  uri?: string | null;
  name: string;
  size: number;
  c: Palette;
};

function Avatar({ uri, name, size, c }: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [uri]);

  if (uri && !imgError) {
    return (
      <Image
        source={{ uri }}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.accent,
        }}
      />
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.accent,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: c.primary,
          fontWeight: "700",
          fontSize: Math.max(10, Math.round(size * 0.42)),
        }}
      >
        {(name.trim().charAt(0) || "?").toUpperCase()}
      </Text>
    </View>
  );
}

type AppStyles = ReturnType<typeof makeStyles>;

type ThemePickerModalProps = {
  c: Palette;
  styles: AppStyles;
  theme: ThemeMode;
  accent: AccentName;
  onChangeTheme: (next: ThemeMode) => void;
  onChangeAccent: (next: AccentName) => void;
  visible: boolean;
  onClose: () => void;
  isDesktop: boolean;
};

function ThemePickerModal({
  c,
  styles,
  theme,
  accent,
  onChangeTheme,
  onChangeAccent,
  visible,
  onClose,
  isDesktop,
}: ThemePickerModalProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={[
          styles.themeModalBackdrop,
          isDesktop
            ? styles.themeModalBackdropDesktop
            : styles.themeModalBackdropMobile,
        ]}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.themeModalCard,
            isDesktop
              ? styles.themeModalCardDesktop
              : [
                  styles.themeModalCardMobile,
                  { paddingBottom: Math.max(insets.bottom, 16) + 8 },
                ],
          ]}
        >
          <View style={styles.themeModalHeader}>
            <Text style={[styles.cardTitle, styles.themeModalTitle]}>Tema</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup pemilih tema"
              style={styles.themeModalCloseBtn}
            >
              <Ionicons name="close" size={20} color={c.muted} />
            </Pressable>
          </View>

          <Text style={styles.fieldLabel}>MODE</Text>
          <View
            style={styles.themeSegmented}
            accessibilityRole="radiogroup"
            accessibilityLabel="Mode tampilan"
          >
            {(
              [
                { value: "Light", label: "Terang" },
                { value: "Dark", label: "Gelap" },
              ] as const
            ).map((opt) => {
              const selected = theme === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => onChangeTheme(opt.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Mode ${opt.label}`}
                  style={[
                    styles.themeSegment,
                    selected && styles.themeSegmentActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.themeSegmentText,
                      selected && styles.themeSegmentTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>WARNA</Text>
          <View
            style={styles.themeSwatchGrid}
            accessibilityRole="radiogroup"
            accessibilityLabel="Pilihan warna aksen"
          >
            {ACCENT_NAMES.map((name) => {
              const selected = accent === name;
              const swatchTokens = ACCENTS[name][theme];
              return (
                <Pressable
                  key={name}
                  onPress={() => onChangeAccent(name)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Warna ${name}`}
                  style={styles.themeSwatchItem}
                >
                  <View
                    style={[
                      styles.themeSwatchRing,
                      selected && { borderColor: c.text },
                    ]}
                  >
                    <View
                      style={[
                        styles.themeSwatchCircle,
                        { backgroundColor: swatchTokens.primary },
                      ]}
                    >
                      {selected ? (
                        <Ionicons
                          name="checkmark"
                          size={20}
                          color={swatchTokens.onPrimary}
                        />
                      ) : null}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.themeSwatchLabel,
                      selected && styles.themeSwatchLabelActive,
                    ]}
                  >
                    {name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View pointerEvents="none" style={styles.themePreviewCard}>
            <View style={styles.themePreviewHeader}>
              <Text style={styles.themePreviewTitle}>Pratinjau</Text>
              <Text style={styles.themePreviewMeta}>
                {accent} · {theme === "Dark" ? "Gelap" : "Terang"}
              </Text>
            </View>
            <View style={styles.themePreviewRow}>
              <View
                style={[styles.chip, styles.chipActive, styles.themePreviewChip]}
              >
                <Text style={[styles.chipText, styles.chipTextActive]}>
                  Aktif
                </Text>
              </View>
              <View style={styles.themePreviewButton}>
                <Text style={styles.themePreviewButtonText}>Simpan</Text>
              </View>
            </View>
          </View>

          <Pressable onPress={onClose} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Selesai</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Stat({ value, label, styles }: any) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, right, styles }: any) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.muted}>{right}</Text>
    </View>
  );
}

function Chip({ label, active, onPress, styles }: any) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function TaskRow({ task, onToggle, onDelete, onEdit, styles }: any) {
  const overdue =
    !task.completed && !!task.due_date && task.due_date < today();
  const dueLabel = task.due_date
    ? `Deadline ${task.due_date}`
    : "Tanpa deadline";
  return (
    <View style={styles.listRow}>
      <Pressable
        onPress={onToggle}
        style={[styles.checkbox, task.completed && styles.checked]}
      >
        {task.completed ? <Text style={styles.checkmark}>✓</Text> : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowText, task.completed && styles.strike]}>
          {task.title}
        </Text>
        <Text style={styles.rowDescription}>
          {task.category} · Prioritas {task.priority}
        </Text>
        <Text style={[styles.rowDescription, overdue && styles.overdueText]}>
          {overdue ? "Terlambat · " : ""}
          {dueLabel}
        </Text>
      </View>
      {onEdit ? (
        <Pressable onPress={onEdit} hitSlop={10} style={styles.rowAction}>
          <Text style={styles.editText}>Edit</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={onDelete} hitSlop={10}>
        <Text style={styles.deleteText}>×</Text>
      </Pressable>
    </View>
  );
}

function computeStreak(dates: string[]) {
  const uniqueDates = [...new Set(dates)].sort();
  const dayMs = 24 * 60 * 60 * 1000;
  const toDayNumber = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return Date.UTC(year, month - 1, day) / dayMs;
  };
  const dateNumbers = uniqueDates.map(toDayNumber);
  const [year, month, day] = today().split("-").map(Number);
  const todayNumber = Date.UTC(year, month - 1, day) / dayMs;
  let currentStreak = 0;
  let cursor = dateNumbers.includes(todayNumber)
    ? todayNumber
    : todayNumber - 1;
  while (dateNumbers.includes(cursor)) {
    currentStreak++;
    cursor--;
  }
  let bestStreak = 0;
  let runningStreak = 0;
  let previousDay: number | null = null;
  for (const dateNumber of dateNumbers) {
    if (previousDay !== null && dateNumber === previousDay + 1) {
      runningStreak++;
    } else {
      runningStreak = 1;
    }
    bestStreak = Math.max(bestStreak, runningStreak);
    previousDay = dateNumber;
  }
  return {
    currentStreak,
    bestStreak,
  };
}

function getHabitStreak(habitId: number, logs: HabitLog[]) {
  return computeStreak(
    logs.filter((log) => log.habit_id === habitId).map((log) => log.log_date)
  );
}

function getSharedStreak(tasks: SharedTask[]) {
  const dates = tasks
    .filter((t) => t.completed && Boolean(t.completed_at))
    .map((t) => toLocalDateIso(t.completed_at!))
    .filter((d): d is string => d !== null);
  return computeStreak(dates);
}

function getHabitVisual(
  title: string,
  id: number,
  customIcon?: string | null
) {
  if (customIcon) {
    const colorMap: Record<string, { bg: string; fg: string }> = {
      "💧": { bg: "#E3EEFF", fg: "#2F6FED" },
      "🕌": { bg: "#E2F4EA", fg: "#1E8E5A" },
      "🏃": { bg: "#FCEBE1", fg: "#E06D2B" },
      "📚": { bg: "#EFE8FD", fg: "#7A49E5" },
      "🌙": { bg: "#FDF4D9", fg: "#C48A1D" },
      "🛏️": { bg: "#FCE7F3", fg: "#DB2777" },
      "💻": { bg: "#E0F2FE", fg: "#0284C7" },
      "🎯": { bg: "#FEF3C7", fg: "#D97706" },
      "🌱": { bg: "#DCFCE7", fg: "#16A34A" },
      "✨": { bg: "#F3E8FF", fg: "#9333EA" },
    };
    const chosenColor = colorMap[customIcon] ?? {
      bg: "#E3EEFF",
      fg: "#2F6FED",
    };
    return { ...chosenColor, icon: customIcon };
  }
  const t = title.toLowerCase();
  if (t.includes("air") || t.includes("minum")) {
    return { bg: "#E3EEFF", fg: "#2F6FED", icon: "💧" };
  }
  if (
    t.includes("ngaji") ||
    t.includes("quran") ||
    t.includes("doa") ||
    t.includes("sholat") ||
    t.includes("ibadah")
  ) {
    return { bg: "#E2F4EA", fg: "#1E8E5A", icon: "🕌" };
  }
  if (
    t.includes("olahraga") ||
    t.includes("lari") ||
    t.includes("jogging") ||
    t.includes("workout") ||
    t.includes("push up")
  ) {
    return { bg: "#FCEBE1", fg: "#E06D2B", icon: "🏃" };
  }
  if (
    t.includes("baca") ||
    t.includes("buku") ||
    t.includes("belajar") ||
    t.includes("kuliah")
  ) {
    return { bg: "#EFE8FD", fg: "#7A49E5", icon: "📚" };
  }
  if (t.includes("tidur") || t.includes("istirahat") || t.includes("malam")) {
    return { bg: "#FDF4D9", fg: "#C48A1D", icon: "🌙" };
  }
  if (
    t.includes("kasur") ||
    t.includes("tempat tidur") ||
    t.includes("rapikan") ||
    t.includes("kamar")
  ) {
    return { bg: "#FCE7F3", fg: "#DB2777", icon: "🛏️" };
  }
  if (
    t.includes("mata") ||
    t.includes("layar") ||
    t.includes("fokus") ||
    t.includes("kerja")
  ) {
    return { bg: "#E0F2FE", fg: "#0284C7", icon: "💻" };
  }
  const fallbacks = [
    { bg: "#E3EEFF", fg: "#2F6FED", icon: "✨" },
    { bg: "#E2F4EA", fg: "#1E8E5A", icon: "🌱" },
    { bg: "#FCEBE1", fg: "#E06D2B", icon: "🔥" },
    { bg: "#EFE8FD", fg: "#7A49E5", icon: "🎯" },
    { bg: "#FDF4D9", fg: "#C48A1D", icon: "⭐" },
  ];
  return fallbacks[id % fallbacks.length];
}

function elevation(c: Palette, level: 0 | 1 | 2 = 1) {
  if (level === 0) return {};
  const dark = c.mode === "Dark";
  const opacity = dark ? 0.5 : level === 1 ? 0.06 : 0.1;
  const radius = level === 1 ? 8 : 16;
  const offsetY = level === 1 ? 2 : 6;
  return Platform.select({
    web: {
      boxShadow: `0px ${offsetY}px ${radius}px rgba(0,0,0,${opacity})`,
    } as any,
    default: {
      shadowColor: c.shadow,
      shadowOffset: { width: 0, height: offsetY },
      shadowOpacity: opacity,
      shadowRadius: radius / 2,
      elevation: level === 1 ? 2 : 5,
    },
  }) as any;
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: c.bg,
    },
    desktopLayout: {
      flex: 1,
      flexDirection: "row",
      backgroundColor: c.bg,
    },
    desktopSidebar: {
      width: 244,
      backgroundColor: c.surface,
      borderRightWidth: 1,
      borderRightColor: c.line,
      paddingVertical: 28,
      paddingHorizontal: 16,
    },
    desktopMain: {
      flex: 1,
      minWidth: 0,
    },
    desktopContent: {
      width: "100%",
      maxWidth: 960,
      alignSelf: "center",
    },
    desktopQuickBar: {
      width: "100%",
      maxWidth: 916,
      alignSelf: "center",
    },
    desktopNavItem: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 11,
      paddingHorizontal: 14,
      borderRadius: 10,
      marginBottom: 4,
      gap: 12,
    },
    desktopNavActive: {
      backgroundColor: c.accent,
    },
    desktopNavLabel: {
      color: c.muted,
      fontSize: 13.5,
      fontWeight: "500",
      letterSpacing: 0.1,
    },
    desktopNavLabelActive: {
      color: c.primary,
      fontWeight: "700",
    },
    header: {
      paddingHorizontal: 22,
      paddingTop: 14,
      paddingBottom: 12,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    brand: {
      color: c.primary,
      fontSize: 18,
      fontWeight: "800",
      letterSpacing: 2.5,
    },
    date: {
      color: c.muted,
      marginTop: 4,
      fontSize: 12,
      letterSpacing: 0.2,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.accent,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: {
      color: c.primary,
      fontWeight: "700",
    },
    container: {
      paddingHorizontal: 22,
      paddingTop: 16,
      paddingBottom: 32,
    },
    heading: {
      color: c.text,
      fontSize: 28,
      lineHeight: 34,
      fontWeight: "700",
      letterSpacing: -0.7,
    },
    subtitle: {
      color: c.muted,
      marginTop: 8,
      marginBottom: 24,
      fontSize: 14,
      lineHeight: 21,
    },
    stats: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 28,
    },
    stat: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.line,
      padding: 14,
      minHeight: 84,
      justifyContent: "center",
      ...elevation(c, 1),
    },
    statValue: {
      color: c.primary,
      fontWeight: "700",
      fontSize: 22,
      letterSpacing: -0.4,
    },
    statLabel: {
      color: c.muted,
      fontSize: 11,
      fontWeight: "500",
      marginTop: 5,
      letterSpacing: 0.2,
    },
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
      marginTop: 4,
    },
    sectionTitle: {
      color: c.text,
      fontSize: 16,
      fontWeight: "700",
      letterSpacing: -0.2,
    },
    muted: {
      color: c.muted,
      fontSize: 12,
    },
    card: {
      backgroundColor: c.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.line,
      padding: 16,
      marginBottom: 20,
      ...elevation(c, 1),
    },
    cardTitle: {
      color: c.text,
      fontSize: 15,
      fontWeight: "700",
      letterSpacing: -0.1,
      marginBottom: 8,
    },
    input: {
      backgroundColor: c.input,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.line,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: c.text,
      fontSize: 14,
      marginBottom: 14,
    },
    fieldLabel: {
      color: c.muted,
      fontSize: 11,
      fontWeight: "600",
      letterSpacing: 0.6,
      textTransform: "uppercase",
      marginBottom: 8,
      marginTop: 2,
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 14,
    },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.input,
    },
    chipActive: {
      backgroundColor: c.accent,
      borderColor: c.primary,
    },
    chipText: {
      color: c.muted,
      fontSize: 12.5,
      fontWeight: "500",
    },
    chipTextActive: {
      color: c.primary,
      fontWeight: "700",
    },
    themeTriggerRow: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 56,
      paddingVertical: 12,
      gap: 12,
    },
    themeTriggerDot: {
      width: 24,
      height: 24,
      borderRadius: 12,
    },
    themeTriggerTextWrap: {
      flex: 1,
    },
    themeModalBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
    },
    themeModalBackdropDesktop: {
      justifyContent: "center",
      alignItems: "center",
      padding: 22,
    },
    themeModalBackdropMobile: {
      justifyContent: "flex-end",
    },
    themeModalCard: {
      width: "100%",
      backgroundColor: c.surface,
      borderColor: c.line,
      borderWidth: 1,
      paddingHorizontal: 20,
      paddingTop: 16,
    },
    themeModalCardDesktop: {
      maxWidth: 420,
      borderRadius: 20,
      paddingBottom: 20,
      ...elevation(c, 2),
    },
    themeModalCardMobile: {
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderBottomWidth: 0,
      ...elevation(c, 2),
    },
    themeModalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12,
    },
    themeModalTitle: {
      fontSize: 17,
      marginBottom: 0,
    },
    themeModalCloseBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      marginRight: -10,
    },
    themeSegmented: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 16,
    },
    themeSegment: {
      flex: 1,
      minHeight: 42,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.input,
      alignItems: "center",
      justifyContent: "center",
    },
    themeSegmentActive: {
      backgroundColor: c.accent,
      borderColor: c.primary,
    },
    themeSegmentText: {
      color: c.muted,
      fontSize: 13,
      fontWeight: "600",
    },
    themeSegmentTextActive: {
      color: c.primary,
      fontWeight: "700",
    },
    themeSwatchGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      marginBottom: 16,
    },
    themeSwatchItem: {
      minWidth: 56,
      minHeight: 44,
      alignItems: "center",
      gap: 6,
    },
    themeSwatchRing: {
      width: 50,
      height: 50,
      borderRadius: 25,
      borderWidth: 2,
      borderColor: "transparent",
      alignItems: "center",
      justifyContent: "center",
    },
    themeSwatchCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    },
    themeSwatchLabel: {
      color: c.muted,
      fontSize: 11,
      fontWeight: "600",
    },
    themeSwatchLabelActive: {
      color: c.text,
      fontWeight: "700",
    },
    themePreviewCard: {
      backgroundColor: c.bg,
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 14,
      padding: 12,
      marginBottom: 16,
      gap: 10,
    },
    themePreviewHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    themePreviewTitle: {
      color: c.text,
      fontSize: 12.5,
      fontWeight: "700",
    },
    themePreviewMeta: {
      color: c.muted,
      fontSize: 11,
    },
    themePreviewRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    themePreviewChip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
    },
    themePreviewButton: {
      backgroundColor: c.primary,
      borderRadius: 9,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    themePreviewButtonText: {
      color: themeText(c),
      fontSize: 12,
      fontWeight: "700",
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderRadius: 10,
      paddingVertical: 13,
      alignItems: "center",
      marginTop: 2,
      ...elevation(c, 1),
    },
    primaryButtonText: {
      color: themeText(c),
      fontWeight: "700",
      fontSize: 14,
      letterSpacing: 0.2,
    },
    cancelButton: {
      paddingVertical: 10,
      alignItems: "center",
    },
    cancelButtonText: {
      color: c.muted,
      fontSize: 13,
      fontWeight: "600",
    },
    rowAction: {
      paddingHorizontal: 6,
      paddingVertical: 5,
    },
    editText: {
      color: c.primary,
      fontSize: 12,
      fontWeight: "700",
    },
    overdueText: {
      color: c.danger,
      fontWeight: "700",
    },
    listRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 13,
      borderTopWidth: 1,
      borderTopColor: c.line,
      gap: 12,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: c.muted,
      alignItems: "center",
      justifyContent: "center",
    },
    checked: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    checkmark: {
      color: themeText(c),
      fontSize: 13,
      fontWeight: "800",
    },
    rowText: {
      color: c.text,
      fontSize: 14,
      fontWeight: "600",
      letterSpacing: -0.1,
    },
    rowDescription: {
      color: c.muted,
      fontSize: 11,
      marginTop: 3,
      lineHeight: 16,
    },
    strike: {
      color: c.muted,
      textDecorationLine: "line-through",
    },
    deleteText: {
      color: c.danger,
      fontSize: 22,
      paddingHorizontal: 4,
      opacity: 0.8,
    },
    empty: {
      color: c.muted,
      fontSize: 13,
      lineHeight: 20,
      paddingVertical: 12,
    },
    bigNumber: {
      color: c.primary,
      fontWeight: "700",
      fontSize: 36,
      letterSpacing: -1,
      marginTop: 8,
    },
    smallMuted: {
      color: c.muted,
      fontSize: 12,
      marginTop: 3,
      marginBottom: 10,
    },
    progressTrack: {
      height: 8,
      backgroundColor: c.surface2,
      borderRadius: 8,
      overflow: "hidden",
      marginTop: 6,
    },
    progressFill: {
      height: 8,
      backgroundColor: c.primary,
      borderRadius: 8,
    },
    note: {
      color: c.muted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 1,
    },
    countdownBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.warningSoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.line,
      padding: 14,
      marginBottom: 20,
    },
    countdownBannerIcon: {
      fontSize: 16,
    },
    countdownBannerTitle: {
      flex: 1,
      color: c.text,
      fontWeight: "600",
      fontSize: 14,
    },
    countdownBannerDays: {
      color: c.warning,
      fontWeight: "700",
      fontSize: 13,
    },
    nav: {
      flexDirection: "row",
      justifyContent: "space-around",
      paddingTop: 10,
      paddingBottom: Platform.OS === "android" ? 12 : 8,
      backgroundColor: c.surface,
      borderTopWidth: 1,
      borderTopColor: c.line,
    },
    navItem: {
      alignItems: "center",
      flex: 1,
      gap: 3,
    },
    navIcon: {
      color: c.muted,
      fontSize: 19,
    },
    navLabel: {
      color: c.muted,
      fontSize: 10,
      fontWeight: "500",
      letterSpacing: 0.2,
    },
    navActive: {
      color: c.primary,
      fontWeight: "700",
    },
  });
}

function themeText(c: Palette) {
  return c.onPrimary;
}