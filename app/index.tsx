
import type { Session } from "@supabase/supabase-js";
import AuthScreen from "../components/AuthScreen";
import { supabase } from "../utils/supabase";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useSQLiteContext } from "expo-sqlite";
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

type Habit = {
  id: number;
  title: string;
  frequency: string;
};

type HabitLog = {
  habit_id: number;
  log_date: string;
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
  const db = useSQLiteContext();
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

  const [priority, setPriority] = useState("Normal");
  const [category, setCategory] = useState("Kuliah");
  const [dueDate, setDueDate] = useState("");

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("Semua");

  // Waktu countdown dashboard diperbarui setiap detik
  const [countdownNow, setCountdownNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownNow(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const c = palettes[theme];

  // LOAD DATA DATABASE
  const load = useCallback(async () => {
    const taskRows = await db.getAllAsync<Task>(
      "SELECT id, title, completed, priority, category, due_date FROM tasks ORDER BY completed ASC, id DESC"
    );

    const habitRows = await db.getAllAsync<Habit>(
      "SELECT id, title, frequency FROM habits ORDER BY id"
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
  }, [db]);

  useEffect(() => {
    load();
  }, [load]);

  // AKTIFKAN DAN SINKRONKAN SEMUA PENGINGAT
  async function enableNotifications() {
  

  try {
      const granted = await requestNotificationPermission();

      if (!granted) {
        Alert.alert(
          "Izin notifikasi ditolak",
          "Aktifkan izin notifikasi INGETIN melalui pengaturan perangkat."
        );
        return;
      }

      const savedTasks = await db.getAllAsync<Task>(
        "SELECT id, title, completed, priority, category, due_date FROM tasks"
      );

      for (const task of savedTasks) {
        await scheduleTaskReminders(task);
      }

      const savedHabits = await db.getAllAsync<Habit>(
        "SELECT id, title, frequency FROM habits"
      );

      for (const habit of savedHabits) {
        await scheduleHabitReminder(habit);
      }

      const savedCountdowns = await db.getAllAsync<Countdown>(
        "SELECT id, title, target_date, target_time, category FROM countdowns"
      );

      for (const item of savedCountdowns) {
        await scheduleCountdownReminder(item);
      }

      Alert.alert(
        "Berhasil!",
        "Pengingat INGETIN sudah diaktifkan dan disinkronkan."
      );
    } catch (error) {
      console.error("Notification error:", error);
      Alert.alert(
        "Terjadi kesalahan",
        "Pengingat belum berhasil diaktifkan. Coba lagi."
      );
    }
  }

  // DATA HARI INI
  const todayTasks = useMemo(
    () => tasks.filter((t) => !t.due_date || t.due_date === today()),
    [tasks]
  );

  const completedTasks = tasks.filter((t) => t.completed).length;
  const completedHabits = doneHabits.length;

  // FILTER TUGAS
  const visibleTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (taskFilter === "Aktif") return !task.completed;
      if (taskFilter === "Selesai") return !!task.completed;

      if (taskFilter === "Terlambat") {
        return (
          !task.completed &&
          !!task.due_date &&
          task.due_date < today()
        );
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

  // PROGRES HARIAN
  const progress =
    todayTasks.length + habits.length
      ? Math.round(
          ((todayTasks.filter((t) => t.completed).length +
            completedHabits) /
            (todayTasks.length + habits.length)) *
            100
        )
      : 0;

  // COUNTDOWN DASHBOARD
  const nextCountdown = useMemo(() => {
    return (
      countdowns.find(
        (cd) => !getRemaining(cd, countdownNow).done
      ) ?? null
    );
  }, [countdowns, countdownNow]);

  const nextRemaining = nextCountdown
    ? getRemaining(nextCountdown, countdownNow)
    : null;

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
await scheduleTaskReminders(task);  }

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
        "INSERT INTO habits (title, frequency) VALUES (?, 'Harian')",
        title
      );

      await scheduleHabitReminder({
        id: result.lastInsertRowId,
        title,
      });

      setHabitTitle("");
      await load();
    } catch (error) {
      console.error("Add habit error:", error);
      Alert.alert("Gagal", "Habit belum berhasil ditambahkan.");
    }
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
    // CEK STATUS LOGIN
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
        <Text style={{ color: "#405B49" }}>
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

      <View style={styles.avatar}>
        <Text style={styles.avatarText}>R</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {header}

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          {/* ================= HARI INI ================= */}
          {tab === "Hari Ini" && (
            <>
              <Text style={styles.heading}>
                Pelan-pelan, yang penting konsisten.
              </Text>

              <Text style={styles.subtitle}>
                Mulai dari hal kecil yang bisa kamu selesaikan hari ini.
              </Text>

              <View style={styles.stats}>
                <Stat
                  value={`${todayTasks.filter((t) => t.completed).length}/${todayTasks.length}`}
                  label="Tugas selesai"
                  styles={styles}
                />

                <Stat
                  value={`${completedHabits}/${habits.length}`}
                  label="Habit selesai"
                  styles={styles}
                />

                <Stat
                  value={`${progress}%`}
                  label="Progres hari ini"
                  styles={styles}
                />
              </View>

              <Section
                title="Prioritas hari ini"
                right={`${todayTasks.filter((t) => t.completed).length} dari ${todayTasks.length}`}
                styles={styles}
              />

              <View style={styles.card}>
                {todayTasks.slice(0, 4).map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    onToggle={() => toggleTask(task)}
                    onDelete={() => deleteTask(task.id)}
                    styles={styles}
                  />
                ))}

                {todayTasks.length === 0 && (
                  <Text style={styles.empty}>
                    Belum ada tugas. Tambahkan satu prioritas kecil.
                  </Text>
                )}

                <Pressable
                  onPress={() => setTab("Tugas")}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>
                    Lihat semua tugas →
                  </Text>
                </Pressable>
              </View>

              <Section
                title="Habit harian"
                right={`${completedHabits} dari ${habits.length}`}
                styles={styles}
              />

              <View style={styles.card}>
                {habits.slice(0, 4).map((h) => {
                  const streak = getHabitStreak(h.id, habitLogs);

                  return (
                    <HabitRow
                      key={h.id}
                      habit={h}
                      done={doneHabits.includes(h.id)}
                      onToggle={() => toggleHabit(h.id)}
                      styles={styles}
                      currentStreak={streak.currentStreak}
                      bestStreak={streak.bestStreak}
                    />
                  );
                })}

                {habits.length === 0 && (
                  <Text style={styles.empty}>
                    Belum ada habit. Tambahkan kebiasaan pertamamu.
                  </Text>
                )}

                <Pressable
                  onPress={() => setTab("Habit")}
                  style={styles.textButton}
                >
                  <Text style={styles.textButtonText}>
                    Kelola habit →
                  </Text>
                </Pressable>
              </View>

              {nextCountdown && nextRemaining && (
                <Pressable
                  onPress={() => setTab("Hitung mundur")}
                  style={styles.countdownBanner}
                >
                  <Text style={styles.countdownBannerIcon}>⏳</Text>

                  <Text
                    style={styles.countdownBannerTitle}
                    numberOfLines={1}
                  >
                    {nextCountdown.title}
                  </Text>

                  <Text style={styles.countdownBannerDays}>
                    {nextRemaining.totalHours}j{" "}
                    {String(nextRemaining.minutes).padStart(2, "0")}m{" "}
                    {String(nextRemaining.seconds).padStart(2, "0")}d
                  </Text>
                </Pressable>
              )}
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

                <Text style={styles.fieldLabel}>
                  Deadline (opsional)
                </Text>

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
    onValueChange={(_event, selectedDate) => {
  setShowDatePicker(false);
  if (selectedDate) {
    const year = selectedDate.getFullYear();
    const month = String(selectedDate.getMonth() + 1).padStart(2, "0");
    const day = String(selectedDate.getDate()).padStart(2, "0");
    setDueDate(`${year}-${month}-${day}`);
  }
}}
    onDismiss={() => setShowDatePicker(false)}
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

                <Pressable
                  onPress={addTask}
                  style={styles.primaryButton}
                >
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
            </>
          )}

          {/* ================= HABIT ================= */}
          {tab === "Habit" && (
            <>
              <Text style={styles.heading}>
                Bangun kebiasaan baik.
              </Text>

              <Text style={styles.subtitle}>
                Konsistensi dibangun dari pengulangan kecil.
              </Text>

              <View style={styles.card}>
                <TextInput
                  value={habitTitle}
                  onChangeText={setHabitTitle}
                  placeholder="Nama habit baru..."
                  placeholderTextColor={c.muted}
                  style={styles.input}
                  onSubmitEditing={addHabit}
                  returnKeyType="done"
                />

                <Pressable
                  onPress={addHabit}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>
                    + Tambah habit
                  </Text>
                </Pressable>
              </View>

              <Section
                title="Habit hari ini"
                right={`${completedHabits}/${habits.length}`}
                styles={styles}
              />

              <View style={styles.card}>
                {habits.map((h) => {
                  const streak = getHabitStreak(h.id, habitLogs);

                  return (
                    <HabitRow
                      key={h.id}
                      habit={h}
                      done={doneHabits.includes(h.id)}
                      onToggle={() => toggleHabit(h.id)}
                      onDelete={() =>
                        Alert.alert(
                          "Hapus Habit",
                          "Apakah kamu yakin ingin menghapus habit ini?",
                          [
                            { text: "Batal", style: "cancel" },
                            {
                              text: "Hapus",
                              style: "destructive",
                              onPress: () => deleteHabit(h.id),
                            },
                          ]
                        )
                      }
                      styles={styles}
                      currentStreak={streak.currentStreak}
                      bestStreak={streak.bestStreak}
                    />
                  );
                })}

                {habits.length === 0 && (
                  <Text style={styles.empty}>
                    Belum ada habit. Tambahkan kebiasaan pertama.
                  </Text>
                )}
              </View>
            </>
          )}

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
                <Text style={styles.cardTitle}>
                  Penyelesaian tugas
                </Text>

                <Text style={styles.bigNumber}>
                  {tasks.length
                    ? Math.round(
                        (completedTasks / tasks.length) * 100
                      )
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
              <Text style={[styles.cardTitle, { color: theme === "Dark" ? "#F5EBDD" : undefined }]}>
                Habit hari ini
              </Text>
                <Text style={[styles.bigNumber, { color: theme === "Dark" ? "#F5EBDD" : undefined }]}>
                  {habits.length
                    ? Math.round(
                        (completedHabits / habits.length) * 100
                      )
                    : 0}
                  %
                </Text>

                <Text style={[styles.smallMuted, { color: theme === "Dark" ? "#C7BFB2" : undefined }]}>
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
/>
          )}

          {/* ================= PENGATURAN ================= */}
          {tab === "Pengaturan" && (
            <>
              <Text style={styles.heading}>Pengaturan</Text>

              <Text style={styles.subtitle}>
                Atur tampilan dan preferensi INGETIN.
              </Text>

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
                  Aktifkan pengingat deadline tugas, rutinitas habit, dan
                  hari penting.
                </Text>

                <Pressable
  onPress={async () => {
    try {
      const granted = await requestNotificationPermission();

      if (!granted) {
        Alert.alert("Izin ditolak", "Aktifkan izin notifikasi dulu.");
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

        {/* NAVIGASI BAWAH */}
        <View style={styles.nav}>
          {TABS.map((item, index) => (
            <Pressable
              key={item}
              style={styles.navItem}
              onPress={() => setTab(item)}
            >
            
              <Text
                style={[
                  styles.navIcon,
                  tab === item && styles.navActive,
                ]}
              >
                {TAB_ICONS[index]}
              </Text>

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
    !task.completed &&
    !!task.due_date &&
    task.due_date < today();

  const dueLabel = task.due_date
    ? `Deadline ${task.due_date}`
    : "Tanpa deadline";

  return (
    <View style={styles.listRow}>
      <Pressable
        onPress={onToggle}
        style={[
          styles.checkbox,
          task.completed && styles.checked,
        ]}
      >
        {task.completed ? (
          <Text style={styles.checkmark}>✓</Text>
        ) : null}
      </Pressable>

      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.rowText,
            task.completed && styles.strike,
          ]}
        >
          {task.title}
        </Text>

        <Text style={styles.rowDescription}>
          {task.category} · Prioritas {task.priority}
        </Text>

        <Text
          style={[
            styles.rowDescription,
            overdue && styles.overdueText,
          ]}
        >
          {overdue ? "Terlambat · " : ""}
          {dueLabel}
        </Text>
      </View>

      {onEdit ? (
        <Pressable
          onPress={onEdit}
          hitSlop={10}
          style={styles.rowAction}
        >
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
        style={[
          styles.checkbox,
          done && styles.checked,
        ]}
      >
        {done ? <Text style={styles.checkmark}>✓</Text> : null}
      </Pressable>

      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.rowText,
            done && styles.strike,
          ]}
        >
          {habit.title}
        </Text>

        <Text style={styles.rowDescription}>
          {habit.frequency} · 🔥 {currentStreak} hari · Rekor{" "}
          {bestStreak} hari
        </Text>
      </View>

      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={10}>
          <Text style={styles.deleteText}>×</Text>
        </Pressable>
      ) : (
        <Text style={styles.muted}>
          {done ? "Selesai" : "Belum"}
        </Text>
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
    if (
      previousDay !== null &&
      dateNumber === previousDay + 1
    ) {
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
