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

export interface ScanHistoryItem {
    id: number;
    barcode: string;
    name: string;
    brand: string | null;
    image_url: string | null;
    nutriscore: string | null;
    nova_group: number | null;
    sugars_100g: number | null;
    salt_100g: number | null;
    saturated_fat_100g: number | null;
    is_favorite: number;
    scanned_at: string;
}

export interface SaveScanInput {
    barcode: string;
    name: string;
    brand: string | null;
    image_url: string | null;
    nutriscore: string;
    nova_group: number | null;
    sugars_100g: number | null;
    salt_100g: number | null;
    saturated_fat_100g: number | null;
}

export interface UserPreferences {
    id: number;
    display_name: string;
    biometric_enabled: number;
    gluten_free: number;
    low_sugar: number;
    high_protein: number;
    high_carbs: number;
    low_fat: number;
    target_calories: number;
}

export async function saveScanToHistory(input: SaveScanInput): Promise<ScanHistoryItem | null> {
    const database = await getDatabase();

    await database.runAsync(
        `INSERT INTO scan_history (
            barcode,
            name,
            brand,
            image_url,
            nutriscore,
            nova_group,
            sugars_100g,
            salt_100g,
            saturated_fat_100g,
            scanned_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(barcode) DO UPDATE SET
            name = excluded.name,
            brand = excluded.brand,
            image_url = excluded.image_url,
            nutriscore = excluded.nutriscore,
            nova_group = excluded.nova_group,
            sugars_100g = excluded.sugars_100g,
            salt_100g = excluded.salt_100g,
            saturated_fat_100g = excluded.saturated_fat_100g,
            scanned_at = CURRENT_TIMESTAMP`,
        [
            input.barcode,
            input.name,
            input.brand,
            input.image_url,
            input.nutriscore,
            input.nova_group,
            input.sugars_100g,
            input.salt_100g,
            input.saturated_fat_100g,
        ]
    );

    return getScanByBarcode(input.barcode);
}

export async function getScanByBarcode(barcode: string): Promise<ScanHistoryItem | null> {
    const database = await getDatabase();
    return database.getFirstAsync<ScanHistoryItem>(
        'SELECT * FROM scan_history WHERE barcode = ?',
        [barcode]
    );
}

export async function toggleFavoriteByBarcode(barcode: string): Promise<boolean> {
    const database = await getDatabase();
    const existing = await getScanByBarcode(barcode);
    if (!existing) {
        return false;
    }

    const nextValue = existing.is_favorite === 1 ? 0 : 1;
    await database.runAsync(
        'UPDATE scan_history SET is_favorite = ? WHERE barcode = ?',
        [nextValue, barcode]
    );
    return nextValue === 1;
}

export async function getUserPreferences(): Promise<UserPreferences | null> {
    const database = await getDatabase();
    return database.getFirstAsync<UserPreferences>(
        'SELECT * FROM user_preferences WHERE id = 1'
    );
}
