import { getDb } from '../db/connection';

export class SettingsService {
  static getAllSettings(): Record<string, string> {
    const db = getDb();
    const rows: any[] = db.prepare('SELECT key, value FROM business_settings').all();
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }
    return map;
  }

  static updateSettings(settings: Record<string, string>) {
    const db = getDb();
    const updateTx = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO business_settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `);

      for (const [k, v] of Object.entries(settings)) {
        stmt.run(k, String(v));
      }

      return this.getAllSettings();
    });

    return updateTx();
  }
}
