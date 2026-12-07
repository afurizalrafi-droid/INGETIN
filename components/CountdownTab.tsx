import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable,
  StyleSheet, Text, TextInput, View,
} from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { scheduleCountdownReminder, cancelCountdownReminder } from "../utils/notifications";

export type Countdown = {
  id: number;
  title: string;
  target_date: string;
  target_time: string | null;
  category: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = 86400000;
const HOUR = 3600000;
const MINUTE = 60000;

export function getTarget(date: string, time: string | null) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time ?? "00:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0);
}

export function getRemaining(item: Countdown, now: Date) {
  const diff = Math.max(0, getTarget(item.target_date, item.target_time).getTime() - now.getTime());
  return {
    done: diff === 0,
    h: Math.ceil(diff / DAY),
    days: Math.floor(diff / DAY),
    totalHours: Math.floor(diff / HOUR),
    hours: Math.floor((diff % DAY) / HOUR),
    minutes: Math.floor((diff % HOUR) / MINUTE),
    seconds: Math.floor((diff % MINUTE) / 1000),
  };
}

const tone = (bg: string, border: string, tile: string, label: string, accent: string) =>
  ({ bg, border, tile, label, accent });

const tones = {
  blue: tone("#EAF0FD", "#B7CBF2", "#4A7FD9", "#3B67B8", "#2F5DB3"),
  amber: tone("#FCEFD6", "#EBCB86", "#DDA23A", "#A5732A", "#A5732A"),
  red: tone("#FBE4E0", "#EBA79D", "#D9604F", "#A8412F", "#B5402E"),
  done: tone("#ECECE8", "#D3D3CC", "#9A9A92", "#77776F", "#77776F"),
};

function getTone(r: ReturnType<typeof getRemaining>) {
  if (r.done) return tones.done;
  if (r.h <= 1) return tones.red;
  if (r.h <= 7) return tones.amber;
  return tones.blue;
}

const SUGGESTIONS = ["Liburan", "Ujian", "Ulang tahun"];

export default function CountdownTab({
  onChanged,
  isDark = false,
}: {
  onChanged?: () => void;
  isDark?: boolean;
}) {  const db = useSQLiteContext();
  const [items, setItems] = useState<Countdown[]>([]);
  const [now, setNow] = useState(new Date());
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<Date | null>(null);
  const [picker, setPicker] = useState<"date" | "time" | null>(null);

  const load = useCallback(async () => {
    setItems(await db.getAllAsync<Countdown>(
      "SELECT id, title, target_date, target_time, category FROM countdowns ORDER BY target_date ASC, target_time ASC"
    ));
  }, [db]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  function openForm(item?: Countdown) {
    setEditingId(item?.id ?? null);
    setTitle(item?.title ?? "");
    setDate(item ? getTarget(item.target_date, "12:00") : null);
    setTime(item?.target_time ? getTarget("2000-01-01", item.target_time) : null);
    setPicker(null);
    setOpen(true);
  }

  const pickerValue = (mode: "date" | "time") =>
    mode === "date" ? date ?? new Date() : time ?? new Date(2000, 0, 1, 9, 0);

  function showPicker(mode: "date" | "time") {
    if (Platform.OS !== "android") return setPicker(mode);
    DateTimePickerAndroid.open({
      value: pickerValue(mode),
      mode,
      is24Hour: true,
      onValueChange: (_event, selected) =>
        mode === "date" ? setDate(selected) : setTime(selected),
    });
  }

  async function save() {
    const cleanTitle = title.trim();
    if (!cleanTitle) return Alert.alert("Nama belum diisi", "Tulis dulu kamu mau menunggu apa.");
    if (!date) return Alert.alert("Tanggal belum dipilih", "Pilih tanggal hari-H.");

    const ds = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const ts = time ? `${pad(time.getHours())}:${pad(time.getMinutes())}` : null;

    try {
      let id = editingId;
      if (id !== null) {
        await db.runAsync(
          "UPDATE countdowns SET title = ?, target_date = ?, target_time = ? WHERE id = ?",
          cleanTitle, ds, ts, id
        );
      } else {
        const result = await db.runAsync(
          "INSERT INTO countdowns (title, target_date, target_time, category) VALUES (?, ?, ?, 'Umum')",
          cleanTitle, ds, ts
        );
        id = result.lastInsertRowId;
      }

      // Gagal menjadwalkan tidak boleh membuat data dianggap gagal disimpan
      await scheduleCountdownReminder({ id, title: cleanTitle, target_date: ds })
        .catch(console.error);

      setOpen(false);
      await load();
      setNow(new Date());
      onChanged?.();
    } catch (error) {
      console.error("Save countdown error:", error);
      Alert.alert("Gagal menyimpan", "Hitung mundur belum berhasil disimpan.");
    }
  }

  function remove(item: Countdown) {
    Alert.alert("Hapus hitung mundur?", item.title, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await cancelCountdownReminder(item.id).catch(console.error);
          await db.runAsync("DELETE FROM countdowns WHERE id = ?", item.id);
          await load();
          onChanged?.();
        },
      },
    ]);
  }

  const dateLabel = date
    ? date.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "long", year: "numeric" })
    : "Pilih tanggal";
  const timeLabel = time ? `${pad(time.getHours())}.${pad(time.getMinutes())}` : "Pilih jam";

  return (
      <View>
       <Text style={[s.heading, { color: isDark ? "#F5EBDD" : INK }]}>
        Hitung mundur
      </Text>

      <Text style={[s.subtitle, { color: isDark ? "#C7BFB2" : "#8A857B" }]}>
        Setiap detik membawamu lebih dekat ke hari-H.
      </Text>
      {items.map((item) => {
        const r = getRemaining(item, now);
        const t = getTone(r);
        const shortDate = getTarget(item.target_date, null)
          .toLocaleDateString("id-ID", { day: "numeric", month: "short" });

        return (
          <View key={item.id} style={[s.card, { backgroundColor: t.bg, borderColor: t.border }]}>
            <View style={s.row}>
              <Text style={s.cardTitle} numberOfLines={1}>{item.title}</Text>
              <Pressable onPress={() => openForm(item)} hitSlop={8}>
                <Text style={{ color: t.label, fontSize: 16 }}>✎</Text>
              </Pressable>
              <Pressable onPress={() => remove(item)} hitSlop={8}>
                <Text style={{ color: t.label, fontSize: 16 }}>🗑</Text>
              </Pressable>
            </View>

            <View style={[s.row, { marginTop: 6 }]}>
              <Text style={[s.hLabel, { color: t.accent }]}>{r.done ? "Selesai" : `H-${r.h}`}</Text>
              <Text style={{ color: t.label, fontSize: 12 }}>
                {shortDate}{item.target_time ? ` · ${item.target_time.replace(":", ".")}` : ""}
              </Text>
            </View>

            <View style={[s.row, { marginTop: 12 }]}>
              {([[r.totalHours, "JAM"], [r.minutes, "MENIT"], [r.seconds, "DETIK"]] as const).map(
                ([value, label]) => (
                  <View key={label} style={{ alignItems: "center" }}>
                    <View style={[s.tile, { backgroundColor: t.tile }]}>
                      <Text style={s.tileValue}>{pad(value)}</Text>
                    </View>
                    <Text style={[s.tileLabel, { color: t.label }]}>{label}</Text>
                  </View>
                )
              )}
              <Text style={s.hourglass}>{r.done ? "⌛" : "⏳"}</Text>
            </View>
          </View>
        );
      })}

      {items.length === 0 && (
        <Text style={s.hint}>Belum ada hitung mundur. Tambahkan hari penting pertamamu.</Text>
      )}

      <Pressable onPress={() => openForm()} style={s.addButton}>
        <Text style={s.addText}>+ Hitung mundur baru</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={s.sheet}>
            <View style={[s.row, { marginBottom: 16 }]}>
              <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                <Text style={{ fontSize: 18 }}>✕</Text>
              </Pressable>
              <Text style={s.sheetTitle}>
                {editingId !== null ? "Ubah hitung mundur" : "Hitung mundur baru"}
              </Text>
            </View>

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Mau menunggu apa?"
              placeholderTextColor="#9A948A"
              style={s.input}
              autoFocus={editingId === null}
            />

            <View style={[s.row, { marginVertical: 12 }]}>
              {SUGGESTIONS.map((sg) => (
                <Pressable key={sg} onPress={() => setTitle(sg)} style={s.chip}>
                  <Text style={s.chipText}>{sg}</Text>
                </Pressable>
              ))}
            </View>

            <View style={s.row}>
              <Pressable onPress={() => showPicker("date")} style={[s.field, { flex: 1.6 }]}>
                <Text style={s.fieldText} numberOfLines={1}>📅 {dateLabel}</Text>
              </Pressable>
              <Pressable
                onPress={() => showPicker("time")}
                onLongPress={() => setTime(null)}
                style={[s.field, { flex: 1 }]}
              >
                <Text style={s.fieldText}>🕒 {timeLabel}</Text>
              </Pressable>
            </View>

            {Platform.OS === "ios" && picker && (
              <DateTimePicker
                value={pickerValue(picker)}
                mode={picker}
                is24Hour
                display="spinner"
                onValueChange={(_event, selected) =>
                  picker === "date" ? setDate(selected) : setTime(selected)
                }
                onDismiss={() => setPicker(null)}
              />
            )}

            <Text style={s.hint}>
              Isi jam kalau ini deadline. Tahan tombol jam untuk mengosongkannya.
            </Text>

            <Pressable onPress={save} style={s.startButton}>
              <Text style={s.startText}>
                {editingId !== null ? "Simpan perubahan" : "⏳  Mulai hitung mundur"}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const INK = "#26261F";
const GOLD = "#B2762B";

const s = StyleSheet.create(
  {heading: { fontSize: 26, fontWeight: "800" },
  subtitle: { marginTop: 6, marginBottom: 20, fontSize: 13 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  card: { borderWidth: 1.5, borderRadius: 20, padding: 16, marginBottom: 14 },
  hLabel: { fontSize: 15, fontWeight: "900" },
  tile: { width: 62, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tileValue: { color: "#FFF", fontSize: 24, fontWeight: "900", fontVariant: ["tabular-nums"] },
  tileLabel: { fontSize: 9, fontWeight: "800", marginTop: 5 },
  hourglass: { flex: 1, textAlign: "right", fontSize: 48 },
  addButton: { backgroundColor: "#FFF", borderWidth: 1.5, borderColor: "#E3E0D8", borderRadius: 999, paddingVertical: 15, alignItems: "center", marginBottom: 20 },
  addText: { color: INK, fontWeight: "800", fontSize: 14 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: "#FCF6EF", borderRadius: 28, padding: 18 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: "#7A5418" },
  input: { backgroundColor: "#FFF", borderWidth: 1.5, borderColor: GOLD, borderRadius: 16, padding: 14, fontSize: 16, color: INK },
  chip: { backgroundColor: "#FBEFCF", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { color: "#7A5418", fontWeight: "700", fontSize: 12 },
  field: { backgroundColor: "#FFF", borderWidth: 1.5, borderColor: "#DAD8E0", borderRadius: 14, padding: 12 },
  fieldText: { fontSize: 13, color: INK },
  hint: { fontSize: 12, color: "#7C776D", lineHeight: 18, marginVertical: 14 },
  startButton: { backgroundColor: GOLD, borderRadius: 999, paddingVertical: 15, alignItems: "center" },
  startText: { color: "#FFF", fontSize: 15, fontWeight: "800" },
});
