# Changelog

## 0.3.0 - Development build
- Added task editing without changing the existing SQLite database schema.
- Added optional task deadline input (`YYYY-MM-DD`).
- Added task filters: Semua, Aktif, Selesai, Terlambat.
- Added due-date-first sorting for active tasks.
- Added overdue deadline indicator.
- Removed automatic recreation of starter habits when the habit table is empty.
- Declared `react-native-safe-area-context` as a direct dependency because it is imported by the root layout.
- Kept the Sage & Cream palette and existing navigation identity.

## Compatibility
- Existing `INGETIN.db` remains the database name.
- No destructive database migration is introduced.
- Test on a copy of the project/device before replacing the V0.2 working folder.
