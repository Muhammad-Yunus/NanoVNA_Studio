import { sqliteTable, integer, text, real, index } from 'drizzle-orm/sqlite-core';

export const sweeps = sqliteTable('sweeps', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  startFreq: real('start_freq').notNull(),
  stopFreq: real('stop_freq').notNull(),
  points: integer('points').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const sweepPoints = sqliteTable(
  'sweep_points',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sweepId: integer('sweep_id')
      .notNull()
      .references(() => sweeps.id, { onDelete: 'cascade' }),
    idx: integer('idx').notNull(),
    freq: real('freq').notNull(),
    s11Re: real('s11_re').notNull(),
    s11Im: real('s11_im').notNull(),
    s21Re: real('s21_re').notNull(),
    s21Im: real('s21_im').notNull(),
  },
  (table) => [index('sweep_points_sweep_id_idx').on(table.sweepId)],
);

export const calibrations = sqliteTable('calibrations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slot: integer('slot').notNull().unique(),
  name: text('name').notNull(),
  z0: real('z0').notNull().default(50),
  delayPs: real('delay_ps').notNull().default(0),
  standard: text('standard').notNull().default('SMA Female'),
  openData: text('open_data'),
  shortData: text('short_data'),
  loadData: text('load_data'),
  thruData: text('thru_data'),
  isolationData: text('isolation_data'),
  isActive: integer('is_active').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const presets = sqliteTable('presets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  label: text('label').notNull(),
  shortLabel: text('short_label').notNull(),
  startFreq: real('start_freq').notNull(),
  stopFreq: real('stop_freq').notNull(),
  points: integer('points').notNull().default(101),
  isDefault: integer('is_default').notNull().default(0),
});

export const deviceLogs = sqliteTable('device_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  direction: text('direction').notNull(),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull(),
});

export const appSettings = sqliteTable('app_settings', {
  id: integer('id').primaryKey(),
  z0: real('z0').notNull().default(50),
  sweepIntervalMs: integer('sweep_interval_ms').notNull().default(1000),
  showGroupDelay: integer('show_group_delay').notNull().default(1),
  soltEnabled: integer('solt_enabled').notNull().default(0),
  startFreq: real('start_freq').notNull().default(50_000),
  stopFreq: real('stop_freq').notNull().default(900_000_000),
  numPoints: integer('num_points').notNull().default(101),
  avgCount: integer('avg_count').notNull().default(1),
  traceSmith: integer('trace_smith').notNull().default(1),
  traceLogMag: integer('trace_log_mag').notNull().default(1),
  traceVswr: integer('trace_vswr').notNull().default(1),
  traceS21: integer('trace_s21').notNull().default(0),
  traceS21Phase: integer('trace_s21_phase').notNull().default(0),
  analysisMode: text('analysis_mode').notNull().default('s11'),
  enabledMarkers: text('enabled_markers').notNull().default('["M1","M2","M3"]'),
  dbMin: real('db_min').notNull().default(-40),
  dbMax: real('db_max').notNull().default(5),
  dbAutoScale: integer('db_auto_scale').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});
