import type { Session } from "@supabase/supabase-js";
import AuthScreen from "../components/AuthScreen";
import { supabase } from "../utils/supabase";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Alert,
  Clipboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
  scheduleCountdownReminder,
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

type SharedTask = {
  id: string;
  title: string;
  completed: boolean;
  creator_id: string;
  member_ids: string[];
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

const TAB_ICONS = ["⌂", "☷", "◷", "▥", "⧖", "⚙"];

const today = () => {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  primary: string;
  accent: string;
  input: string;
};

const palettes: Record<ThemeMode, Palette> = {
  Light: {
    bg: "#F4F3EC",
    surface: "#FFFFFF",
    surface2: "#E9EDE5",
    text: "#26352C",
    muted: "#7E887D",
    line: "#E9ECE5",
    primary: "#405B49",
    accent: "#DCE7D9",
    input: "#F4F5F0",
  },
  Dark: {
    bg: "#17221B",
    surface: "#223128",
    surface2: "#2D4033",
    text: "#EEF2E9",
    muted: "#A8B5A8",
    line: "#35463A",
    primary: "#A9C6A8",
    accent: "#354C3A",
    input: "#2A3A30",
  },
};

export default function HomeScreen() {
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

  const [tab, setTab] = useState<Tab>("Hari Ini");
  const [theme, setTheme] = useState<ThemeMode>("Light");

  const [tasks, setTasks] = useState<Task[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [countdowns, setCountdowns] = useState<Countdown[]>([]);

  const [doneHabits, setDoneHabits] = useState<number[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);

  const [taskTitle, setTaskTitle] = useState("");
  const [habitTitle, setHabitTitle] = useState("");
   const [habitTimeOfDay, setHabitTimeOfDay] = useState<TimePeriod>("Pagi");
  const [showHabitPresets, setShowHabitPresets] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(today());
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editHabitTitle, setEditHabitTitle] = useState("");
  const [editHabitTime, setEditHabitTime] = useState<TimePeriod>("Pagi");
  const [editHabitIcon, setEditHabitIcon] = useState<string>("💧");

  const HABIT_ICON_CHOICES = ["💧", "🕌", "🏃", "📚", "🌙", "🛏️", "💻", "🎯", "🌱", "✨"];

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

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("Semua");

  const [quickInput, setQuickInput] = useState("");
  const [showCompletedHabits, setShowCompletedHabits] = useState(false);
  const [habitViewMode, setHabitViewMode] = useState<"Minggu" | "Bulan">("Minggu");

  // Daftar 7 hari dalam minggu ini (Senin - Minggu)
  const currentWeekDays = useMemo(() => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Min, 1 = Sen, ...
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

  // Daftar 28 hari terakhir untuk mode Bulan
  const currentMonthDays = useMemo(() => {
    const result = [];
    const now = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
      const iso = local.toISOString().slice(0, 10);
      result.push({
        dayNum: d.getDate(),
        iso,
        isToday: iso === today(),
      });
    }
    return result;
  }, []);

  // Centang / batal centang habit pada tanggal tertentu (termasuk susulan hari lewat)
  async function toggleHabitDate(habitId: number, dateIso: string) {
    if (dateIso > today()) {
      Alert.alert("Belum waktunya", "Kamu hanya bisa mencentang hari ini atau menyusulkan hari yang sudah lewat.");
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

  // Waktu countdown dashboard diperbarui setiap detik
  const [countdownNow, setCountdownNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownNow(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // STATE UNTUK TUGAS BARENG TEMAN (SUPABASE)
  const [sharedTasks, setSharedTasks] = useState<SharedTask[]>([]);
  const [sharedTitle, setSharedTitle] = useState("");
  const [targetFriendCode, setTargetFriendCode] = useState("");
  const [sharingLoading, setSharingLoading] = useState(false);

  const c = palettes[theme];

  // DATA AKUN & KODE TEMAN DARI SUPABASE
  const isGuestUser = session?.user?.is_anonymous ?? false;
  const userName =
    session?.user?.user_metadata?.display_name ||
    session?.user?.email?.split("@")[0] ||
    "Pengguna INGETIN";
  const friendCode = session?.user?.id
    ? session.user.id.slice(0, 6).toUpperCase()
    : "-";

  const [editingName, setEditingName] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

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

      if (session?.user?.id) {
        await supabase.from("profiles").upsert({
          id: session.user.id,
          display_name: cleanName,
          friend_code: friendCode,
        });
      }

      setEditingName(false);
      Alert.alert(
        "Profil diperbarui",
        `Nama tampilan diubah menjadi "${cleanName}".`
      );
    } catch (err: any) {
      Alert.alert(
        "Gagal memperbarui profil",
        err.message || "Terjadi kesalahan."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  const loadSharedTasks = useCallback(async () => {
    if (!session?.user?.id) return;
    const { data, error } = await supabase
      .from("shared_tasks")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setSharedTasks(data);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    loadSharedTasks();
  }, [loadSharedTasks]);

  async function handleAddSharedTask() {
    if (!sharedTitle.trim()) {
      Alert.alert("Judul kosong", "Tulis judul tugas bersama dulu.");
      return;
    }

    const cleanCode = targetFriendCode.trim().toUpperCase();
    if (cleanCode.length !== 6) {
      Alert.alert("Kode tidak valid", "Masukkan 6 karakter kode ID teman.");
      return;
    }

    if (cleanCode === friendCode) {
      Alert.alert(
        "Kode sendiri",
        "Masukkan kode ID milik temanmu, bukan kodemu sendiri."
      );
      return;
    }

    try {
      setSharingLoading(true);

      const { data: friendProfile, error: friendError } = await supabase
        .from("profiles")
        .select("id, display_name")
        .eq("friend_code", cleanCode)
        .single();

      if (friendError || !friendProfile) {
        Alert.alert(
          "Teman tidak ditemukan",
          `Kode ID "${cleanCode}" tidak terdaftar.`
        );
        return;
      }

      const { error: insertError } = await supabase
        .from("shared_tasks")
        .insert({
          title: sharedTitle.trim(),
          creator_id: session!.user.id,
          member_ids: [friendProfile.id],
        });

      if (insertError) throw insertError;

      Alert.alert(
        "Berhasil!",
        `Tugas dibagikan ke ${friendProfile.display_name}.`
      );
      setSharedTitle("");
      setTargetFriendCode("");
      await loadSharedTasks();
    } catch (err: any) {
      Alert.alert("Gagal berbagi tugas", err.message || "Terjadi kesalahan.");
    } finally {
      setSharingLoading(false);
    }
  }

  async function handleToggleSharedTask(item: SharedTask) {
    const { error } = await supabase
      .from("shared_tasks")
      .update({ completed: !item.completed })
      .eq("id", item.id);

    if (!error) {
      await loadSharedTasks();
    }
  }

  async function handleLogout() {
    Alert.alert(
      "Keluar Akun?",
      isGuestUser
        ? "Akun Guest bersifat sementara. Jika keluar, sesi akun tamu ini tidak bisa diakses lagi."
        : "Kamu harus login kembali untuk masuk ke akun ini.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Keluar",
          style: "destructive",
          onPress: async () => {
            await supabase.auth.signOut();
          },
        },
      ]
    );
  }

  // LOAD DATA DATABASE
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

    const savedTheme = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'theme'"
    );

    setTasks(taskRows);
    setHabits(habitRows);
    setCountdowns(countdownRows);
    setDoneHabits(logRows.map((row) => row.habit_id));
    setHabitLogs(allLogRows);

    if (savedTheme?.value === "Dark" || savedTheme?.value === "Light") {
      setTheme(savedTheme.value);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // DATA HARI INI
  const todayTasks = useMemo(
    () => tasks.filter((t) => !t.due_date || t.due_date === today()),
    [tasks]
  );

  const completedTasks = tasks.filter((t) => t.completed).length;
  const completedHabits = doneHabits.length;

  // SAPAAN WAKTU & HITUNG MUNDUR JAM TIDUR (23:00)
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

  // SISTEM LEVEL & XP OTOMATIS (ANTI-FARMING)
  const gamification = useMemo(() => {
    const activeHabitIds = new Set(habits.map((h) => h.id));
    const validHabitLogsCount = habitLogs.filter((log) =>
      activeHabitIds.has(log.habit_id)
    ).length;

    const totalXP = completedTasks * 35 + validHabitLogsCount * 20;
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
    return { level, currentXP, nextXP, rankTitle };
  }, [completedTasks, habits, habitLogs]);

  // FILTER TUGAS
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

  // COUNTDOWN DASHBOARD
  const nextCountdown = useMemo(() => {
    return countdowns.find((cd) => !getRemaining(cd, countdownNow).done) ?? null;
  }, [countdowns, countdownNow]);

  const nextRemaining = nextCountdown
    ? getRemaining(nextCountdown, countdownNow)
    : null;

  // QUICK ADD DARI BAR BAWAH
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

  // DATE PICKER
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

  // FORM TUGAS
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

  // TAMBAH / EDIT TUGAS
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

  // SELESAIKAN / AKTIFKAN KEMBALI TUGAS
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

  // HAPUS TUGAS
  async function deleteTask(id: number) {
    await cancelTaskReminders(id);
    await db.runAsync("DELETE FROM tasks WHERE id = ?", id);
    await load();
  }

  // TAMBAH HABIT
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
      Alert.alert("Sudah ada", `Habit "${preset.title}" sudah ada di daftarmu.`);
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

  // CHECK / UNCHECK HABIT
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

  // HAPUS HABIT
  async function deleteHabit(id: number) {
    await cancelHabitReminder(id);
    await db.runAsync("DELETE FROM habit_logs WHERE habit_id = ?", id);
    await db.runAsync("DELETE FROM habits WHERE id = ?", id);
    await load();
  }

  // GANTI TEMA
  async function changeTheme(next: ThemeMode) {
    setTheme(next);

    await db.runAsync(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('theme', ?)",
      next
    );
  }

  const styles = makeStyles(c);

  // CEK STATUS LOGIN (HARUS DI BAWAH SEMUA HOOKS)
  if (authLoading) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#F4F3EC",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text style={{ color: "#405B49" }}>Memuat INGETIN...</Text>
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
        style={styles.avatar}
      >
        <Text style={styles.avatarText}>
          {userName.charAt(0).toUpperCase()}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {tab !== "Hari Ini" && header}

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          {/* ================= HARI INI (GAYA RUTIN) ================= */}
          {tab === "Hari Ini" && (
            <>
              {/* BANNER HERO SAPAAN + LEVEL/XP */}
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
                      <Text style={{ color: c.primary, fontSize: 16 }}>⚙</Text>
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
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 6 }}>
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
                            (gamification.currentXP / gamification.nextXP) * 100
                          }%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
              

              {/* BANNER COUNTDOWN */}
              {nextCountdown && nextRemaining && (
                <Pressable
                  onPress={() => setTab("Hitung mundur")}
                  style={[styles.countdownBanner, { marginBottom: 12 }]}
                >
                  <Text style={styles.countdownBannerIcon}>⏳</Text>
                  <Text style={styles.countdownBannerTitle} numberOfLines={1}>
                    {nextCountdown.title}
                  </Text>
                  <Text style={styles.countdownBannerDays}>
                    {nextRemaining.days > 0 ? `${nextRemaining.days}h ` : ""}
                    {String(nextRemaining.hours).padStart(2, "0")}j{" "}
                    {String(nextRemaining.minutes).padStart(2, "0")}m{" "}
                    {String(nextRemaining.seconds).padStart(2, "0")}d ›
                  </Text>
                </Pressable>
              )}

              {/* BANNER MISI HARIAN */}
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
                  style={{ color: "#C68B2C", fontWeight: "900", fontSize: 12 }}
                >
                  🪙 +20 ›
                </Text>
              </Pressable>

              {/* KARTU TUGAS HARI INI */}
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
                    style={{ color: c.muted, fontWeight: "700", fontSize: 12 }}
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
                          backgroundColor: "#F9E7B2",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: "#9C6B19",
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

                <Text style={{ color: c.muted, fontSize: 11, marginTop: 8 }}>
                  3 teratas = prioritas utama hari ini.
                </Text>
              </View>

              {/* KARTU HABIT HARI INI */}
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
                    style={{ color: c.muted, fontWeight: "700", fontSize: 12 }}
                  >
                    {completedHabits}/{habits.length}
                  </Text>
                </View>

                {habits.length > 0 && (
                  <View
                    style={{ flexDirection: "row", gap: 4, marginBottom: 12 }}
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
                          <Text style={{ color: c.primary, fontWeight: "900" }}>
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
                            color: "#E26D2D",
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

              {/* KARTU TUGAS BARENG TEMAN */}
              <View style={styles.card}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <Text style={styles.cardTitle}>Tugas Bareng Teman</Text>
                  <Pressable onPress={loadSharedTasks}>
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

                <View
                  style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}
                >
                  <TextInput
                    value={targetFriendCode}
                    onChangeText={setTargetFriendCode}
                    placeholder="Kode ID Teman (6 digit)"
                    placeholderTextColor={c.muted}
                    autoCapitalize="characters"
                    maxLength={6}
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  />

                  <Pressable
                    onPress={handleAddSharedTask}
                    disabled={sharingLoading}
                    style={{
                      backgroundColor: c.primary,
                      borderRadius: 12,
                      paddingHorizontal: 16,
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

                {sharedTasks.length === 0 ? (
                  <Text style={styles.smallMuted}>
                    Belum ada tugas bersama. Minta kode ID 6 digit temanmu di
                    menu Pengaturan!
                  </Text>
                ) : (
                  sharedTasks.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => handleToggleSharedTask(item)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingVertical: 10,
                        borderTopWidth: 1,
                        borderTopColor: c.line,
                        gap: 10,
                      }}
                    >
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 6,
                          borderWidth: 2,
                          borderColor: c.primary,
                          backgroundColor: item.completed
                            ? c.primary
                            : "transparent",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {item.completed && (
                          <Text
                            style={{
                              color: c.bg,
                              fontSize: 11,
                              fontWeight: "900",
                            }}
                          >
                            ✓
                          </Text>
                        )}
                      </View>
                      <Text
                        style={{
                          flex: 1,
                          color: item.completed ? c.muted : c.text,
                          textDecorationLine: item.completed
                            ? "line-through"
                            : "none",
                          fontWeight: "600",
                        }}
                      >
                        {item.title}
                      </Text>
                    </Pressable>
                  ))
                )}
              </View>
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
                      dueDate ? new Date(`${dueDate}T12:00:00`) : new Date()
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
                        const day = String(selectedDate.getDate()).padStart(
                          2,
                          "0"
                        );
                        setDueDate(`${year}-${month}-${day}`);
                      }
                    }}
                  />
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
                    <Text style={styles.cancelButtonText}>Batal mengedit</Text>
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
            </>
          )}

          {/* ================= HABIT ================= */}
          {tab === "Habit" && (() => {
            const periodMeta: Record<
              TimePeriod,
              { icon: string; badgeBg: string; badgeText: string; range: string }
            > = {
              Pagi: { icon: "🌅", badgeBg: "#FEF3C7", badgeText: "#B45309", range: "04.00 – 11.00" },
              Siang: { icon: "☀️", badgeBg: "#E0F2FE", badgeText: "#0369A1", range: "11.00 – 15.00" },
              Sore: { icon: "🌇", badgeBg: "#FFEDD5", badgeText: "#C2410C", range: "15.00 – 19.00" },
              Malam: { icon: "🌙", badgeBg: "#EDE9FE", badgeText: "#6D28D9", range: "19.00 – 24.00" },
            };

            const habitColors = [
              { bg: "#E3EEFF", fg: "#2F6FED", icon: "💧" },
              { bg: "#E2F4EA", fg: "#1E8E5A", icon: "📖" },
              { bg: "#FCEBE1", fg: "#E06D2B", icon: "🏃" },
              { bg: "#EFE8FD", fg: "#7A49E5", icon: "📚" },
              { bg: "#FDF4D9", fg: "#C48A1D", icon: "🌙" },
            ];

            const rangeLabel =
              currentWeekDays.length === 7
                ? `${currentWeekDays[0].dayNum} ${currentWeekDays[0].monthShort} – ${currentWeekDays[6].dayNum} ${currentWeekDays[6].monthShort}`
                : "";

            // Bangun grid kalender 1 bulan penuh (bulan berjalan)
            const now = new Date();
            const year = now.getFullYear();
            const month = now.getMonth();
            const monthName = now.toLocaleDateString("id-ID", {
              month: "long",
              year: "numeric",
            });
            const firstDayIndex = (() => {
              const d = new Date(year, month, 1).getDay();
              return d === 0 ? 6 : d - 1; // Senin = 0 ... Minggu = 6
            })();
            const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

            const calendarCells: ({ dayNum: number; iso: string } | null)[] = [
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
                {/* HEADER HABIT */}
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
                    <Text style={{ color: c.primary, fontWeight: "900", fontSize: 15 }}>
                      ?
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.subtitle, { marginBottom: 14 }]}>
                  Semua habit dikelompokkan berdasarkan waktu Pagi, Siang, Sore,
                  dan Malam. Hari yang terlewat tetap bisa disusulkan.
                </Text>

                {/* TOGGLE MINGGU / BULAN */}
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
                          backgroundColor: active ? c.surface : "transparent",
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

                {/* TOMBOL BANTU BUAT HABIT */}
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
                  <Text style={{ color: c.primary, fontWeight: "800", fontSize: 13 }}>
                    ✨ Bantu buat habit (Pilih ide cepat)
                  </Text>
                  <Text style={{ color: c.primary, fontWeight: "900", fontSize: 12 }}>
                    {showHabitPresets ? "Tutup ⌃" : "Lihat ⌄"}
                  </Text>
                </Pressable>

                {showHabitPresets && (
                  <View style={[styles.card, { marginBottom: 14 }]}>
                    <Text style={[styles.smallMuted, { marginTop: 0 }]}>
                      Ketuk rekomendasi untuk menambahkan ke waktu yang sesuai:
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
                          <Text style={{ fontSize: 13 }}>{preset.icon}</Text>
                          <View>
                            <Text style={{ color: c.text, fontWeight: "700", fontSize: 12 }}>
                              + {preset.title}
                            </Text>
                            <Text style={{ color: c.muted, fontSize: 10 }}>
                              {preset.time}
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {/* ================= MODE 1: MINGGU (TERKELOMPOK PAGI/SIANG/SORE/MALAM) ================= */}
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
                      <Text style={[styles.cardTitle, { marginBottom: 0, fontSize: 16 }]}>
                        Minggu ini
                      </Text>
                      <Text style={{ color: c.muted, fontSize: 12, fontWeight: "600" }}>
                        {rangeLabel}
                      </Text>
                    </View>

                    {/* HEADER HARI SEN - MIN */}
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
                        <View key={d.iso} style={{ alignItems: "center", width: 36 }}>
                          <Text
                            style={{
                              color: d.isToday ? "#2F6FED" : c.muted,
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
                              backgroundColor: d.isToday ? "#2F6FED" : "transparent",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Text
                              style={{
                                color: d.isToday ? "#FFFFFF" : c.text,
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

                    {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map((period) => {
                      const groupHabits = habits.filter(
                        (h) => (h.time_of_day ?? "Pagi") === period
                      );
                      if (groupHabits.length === 0) return null;

                      const meta = periodMeta[period];
                      const isNow = greetingInfo.greet === period;

                      return (
                        <View key={period} style={{ marginTop: 12 }}>
                          {/* BANNER PEMBATAS WAKTU YANG JELAS */}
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
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                              <Text style={{ fontSize: 13 }}>{meta.icon}</Text>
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
                              <Text style={{ color: meta.badgeText, fontSize: 10, opacity: 0.8 }}>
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
                            const streak = getHabitStreak(h.id, habitLogs);
                            const paletteItem = getHabitVisual(h.title, h.id, h.icon);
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
                                    <Text style={{ fontSize: 15 }}>{paletteItem.icon}</Text>
                                  </Pressable>

                                  <Pressable
                                    style={{ flex: 1 }}
                                    onPress={() => openEditHabit(h)}
                                  >
                                    <Text style={{ color: c.text, fontWeight: "800", fontSize: 14 }}>
                                      {h.title}
                                    </Text>
                                    <Text style={{ color: c.muted, fontSize: 11 }}>
                                      {period} · Rekor {streak.bestStreak} hari · Ketuk untuk edit
                                    </Text>
                                  </Pressable>
                           

                                  <Text style={{ color: "#E26D2D", fontWeight: "900", fontSize: 13 }}>
                                    🔥 {streak.currentStreak}
                                  </Text>

                                  <Text
                                    style={{
                                      color: doneToday ? "#1E8E5A" : c.muted,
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
                                      (l) => l.habit_id === h.id && l.log_date === d.iso
                                    );
                                    return (
                                      <Pressable
                                        key={d.iso}
                                        onPress={() => toggleHabitDate(h.id, d.iso)}
                                        style={{
                                          width: 36,
                                          height: 36,
                                          borderRadius: 18,
                                          backgroundColor: checked
                                            ? paletteItem.fg
                                            : d.isToday
                                            ? paletteItem.bg
                                            : c.input,
                                          borderWidth: d.isToday && !checked ? 1.5 : 0,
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
                        Belum ada habit. Pilih waktu (Pagi/Siang/Sore/Malam) di bawah lalu tambah habit!
                      </Text>
                    )}
                  </View>
                )}

                {/* ================= MODE 2: BULAN (1 KALENDER GABUNGAN) ================= */}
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
                            { marginBottom: 0, fontSize: 16, textTransform: "capitalize" },
                          ]}
                        >
                          {monthName}
                        </Text>
                        <Text style={{ color: c.muted, fontSize: 11, fontWeight: "700" }}>
                          Ketuk tanggal untuk detail
                        </Text>
                      </View>

                      {/* NAMA HARI SENIN - MINGGU */}
                      <View
                        style={{
                          flexDirection: "row",
                          marginBottom: 8,
                        }}
                      >
                        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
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

                      {/* GRID 1 KALENDER BULANAN */}
                      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {calendarCells.map((cell, idx) => {
                          if (!cell) {
                            return <View key={`empty-${idx}`} style={{ width: "14.28%", height: 44 }} />;
                          }

                          const doneCount = habitLogs.filter((l) => l.log_date === cell.iso).length;
                          const totalHabits = habits.length;
                          const ratio = totalHabits > 0 ? doneCount / totalHabits : 0;
                          const isSelected = selectedCalendarDate === cell.iso;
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
                                onPress={() => setSelectedCalendarDate(cell.iso)}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  borderRadius: 11,
                                  backgroundColor: cellBg,
                                  borderWidth: isSelected ? 2 : isToday ? 1 : 0,
                                  borderColor: isSelected ? "#2F6FED" : c.primary,
                                  alignItems: "center",
                                  justifyContent: "center",
                                }}
                              >
                                <Text
                                  style={{
                                    color: cellText,
                                    fontWeight: isToday || isSelected ? "900" : "700",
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

                      {/* LEGENDA WARNA KALENDER */}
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
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.input }} />
                          <Text style={{ color: c.muted, fontSize: 10 }}>0%</Text>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.accent }} />
                          <Text style={{ color: c.muted, fontSize: 10 }}>Sebagian</Text>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.primary }} />
                          <Text style={{ color: c.muted, fontSize: 10 }}>100% Beres</Text>
                        </View>
                      </View>
                    </View>

                    {/* DETAIL HABIT PADA TANGGAL KALENDER YANG DIPILIH */}
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>
                        Habit Tanggal{" "}
                        {new Date(`${selectedCalendarDate}T12:00:00`).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                        })}
                      </Text>

                      {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map((period) => {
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
                                (l) => l.habit_id === h.id && l.log_date === selectedCalendarDate
                              );
                              return (
                                <Pressable
                                  key={h.id}
                                  onPress={() => toggleHabitDate(h.id, selectedCalendarDate)}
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
                                    {checked && <Text style={styles.checkmark}>✓</Text>}
                                  </View>
                                  <Text
                                    style={{
                                      flex: 1,
                                      color: checked ? c.muted : c.text,
                                      textDecorationLine: checked ? "line-through" : "none",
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
                        <Text style={styles.empty}>Belum ada habit yang ditambahkan.</Text>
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
                <Text
                  style={[
                    styles.cardTitle,
                    { color: theme === "Dark" ? "#F5EBDD" : undefined },
                  ]}
                >
                  Habit hari ini
                </Text>
                <Text
                  style={[
                    styles.bigNumber,
                    { color: theme === "Dark" ? "#F5EBDD" : undefined },
                  ]}
                >
                  {habits.length
                    ? Math.round((completedHabits / habits.length) * 100)
                    : 0}
                  %
                </Text>

                <Text
                  style={[
                    styles.smallMuted,
                    { color: theme === "Dark" ? "#C7BFB2" : undefined },
                  ]}
                >
                  {completedHabits} dari {habits.length} habit ditandai selesai
                  hari ini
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
                Catatan: statistik mingguan dan bulanan akan ditambahkan pada
                tahap berikutnya. Data rapor saat ini dihitung dari data tugas
                dan habit yang tersimpan.
              </Text>
            </>
          )}

          {/* ================= COUNTDOWN ================= */}
          {tab === "Hitung mundur" && (
            <CountdownTab onChanged={load} isDark={theme === "Dark"} />
          )}

          {/* ================= PENGATURAN ================= */}
          {tab === "Pengaturan" && (
            <>
              <Text style={styles.heading}>Pengaturan</Text>

              <Text style={styles.subtitle}>
                Atur tampilan dan preferensi INGETIN.
              </Text>

              {/* KARTU PROFIL & KODE TEMAN */}
              <View style={styles.card}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      backgroundColor: c.accent,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: c.primary,
                        fontSize: 22,
                        fontWeight: "900",
                      }}
                    >
                      {userName.charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { marginBottom: 2 }]}>
                      {userName}
                    </Text>
                    <Text style={[styles.smallMuted, { marginBottom: 0 }]}>
                      {isGuestUser
                        ? "Mode Tamu (Guest)"
                        : session?.user?.email}
                    </Text>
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

                {/* RINGKASAN STATISTIK AKUN */}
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
                      {sharedTasks.length}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 10 }}>
                      Tugas Bareng
                    </Text>
                  </View>
                </View>

                {/* KOTAK KODE ID TEMAN */}
                <Pressable
                  onPress={() => {
                    Clipboard.setString(friendCode);
                    Alert.alert(
                      "ID Disalin! 📋",
                      `Kode "${friendCode}" sudah disalin ke clipboard. Tinggal paste dan kirim ke temanmu!`
                    );
                  }}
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
                      KODE ID TEMAN
                    </Text>
                    <Text
                      style={{
                        color: c.primary,
                        fontWeight: "900",
                        fontSize: 16,
                        letterSpacing: 2,
                      }}
                    >
                      {friendCode}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: c.primary,
                      fontWeight: "800",
                      fontSize: 12,
                    }}
                  >
                    Salin ID 📋
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleLogout}
                  style={{
                    backgroundColor: "#FDECEC",
                    borderRadius: 12,
                    paddingVertical: 12,
                    alignItems: "center",
                    marginTop: 14,
                  }}
                >
                  <Text
                    style={{
                      color: "#C55349",
                      fontWeight: "800",
                      fontSize: 13,
                    }}
                  >
                    Keluar Akun (Logout)
                  </Text>
                </Pressable>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Tema aplikasi</Text>

                <Text style={styles.smallMuted}>
                  Pilih tampilan yang nyaman digunakan.
                </Text>

                <View style={styles.chips}>
                  <Chip
                    label="Light"
                    active={theme === "Light"}
                    onPress={() => changeTheme("Light")}
                    styles={styles}
                  />

                  <Chip
                    label="Dark"
                    active={theme === "Dark"}
                    onPress={() => changeTheme("Dark")}
                    styles={styles}
                  />
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Pengingat & Notifikasi 🔔
                </Text>

                <Text style={styles.rowDescription}>
                  Aktifkan pengingat deadline tugas, rutinitas habit, dan hari
                  penting.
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
                  Tugas: H-1 dan hari deadline pukul 09.00. Habit: setiap hari
                  pukul 20.00. Countdown: H-1 pukul 09.00.
                </Text>
              </View>
            </>
          )}
        </ScrollView>

        {/* QUICK ADD BAR (GAYA) */}
        {tab === "Hari Ini" && (
          <View
            style={{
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
            }}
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
        
        {/* QUICK ADD BAR HABIT */}
        {tab === "Habit" && (
          <View
            style={{
              backgroundColor: c.surface,
              marginHorizontal: 16,
              marginBottom: 8,
              paddingHorizontal: 14,
              paddingTop: 8,
              paddingBottom: 6,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: c.line,
            }}
          >
            {/* PILIH WAKTU PAGI / SIANG / SORE / MALAM */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
              {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map((t) => {
                const active = habitTimeOfDay === t;
                const icon =
                  t === "Pagi" ? "🌅" : t === "Siang" ? "☀️" : t === "Sore" ? "🌇" : "🌙";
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
              })}
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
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
                  backgroundColor: "#1E6B52",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: "#FFFFFF",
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
        {/* MODAL EDIT ICON, NAMA & WAKTU HABIT */}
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
              backgroundColor: "rgba(0,0,0,0.45)",
              justifyContent: "center",
              padding: 22,
            }}
          >
            <Pressable
              onPress={() => {}}
              style={{
                backgroundColor: c.surface,
                borderRadius: 22,
                padding: 18,
              }}
            >
              <Text style={[styles.cardTitle, { fontSize: 17, marginBottom: 12 }]}>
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
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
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
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
                {(["Pagi", "Siang", "Sore", "Malam"] as TimePeriod[]).map((t) => {
                  const active = editHabitTime === t;
                  const icon =
                    t === "Pagi" ? "🌅" : t === "Siang" ? "☀️" : t === "Sore" ? "🌇" : "🌙";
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
                })}
              </View>

              <Pressable onPress={saveEditHabit} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Simpan Perubahan</Text>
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
                    Alert.alert("Hapus Habit?", `Hapus "${target.title}"?`, [
                      { text: "Batal", style: "cancel" },
                      {
                        text: "Hapus",
                        style: "destructive",
                        onPress: () => deleteHabit(target.id),
                      },
                    ]);
                  }}
                >
                  <Text style={{ color: "#C55349", fontWeight: "800", fontSize: 12 }}>
                    Hapus Habit
                  </Text>
                </Pressable>

                <Pressable onPress={() => setEditingHabit(null)}>
                  <Text style={{ color: c.muted, fontWeight: "700", fontSize: 12 }}>
                    Batal
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
        {/* NAVIGASI BAWAH */}
        <View style={styles.nav}>
          {TABS.map((item, index) => (
            <Pressable
              key={item}
              style={styles.navItem}
              onPress={() => setTab(item)}
            >
              <Text
                style={[styles.navIcon, tab === item && styles.navActive]}
              >
                {TAB_ICONS[index]}
              </Text>

              <Text
                style={[styles.navLabel, tab === item && styles.navActive]}
                numberOfLines={1}
              >
                {item}
              </Text>
            </Pressable>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ================= KOMPONEN STAT =================

function Stat({ value, label, styles }: any) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ================= KOMPONEN SECTION =================

function Section({ title, right, styles }: any) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.muted}>{right}</Text>
    </View>
  );
}

// ================= KOMPONEN CHIP =================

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

// ================= KOMPONEN TASK =================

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

// ================= KOMPONEN HABIT =================

function HabitRow({
  habit,
  done,
  onToggle,
  onDelete,
  styles,
  currentStreak = 0,
  bestStreak = 0,
}: any) {
  return (
    <View style={styles.listRow}>
      <Pressable
        onPress={onToggle}
        style={[styles.checkbox, done && styles.checked]}
      >
        {done ? <Text style={styles.checkmark}>✓</Text> : null}
      </Pressable>

      <View style={{ flex: 1 }}>
        <Text style={[styles.rowText, done && styles.strike]}>
          {habit.title}
        </Text>

        <Text style={styles.rowDescription}>
          {habit.frequency} · 🔥 {currentStreak} hari · Rekor {bestStreak} hari
        </Text>
      </View>

      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={10}>
          <Text style={styles.deleteText}>×</Text>
        </Pressable>
      ) : (
        <Text style={styles.muted}>{done ? "Selesai" : "Belum"}</Text>
      )}
    </View>
  );
}

// ================= PERHITUNGAN STREAK =================

function getHabitStreak(habitId: number, logs: HabitLog[]) {
  const dates = [
    ...new Set(
      logs
        .filter((log) => log.habit_id === habitId)
        .map((log) => log.log_date)
    ),
  ].sort();

  const dayMs = 24 * 60 * 60 * 1000;

  const toDayNumber = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return Date.UTC(year, month - 1, day) / dayMs;
  };

  const dateNumbers = dates.map(toDayNumber);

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
function getHabitVisual(title: string, id: number, customIcon?: string | null) {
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
    const chosenColor = colorMap[customIcon] ?? { bg: "#E3EEFF", fg: "#2F6FED" };
    return { ...chosenColor, icon: customIcon };
  }

  const t = title.toLowerCase();

  if (t.includes("air") || t.includes("minum")) {
    return { bg: "#E3EEFF", fg: "#2F6FED", icon: "💧" };
  }
  if (t.includes("ngaji") || t.includes("quran") || t.includes("doa") || t.includes("sholat") || t.includes("ibadah")) {
    return { bg: "#E2F4EA", fg: "#1E8E5A", icon: "🕌" };
  }
  if (t.includes("olahraga") || t.includes("lari") || t.includes("jogging") || t.includes("workout") || t.includes("push up")) {
    return { bg: "#FCEBE1", fg: "#E06D2B", icon: "🏃" };
  }
  if (t.includes("baca") || t.includes("buku") || t.includes("belajar") || t.includes("kuliah")) {
    return { bg: "#EFE8FD", fg: "#7A49E5", icon: "📚" };
  }
  if (t.includes("tidur") || t.includes("istirahat") || t.includes("malam")) {
    return { bg: "#FDF4D9", fg: "#C48A1D", icon: "🌙" };
  }
  if (t.includes("kasur") || t.includes("tempat tidur") || t.includes("rapikan") || t.includes("kamar")) {
    return { bg: "#FCE7F3", fg: "#DB2777", icon: "🛏️" };
  }
  if (t.includes("mata") || t.includes("layar") || t.includes("fokus") || t.includes("kerja")) {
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

// ================= STYLING =================

function makeStyles(c: Palette) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: c.bg,
    },

    header: {
      paddingHorizontal: 22,
      paddingTop: 12,
      paddingBottom: 12,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },

    brand: {
      color: c.primary,
      fontSize: 19,
      fontWeight: "900",
      letterSpacing: 3,
    },

    date: {
      color: c.muted,
      marginTop: 4,
      fontSize: 12,
    },

    avatar: {
      width: 39,
      height: 39,
      borderRadius: 20,
      backgroundColor: c.accent,
      alignItems: "center",
      justifyContent: "center",
    },

    avatarText: {
      color: c.primary,
      fontWeight: "800",
    },

    container: {
      paddingHorizontal: 22,
      paddingTop: 15,
      paddingBottom: 28,
    },

    heading: {
      color: c.text,
      fontSize: 26,
      lineHeight: 32,
      fontWeight: "800",
      letterSpacing: -0.6,
    },

    subtitle: {
      color: c.muted,
      marginTop: 7,
      marginBottom: 22,
      fontSize: 13,
      lineHeight: 19,
    },

    stats: {
      flexDirection: "row",
      gap: 9,
      marginBottom: 26,
    },

    stat: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 12,
      minHeight: 78,
      justifyContent: "center",
    },

    statValue: {
      color: c.primary,
      fontWeight: "800",
      fontSize: 20,
    },

    statLabel: {
      color: c.muted,
      fontSize: 10,
      marginTop: 5,
    },

    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
      marginTop: 3,
    },

    sectionTitle: {
      color: c.text,
      fontSize: 16,
      fontWeight: "800",
    },

    muted: {
      color: c.muted,
      fontSize: 11,
    },

    card: {
      backgroundColor: c.surface,
      borderRadius: 18,
      padding: 15,
      marginBottom: 21,
    },

    cardTitle: {
      color: c.text,
      fontSize: 15,
      fontWeight: "800",
      marginBottom: 7,
    },

    input: {
      backgroundColor: c.input,
      borderRadius: 12,
      paddingHorizontal: 13,
      paddingVertical: 12,
      color: c.text,
      fontSize: 14,
      marginBottom: 13,
    },

    fieldLabel: {
      color: c.muted,
      fontSize: 11,
      fontWeight: "700",
      marginBottom: 8,
      marginTop: 2,
    },

    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 13,
    },

    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: c.input,
    },

    chipActive: {
      backgroundColor: c.accent,
    },

    chipText: {
      color: c.muted,
      fontSize: 12,
      fontWeight: "600",
    },

    chipTextActive: {
      color: c.primary,
    },

    primaryButton: {
      backgroundColor: c.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: "center",
      marginTop: 2,
    },

    primaryButtonText: {
      color: themeText(c),
      fontWeight: "800",
      fontSize: 13,
    },

    cancelButton: {
      paddingVertical: 10,
      alignItems: "center",
    },

    cancelButtonText: {
      color: c.muted,
      fontSize: 12,
      fontWeight: "700",
    },

    rowAction: {
      paddingHorizontal: 5,
      paddingVertical: 5,
    },

    editText: {
      color: c.primary,
      fontSize: 11,
      fontWeight: "800",
    },

    overdueText: {
      color: "#C56B5D",
      fontWeight: "800",
    },

    listRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: c.line,
      gap: 11,
    },

    checkbox: {
      width: 21,
      height: 21,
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
      color: c.bg,
      fontSize: 13,
      fontWeight: "900",
    },

    rowText: {
      color: c.text,
      fontSize: 13,
      fontWeight: "600",
    },

    rowDescription: {
      color: c.muted,
      fontSize: 10,
      marginTop: 3,
      lineHeight: 15,
    },

    strike: {
      color: c.muted,
      textDecorationLine: "line-through",
    },

    deleteText: {
      color: "#B56D65",
      fontSize: 22,
      paddingHorizontal: 4,
    },

    empty: {
      color: c.muted,
      fontSize: 12,
      lineHeight: 19,
      paddingVertical: 10,
    },

    textButton: {
      paddingTop: 11,
      alignItems: "center",
    },

    textButtonText: {
      color: c.primary,
      fontWeight: "700",
      fontSize: 12,
    },

    bigNumber: {
      color: c.primary,
      fontWeight: "900",
      fontSize: 34,
      marginTop: 8,
    },

    smallMuted: {
      color: c.muted,
      fontSize: 11,
      marginTop: 3,
      marginBottom: 10,
    },

    progressTrack: {
      height: 8,
      backgroundColor: c.input,
      borderRadius: 8,
      overflow: "hidden",
      marginTop: 5,
    },

    progressFill: {
      height: 8,
      backgroundColor: c.primary,
      borderRadius: 8,
    },

    note: {
      color: c.muted,
      fontSize: 11,
      lineHeight: 17,
      marginTop: 1,
    },

    countdownBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: "#FCF1DC",
      borderRadius: 18,
      padding: 14,
      marginBottom: 21,
    },

    countdownBannerIcon: {
      fontSize: 16,
    },

    countdownBannerTitle: {
      flex: 1,
      color: "#26261F",
      fontWeight: "700",
      fontSize: 14,
    },

    countdownBannerDays: {
      color: "#A5732A",
      fontWeight: "800",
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
      fontSize: 9,
      fontWeight: "600",
    },

    navActive: {
      color: c.primary,
      fontWeight: "900",
    },
  });
}

function themeText(c: Palette) {
  return c.bg === palettes.Light.bg ? "#FFFFFF" : "#17221B";
}