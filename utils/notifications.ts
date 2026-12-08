import { Alert, Vibration } from "react-native";

export async function requestNotificationPermission(): Promise<boolean> {
  return true;
}

export async function tesNotifikasi(): Promise<string> {
  setTimeout(() => {
    Vibration.vibrate([0, 400, 200, 400]);
    Alert.alert("Tes INGETIN 🔔", "Notifikasi berhasil!");
  }, 5000);
  return "mock-tes-id";
}

export async function tesDelayNotifikasi(seconds: number): Promise<string> {
  const scheduledAt = new Date();
  setTimeout(() => {
    Vibration.vibrate([0, 400, 200, 400]);
    Alert.alert(
      `Tes delay ${seconds} detik 🔔`,
      `Dijadwalkan: ${scheduledAt.toLocaleTimeString()}`
    );
  }, seconds * 1000);
  return "mock-delay-id";
}

export async function scheduleTaskReminders(_task: {
  id: number;
  title: string;
  due_date: string | null;
}): Promise<void> {
  if (_task.due_date) {
    Vibration.vibrate(150);
  }
}

export async function cancelTaskReminders(_id: number): Promise<void> {}

export async function scheduleHabitReminder(_habit: {
  id: number;
  title: string;
}): Promise<void> {
  Vibration.vibrate(150);
}

export async function cancelHabitReminder(_id: number): Promise<void> {}

export async function scheduleCountdownReminder(_countdown: {
  id: number;
  title: string;
  target_date: string;
}): Promise<void> {
  Vibration.vibrate(150);
}

export async function cancelCountdownReminder(_id: number): Promise<void> {}