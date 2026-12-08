import AsyncStorage from "@react-native-async-storage/async-storage";

type TableName = "tasks" | "habits" | "habit_logs" | "countdowns" | "settings";

async function readTable<T = any>(table: TableName): Promise<T[]> {
  const raw = await AsyncStorage.getItem(`ingetin_${table}`);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeTable<T = any>(table: TableName, rows: T[]): Promise<void> {
  await AsyncStorage.setItem(`ingetin_${table}`, JSON.stringify(rows));
}

export const localDb = {
  async getAllAsync<T = any>(sql: string, ...params: any[]): Promise<T[]> {
    const q = sql.toLowerCase();

    if (q.includes("from tasks")) {
      return readTable<T>("tasks");
    }
    if (q.includes("from habits")) {
      return readTable<T>("habits");
    }
    if (q.includes("from countdowns")) {
      return readTable<T>("countdowns");
    }
    if (q.includes("from habit_logs")) {
      const logs = await readTable<any>("habit_logs");
      if (q.includes("where log_date = ?") && params[0]) {
        return logs.filter((l) => l.log_date === params[0] && l.completed === 1);
      }
      return logs.filter((l) => l.completed === 1);
    }
    return [];
  },

  async getFirstAsync<T = any>(sql: string, ...params: any[]): Promise<T | null> {
    const q = sql.toLowerCase();

    if (q.includes("from settings")) {
      const settings = await readTable<{ key: string; value: string }>("settings");
      const found = settings.find((s) => s.key === "theme");
      return (found as unknown as T) ?? null;
    }
    if (q.includes("from tasks where id = ?")) {
      const tasks = await readTable<any>("tasks");
      return (tasks.find((t) => t.id === params[0]) as T) ?? null;
    }
    return null;
  },

  async runAsync(
    sql: string,
    ...params: any[]
  ): Promise<{ lastInsertRowId: number }> {
    const q = sql.toLowerCase().trim();

    // TASKS
    if (q.startsWith("insert into tasks")) {
      const tasks = await readTable<any>("tasks");
      const newId = Date.now();
      tasks.unshift({
        id: newId,
        title: params[0],
        due_date: params[1] ?? null,
        priority: params[2] ?? "Normal",
        category: params[3] ?? "Kuliah",
        completed: 0,
      });
      await writeTable("tasks", tasks);
      return { lastInsertRowId: newId };
    }

    if (q.startsWith("update tasks set title")) {
      const tasks = await readTable<any>("tasks");
      const updated = tasks.map((t) =>
        t.id === params[4]
          ? {
              ...t,
              title: params[0],
              due_date: params[1] ?? null,
              priority: params[2],
              category: params[3],
            }
          : t
      );
      await writeTable("tasks", updated);
      return { lastInsertRowId: params[4] };
    }

    if (q.startsWith("update tasks set completed")) {
      const tasks = await readTable<any>("tasks");
      const updated = tasks.map((t) =>
        t.id === params[1] ? { ...t, completed: params[0] } : t
      );
      await writeTable("tasks", updated);
      return { lastInsertRowId: params[1] };
    }

    if (q.startsWith("delete from tasks")) {
      const tasks = await readTable<any>("tasks");
      await writeTable(
        "tasks",
        tasks.filter((t) => t.id !== params[0])
      );
      return { lastInsertRowId: 0 };
    }

    // HABITS
    if (q.startsWith("update habits")) {
      const habits = await readTable<any>("habits");
      const updated = habits.map((h) =>
        h.id === params[3]
          ? {
              ...h,
              title: params[0],
              time_of_day: params[1],
              icon: params[2] ?? null,
            }
          : h
      );
      await writeTable("habits", updated);
      return { lastInsertRowId: params[3] };
    }
    if (q.startsWith("insert into habits")) {
      const habits = await readTable<any>("habits");
      const newId = Date.now();
      habits.push({
        id: newId,
        title: params[0],
        frequency: params[1] ?? "Harian",
        time_of_day: params[2] ?? "Pagi",
      });
      await writeTable("habits", habits);
      return { lastInsertRowId: newId };
    }

    if (q.startsWith("delete from habits")) {
      const habits = await readTable<any>("habits");
      await writeTable(
        "habits",
        habits.filter((h) => h.id !== params[0])
      );

      // Hapus juga semua log milik habit ini agar XP tidak bisa di-farming
      const logs = await readTable<any>("habit_logs");
      await writeTable(
        "habit_logs",
        logs.filter((l) => l.habit_id !== params[0])
      );

      return { lastInsertRowId: 0 };
    }
    

    // HABIT LOGS
    if (q.includes("into habit_logs")) {
      const logs = await readTable<any>("habit_logs");
      const filtered = logs.filter(
        (l) => !(l.habit_id === params[0] && l.log_date === params[1])
      );
      filtered.push({
        habit_id: params[0],
        log_date: params[1],
        completed: 1,
      });
      await writeTable("habit_logs", filtered);
      return { lastInsertRowId: 0 };
    }

    if (q.startsWith("delete from habit_logs")) {
      const logs = await readTable<any>("habit_logs");
      await writeTable(
        "habit_logs",
        logs.filter(
          (l) => !(l.habit_id === params[0] && l.log_date === params[1])
        )
      );
      return { lastInsertRowId: 0 };
    }

    // COUNTDOWNS
    if (q.startsWith("insert into countdowns")) {
      const countdowns = await readTable<any>("countdowns");
      const newId = Date.now();
      countdowns.push({
        id: newId,
        title: params[0],
        target_date: params[1],
        target_time: params[2] ?? "09:00",
        category: params[3] ?? "Acara",
      });
      await writeTable("countdowns", countdowns);
      return { lastInsertRowId: newId };
    }

    if (q.startsWith("update countdowns")) {
      const countdowns = await readTable<any>("countdowns");
      const id = params[params.length - 1];
      const updated = countdowns.map((c) =>
        c.id === id
          ? {
              ...c,
              title: params[0],
              target_date: params[1],
              target_time: params[2] ?? c.target_time,
              category: params[3] ?? c.category,
            }
          : c
      );
      await writeTable("countdowns", updated);
      return { lastInsertRowId: id };
    }

    if (q.startsWith("delete from countdowns")) {
      const countdowns = await readTable<any>("countdowns");
      await writeTable(
        "countdowns",
        countdowns.filter((c) => c.id !== params[0])
      );
      return { lastInsertRowId: 0 };
    }

    // SETTINGS
    if (q.includes("into settings")) {
      const settings = await readTable<any>("settings");
      const filtered = settings.filter((s) => s.key !== "theme");
      filtered.push({ key: "theme", value: params[0] });
      await writeTable("settings", filtered);
      return { lastInsertRowId: 0 };
    }

    return { lastInsertRowId: 0 };
  },
};