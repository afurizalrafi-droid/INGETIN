import * as Notifications from "expo-notifications";
import { Platform } from "react-native";


Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermission() {
  try {
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();

    if (existingStatus === "granted") return true;

    const { status } =
      await Notifications.requestPermissionsAsync();

    return status === "granted";
  } catch (error) {
    console.error("Permission notification error:", error);
    return false;
  }
}

export async function tesNotifikasi() {
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Tes INGETIN",
      body: "Notifikasi berhasil!",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
    },
  });

  console.log("Notifikasi berhasil dijadwalkan:", id);
  return id;
}

export async function scheduleTaskReminders(task: {
  id: number;
  title: string;
  due_date: string | null;
}) {
  // Batalkan dulu, supaya deadline yang dihapus tidak tetap berbunyi
  await cancelTaskReminders(task.id);

  if (!task.due_date) return;

  const granted = await requestNotificationPermission();
  if (!granted) return;

  const [year, month, day] = task.due_date.split("-").map(Number);
  const due = new Date(year, month - 1, day, 9, 0, 0);

  const dayBefore = new Date(due);
  dayBefore.setDate(dayBefore.getDate() - 1);

  const now = new Date();

  for (const [date, label] of [
    [dayBefore, "Besok"],
    [due, "Hari ini"],
  ] as const) {
    if (date.getTime() <= now.getTime()) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Pengingat tugas: ${task.title}`,
        body: `${label} adalah tenggat tugasmu.`,
        data: { taskId: task.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
  }
}

async function cancelByData(key: string, id: number) {
  const scheduled =
    await Notifications.getAllScheduledNotificationsAsync();

  for (const item of scheduled) {
    if (item.content.data?.[key] === id) {
      await Notifications.cancelScheduledNotificationAsync(
        item.identifier
      );
    }
  }
}

export const cancelTaskReminders = (id: number) => cancelByData("taskId", id);

export const cancelHabitReminder = (id: number) => cancelByData("habitId", id);
export const cancelCountdownReminder = (id: number) =>
  cancelByData("countdownId", id);

export async function scheduleHabitReminder(habit: {
  id: number;
  title: string;
}) {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await cancelHabitReminder(habit.id);

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Waktunya menjalankan kebiasaan",
      body: habit.title,
      data: { habitId: habit.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
    },
  });
}

export async function scheduleCountdownReminder(countdown: {
  id: number;
  title: string;
  target_date: string;
}) {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  // Tanpa ini, tiap sinkronisasi menambah notifikasi ganda
  await cancelByData("countdownId", countdown.id);

  const [year, month, day] = countdown.target_date
    .split("-")
    .map(Number);

  const reminder = new Date(year, month - 1, day - 1, 9, 0, 0);

  if (reminder.getTime() <= Date.now()) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Besok: ${countdown.title}`,
      body: "Hari pentingmu sudah semakin dekat!",
      data: { countdownId: countdown.id },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminder,
    },
  });
}
export async function tesDelayNotifikasi(seconds: number) {
  const scheduledAt = new Date();

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: `Tes delay ${seconds} detik`,
      body: `Dijadwalkan: ${scheduledAt.toLocaleTimeString()}`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });

  console.log("ID:", id);
  console.log("Waktu dijadwalkan:", scheduledAt.toLocaleTimeString());

  return id;
}