import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
    if (!db) {
        db = await SQLite.openDatabaseAsync('nutriplate.db');
    }
    return db;
}

export async function initDatabase(): Promise<void> {
    const database = await getDatabase();

    await database.execAsync(`
    CREATE TABLE IF NOT EXISTS scan_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barcode TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      brand TEXT,
      image_url TEXT,
      nutriscore TEXT,
      nova_group INTEGER,
      sugars_100g REAL,
      salt_100g REAL,
      saturated_fat_100g REAL,
      is_favorite INTEGER DEFAULT 0,
      scanned_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    display_name TEXT DEFAULT 'Utilisateur',
    biometric_enabled INTEGER DEFAULT 0,
    gluten_free INTEGER DEFAULT 0,
    low_sugar INTEGER DEFAULT 0,
    high_protein INTEGER DEFAULT 0,
    high_carbs INTEGER DEFAULT 0,
    low_fat INTEGER DEFAULT 0,
    target_calories INTEGER DEFAULT 2000
    );

    CREATE TABLE IF NOT EXISTS meal_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meal_type TEXT NOT NULL,
      recipe_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      image_url TEXT,
      ready_in_minutes INTEGER,
      calories REAL,
      saved_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    INSERT OR IGNORE INTO user_preferences (id) VALUES (1);
  `);
}