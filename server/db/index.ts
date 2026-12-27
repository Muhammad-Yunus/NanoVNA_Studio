import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import path from 'path';
import { eq } from 'drizzle-orm';
import * as schema from './schema.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.resolve(dataDir, 'nanovna.sqlite');
export const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

export const db = drizzle(sqlite, { schema });

export function initDatabase() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS sweeps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_freq REAL NOT NULL,
      stop_freq REAL NOT NULL,
      points INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sweep_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sweep_id INTEGER NOT NULL,
      idx INTEGER NOT NULL,
      freq REAL NOT NULL,
      s11_re REAL NOT NULL,
      s11_im REAL NOT NULL,
      s21_re REAL NOT NULL,
      s21_im REAL NOT NULL,
      FOREIGN KEY (sweep_id) REFERENCES sweeps(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS sweep_points_sweep_id_idx ON sweep_points(sweep_id);

    CREATE TABLE IF NOT EXISTS calibrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot INTEGER NOT NULL UNIQUE,
      name TEXT NOT NULL,
      z0 REAL NOT NULL DEFAULT 50,
      delay_ps REAL NOT NULL DEFAULT 0,
      standard TEXT NOT NULL DEFAULT 'SMA Female',
      open_data TEXT,
      short_data TEXT,
      load_data TEXT,
      thru_data TEXT,
      isolation_data TEXT,
      is_active INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      short_label TEXT NOT NULL,
      start_freq REAL NOT NULL,
      stop_freq REAL NOT NULL,
      points INTEGER NOT NULL DEFAULT 101,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS device_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      direction TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY,
      z0 REAL NOT NULL DEFAULT 50,
      sweep_interval_ms INTEGER NOT NULL DEFAULT 1000,
      show_group_delay INTEGER NOT NULL DEFAULT 1,
      solt_enabled INTEGER NOT NULL DEFAULT 0,
      start_freq REAL NOT NULL DEFAULT 50000,
      stop_freq REAL NOT NULL DEFAULT 900000000,
      num_points INTEGER NOT NULL DEFAULT 101,
      avg_count INTEGER NOT NULL DEFAULT 1,
      trace_smith INTEGER NOT NULL DEFAULT 1,
      trace_log_mag INTEGER NOT NULL DEFAULT 1,
      trace_vswr INTEGER NOT NULL DEFAULT 1,
      trace_s21 INTEGER NOT NULL DEFAULT 0,
      trace_s21_phase INTEGER NOT NULL DEFAULT 0,
      analysis_mode TEXT NOT NULL DEFAULT 's11',
      enabled_markers TEXT NOT NULL DEFAULT '["M1","M2","M3"]',
      db_min REAL NOT NULL DEFAULT -40,
      db_max REAL NOT NULL DEFAULT 5,
      db_auto_scale INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  ensureAppSettingsColumns();

  // One-time cleanup of any legacy synthetic demo rows created in earlier runs
  purgeLegacySeedData();

  seedPresets();
  ensureCalibrationSlots();
  ensureAppSettings();
}

function ensureAppSettingsColumns() {
  const cols = sqlite.prepare('PRAGMA table_info(app_settings)').all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  if (!existing.has('trace_s21_phase')) {
    sqlite.exec('ALTER TABLE app_settings ADD COLUMN trace_s21_phase INTEGER NOT NULL DEFAULT 0');
  }
  if (!existing.has('analysis_mode')) {
    sqlite.exec("ALTER TABLE app_settings ADD COLUMN analysis_mode TEXT NOT NULL DEFAULT 's11'");
  }
  if (!existing.has('enabled_markers')) {
    sqlite.exec("ALTER TABLE app_settings ADD COLUMN enabled_markers TEXT NOT NULL DEFAULT '[\"M1\",\"M2\",\"M3\"]'");
  }
  if (!existing.has('db_min')) {
    sqlite.exec('ALTER TABLE app_settings ADD COLUMN db_min REAL NOT NULL DEFAULT -40');
  }
  if (!existing.has('db_max')) {
    sqlite.exec('ALTER TABLE app_settings ADD COLUMN db_max REAL NOT NULL DEFAULT 5');
  }
  if (!existing.has('db_auto_scale')) {
    sqlite.exec('ALTER TABLE app_settings ADD COLUMN db_auto_scale INTEGER NOT NULL DEFAULT 0');
  }
}

function purgeLegacySeedData() {
  // Remove the synthetic factory demo sweep if it exists
  db.delete(schema.sweeps)
    .where(eq(schema.sweeps.name, 'Dual-Band 144/433 MHz Baseline (MEM_0)'))
    .run();

  // Remove legacy simulated log lines
  const legacyLogs = [
    'Simulation RF engine active (plug USB NanoVNA-H to switch)',
    'NanoVNA-H v1.1.0 (2.8" TFT) detected',
    'SOLT calibration SLOT 0 active · Z0=50.00 Ohm',
    'battery: 3850 mV (84%) · sync status: OK (140 ms sweep)',
  ];
  for (const msg of legacyLogs) {
    db.delete(schema.deviceLogs).where(eq(schema.deviceLogs.message, msg)).run();
  }
}

function seedPresets() {
  const existing = db.select().from(schema.presets).all();
  if (existing.length > 0) return;

  const defaults = [
    { label: 'HF (3-30 MHz)', shortLabel: 'HF: 3-30M', startFreq: 3_000_000, stopFreq: 30_000_000, points: 101, isDefault: 1 },
    { label: 'VHF (144-148 MHz)', shortLabel: 'VHF: 144M', startFreq: 136_000_000, stopFreq: 156_000_000, points: 101, isDefault: 1 },
    { label: 'UHF (430-450 MHz)', shortLabel: 'UHF: 430M', startFreq: 400_000_000, stopFreq: 470_000_000, points: 101, isDefault: 1 },
    { label: 'ISM (433 MHz)', shortLabel: 'ISM: 433M', startFreq: 410_000_000, stopFreq: 455_000_000, points: 101, isDefault: 1 },
    { label: '2.4 GHz (Harmonic)', shortLabel: '2.4G', startFreq: 2_300_000_000, stopFreq: 2_550_000_000, points: 101, isDefault: 1 },
    { label: 'Wideband (50k-900M)', shortLabel: '50k-900M', startFreq: 50_000, stopFreq: 900_000_000, points: 101, isDefault: 1 },
  ];

  db.insert(schema.presets).values(defaults).run();
}

function ensureCalibrationSlots() {
  const existing = db.select().from(schema.calibrations).all();
  if (existing.length > 0) return;
  const now = new Date().toISOString();

  // Initialize empty slots (no fake calibration measurements)
  const slots = [
    { slot: 0, name: 'SLOT 0', z0: 50.0, delayPs: 0.0, standard: 'SMA Female', openData: null, shortData: null, loadData: null, thruData: null, isolationData: null, isActive: 1, updatedAt: now },
    { slot: 1, name: 'SLOT 1', z0: 50.0, delayPs: 0.0, standard: 'SMA Female', openData: null, shortData: null, loadData: null, thruData: null, isolationData: null, isActive: 0, updatedAt: now },
    { slot: 2, name: 'SLOT 2', z0: 50.0, delayPs: 0.0, standard: 'SMA Female', openData: null, shortData: null, loadData: null, thruData: null, isolationData: null, isActive: 0, updatedAt: now },
    { slot: 3, name: 'SLOT 3', z0: 50.0, delayPs: 0.0, standard: 'SMA Female', openData: null, shortData: null, loadData: null, thruData: null, isolationData: null, isActive: 0, updatedAt: now },
    { slot: 4, name: 'SLOT 4', z0: 50.0, delayPs: 0.0, standard: 'SMA Female', openData: null, shortData: null, loadData: null, thruData: null, isolationData: null, isActive: 0, updatedAt: now },
  ];

  db.insert(schema.calibrations).values(slots).run();
}

export function ensureAppSettings() {
  const existing = db.select().from(schema.appSettings).where(eq(schema.appSettings.id, 1)).get();
  if (existing) return;
  db.insert(schema.appSettings)
    .values({
      id: 1,
      z0: 50,
      sweepIntervalMs: 1000,
      showGroupDelay: 1,
      soltEnabled: 0,
      startFreq: 50_000,
      stopFreq: 900_000_000,
      numPoints: 101,
      avgCount: 1,
      traceSmith: 1,
      traceLogMag: 1,
      traceVswr: 1,
      traceS21: 0,
      traceS21Phase: 0,
      analysisMode: 's11',
      enabledMarkers: '["M1","M2","M3"]',
      dbMin: -40,
      dbMax: 5,
      dbAutoScale: 0,
      updatedAt: new Date().toISOString(),
    })
    .run();
}

export function getActiveCalibration() {
  return db.select().from(schema.calibrations).where(eq(schema.calibrations.isActive, 1)).get() ?? null;
}
