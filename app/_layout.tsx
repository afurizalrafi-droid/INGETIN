
import { Stack } from "expo-router";
import { SQLiteProvider, type SQLiteDatabase } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      due_date TEXT,
      completed INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'Normal',
      category TEXT NOT NULL DEFAULT 'Pribadi',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'Harian',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS habit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      habit_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      UNIQUE(habit_id, log_date),
      FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS countdowns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     target_date TEXT NOT NULL,
      target_time TEXT,
      category TEXT NOT NULL DEFAULT 'Umum',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const taskColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(tasks)"
  );

  if (!taskColumns.some((column) => column.name === "priority")) {
    await db.execAsync(
      "ALTER TABLE tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'Normal'"
    );
  }

  if (!taskColumns.some((column) => column.name === "category")) {
    await db.execAsync(
      "ALTER TABLE tasks ADD COLUMN category TEXT NOT NULL DEFAULT 'Pribadi'"
    );
  }

  // Do not recreate starter habits whenever the table is empty.
  // An empty habit list may be an intentional user choice.
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider
        databaseName="INGETIN.db"
        onInit={initializeDatabase}
      >
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }} />
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}
