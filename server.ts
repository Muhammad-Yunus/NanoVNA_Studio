import express from 'express';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { asc, desc, eq } from 'drizzle-orm';
import { db, initDatabase, sqlite } from './server/db/index.ts';
import { appSettings, calibrations, deviceLogs, presets, sweepPoints, sweeps } from './server/db/schema.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '5mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'nanovna-studio' });
});

// Validation schemas
const sweepPointSchema = z.object({
  freq: z.number().finite().positive().max(6_000_000_000),
  s11_re: z.number().finite().min(-20).max(20),
  s11_im: z.number().finite().min(-20).max(20),
  s21_re: z.number().finite().min(-20).max(20),
  s21_im: z.number().finite().min(-20).max(20),
});

const createSweepSchema = z.object({
  name: z.string().trim().min(1).max(120),
  startFreq: z.number().finite().positive().max(6_000_000_000),
  stopFreq: z.number().finite().positive().max(6_000_000_000),
  points: z.number().int().min(2).max(1001),
  notes: z.string().max(1000).optional().default(''),
  sweepPoints: z.array(sweepPointSchema).min(2).max(1001),
});

const updateSweepSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  notes: z.string().max(1000).optional(),
});

const calPointSchema = z.object({
  freq: z.number().finite().positive().max(6_000_000_000),
  re: z.number().finite().min(-20).max(20),
  im: z.number().finite().min(-20).max(20),
});

const updateCalibrationSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  z0: z.number().finite().min(1).max(1000).optional(),
  delayPs: z.number().finite().min(-10000).max(10000).optional(),
  standard: z.string().trim().min(1).max(60).optional(),
  openData: z.array(calPointSchema).max(1001).nullable().optional(),
  shortData: z.array(calPointSchema).max(1001).nullable().optional(),
  loadData: z.array(calPointSchema).max(1001).nullable().optional(),
  thruData: z.array(calPointSchema).max(1001).nullable().optional(),
  isolationData: z.array(calPointSchema).max(1001).nullable().optional(),
  isActive: z.boolean().optional(),
});

const createPresetSchema = z.object({
  label: z.string().trim().min(1).max(60),
  shortLabel: z.string().trim().min(1).max(20),
  startFreq: z.number().finite().positive().max(6_000_000_000),
  stopFreq: z.number().finite().positive().max(6_000_000_000),
  points: z.number().int().min(11).max(401).optional().default(101),
});

const createLogSchema = z.object({
  direction: z.enum(['TX', 'RX', 'SYS', 'ERR']),
  message: z.string().trim().min(1).max(500),
});

const updateSettingsSchema = z.object({
  z0: z.number().finite().min(1).max(1000).optional(),
  sweepIntervalMs: z.number().int().min(200).max(10000).optional(),
  showGroupDelay: z.boolean().optional(),
  soltEnabled: z.boolean().optional(),
  startFreq: z.number().finite().positive().max(6_000_000_000).optional(),
  stopFreq: z.number().finite().positive().max(6_000_000_000).optional(),
  numPoints: z.number().int().min(11).max(1001).optional(),
  avgCount: z.number().int().min(1).max(32).optional(),
  traces: z
    .object({
      smith: z.boolean(),
      logMag: z.boolean(),
      vswr: z.boolean(),
      s21Gain: z.boolean(),
      s21Phase: z.boolean(),
    })
    .optional(),
  analysisMode: z.enum(['s11', 's21', 'both']).optional(),
  enabledMarkers: z.array(z.enum(['M1', 'M2', 'M3', 'M4'])).max(4).optional(),
  dbMin: z.number().finite().min(-120).max(40).optional(),
  dbMax: z.number().finite().min(-100).max(60).optional(),
  dbAutoScale: z.boolean().optional(),
});

function parseEnabledMarkers(raw: string | null | undefined): Array<'M1' | 'M2' | 'M3' | 'M4'> {
  if (!raw) return ['M1', 'M2', 'M3'];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ['M1', 'M2', 'M3'];
    const valid = new Set(['M1', 'M2', 'M3', 'M4']);
    return Array.from(new Set(parsed.filter((id): id is 'M1' | 'M2' | 'M3' | 'M4' => valid.has(id))));
  } catch {
    return ['M1', 'M2', 'M3'];
  }
}

function serializeSettings(row: typeof appSettings.$inferSelect) {
  const mode = row.analysisMode === 's21' || row.analysisMode === 'both' ? row.analysisMode : 's11';
  return {
    z0: row.z0,
    sweepIntervalMs: row.sweepIntervalMs,
    showGroupDelay: row.showGroupDelay === 1,
    soltEnabled: row.soltEnabled === 1,
    startFreq: row.startFreq,
    stopFreq: row.stopFreq,
    numPoints: row.numPoints,
    avgCount: row.avgCount,
    traces: {
      smith: row.traceSmith === 1,
      logMag: row.traceLogMag === 1,
      vswr: row.traceVswr === 1,
      s21Gain: row.traceS21 === 1,
      s21Phase: row.traceS21Phase === 1,
    },
    analysisMode: mode,
    enabledMarkers: parseEnabledMarkers(row.enabledMarkers),
    dbMin: row.dbMin,
    dbMax: row.dbMax,
    dbAutoScale: row.dbAutoScale === 1,
    updatedAt: row.updatedAt,
  };
}

function parseIdParam(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) return null;
  return num;
}

function safeJsonParse<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

// --- SWEEPS API ---
app.get('/api/sweeps', (_req, res) => {
  try {
    const rows = db.select().from(sweeps).orderBy(desc(sweeps.createdAt)).all();
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Failed to load sweeps' });
  }
});

app.get('/api/sweeps/:id', (req, res) => {
  const id = parseIdParam(req.params.id);
  if (id === null) {
    res.status(400).json({ error: 'Invalid sweep id' });
    return;
  }
  try {
    const sweep = db.select().from(sweeps).where(eq(sweeps.id, id)).get();
    if (!sweep) {
      res.status(404).json({ error: 'Sweep not found' });
      return;
    }
    const pts = db
      .select({
        freq: sweepPoints.freq,
        s11_re: sweepPoints.s11Re,
        s11_im: sweepPoints.s11Im,
        s21_re: sweepPoints.s21Re,
        s21_im: sweepPoints.s21Im,
      })
      .from(sweepPoints)
      .where(eq(sweepPoints.sweepId, id))
      .orderBy(asc(sweepPoints.idx))
      .all();

    res.json({ ...sweep, sweepPoints: pts });
  } catch {
    res.status(500).json({ error: 'Failed to fetch sweep details' });
  }
});

app.post('/api/sweeps', (req, res) => {
  const parsed = createSweepSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid sweep payload', details: parsed.error.flatten() });
    return;
  }
  const { name, startFreq, stopFreq, points, notes, sweepPoints: pts } = parsed.data;
  if (stopFreq <= startFreq) {
    res.status(400).json({ error: 'stopFreq must be greater than startFreq' });
    return;
  }

  try {
    const createdAt = new Date().toISOString();
    const tx = sqlite.transaction(() => {
      const created = db
        .insert(sweeps)
        .values({ name, startFreq, stopFreq, points, notes, createdAt })
        .returning()
        .get();

      const rows = pts.map((p, idx) => ({
        sweepId: created.id,
        idx,
        freq: p.freq,
        s11Re: p.s11_re,
        s11Im: p.s11_im,
        s21Re: p.s21_re,
        s21Im: p.s21_im,
      }));
      db.insert(sweepPoints).values(rows).run();
      return created;
    });

    const created = tx();
    res.status(201).json({ ...created, sweepPoints: pts });
  } catch (err) {
    console.error('[API POST /api/sweeps]', err);
    res.status(500).json({ error: 'Failed to save sweep' });
  }
});

app.patch('/api/sweeps/:id', (req, res) => {
  const id = parseIdParam(req.params.id);
  if (id === null) {
    res.status(400).json({ error: 'Invalid sweep id' });
    return;
  }
  const parsed = updateSweepSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload' });
    return;
  }
  try {
    const existing = db.select().from(sweeps).where(eq(sweeps.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Sweep not found' });
      return;
    }
    const updated = db
      .update(sweeps)
      .set({
        name: parsed.data.name ?? existing.name,
        notes: parsed.data.notes ?? existing.notes,
      })
      .where(eq(sweeps.id, id))
      .returning()
      .get();
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update sweep' });
  }
});

app.delete('/api/sweeps/:id', (req, res) => {
  const id = parseIdParam(req.params.id);
  if (id === null) {
    res.status(400).json({ error: 'Invalid sweep id' });
    return;
  }
  try {
    const existing = db.select().from(sweeps).where(eq(sweeps.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Sweep not found' });
      return;
    }
    db.delete(sweeps).where(eq(sweeps.id, id)).run();
    res.json({ deleted: true, id });
  } catch {
    res.status(500).json({ error: 'Failed to delete sweep' });
  }
});

// --- CALIBRATIONS API ---
app.get('/api/calibrations', (_req, res) => {
  try {
    const rows = db.select().from(calibrations).orderBy(asc(calibrations.slot)).all();
    res.json(
      rows.map((r) => ({
        id: r.id,
        slot: r.slot,
        name: r.name,
        z0: r.z0,
        delayPs: r.delayPs,
        standard: r.standard,
        openData: safeJsonParse(r.openData),
        shortData: safeJsonParse(r.shortData),
        loadData: safeJsonParse(r.loadData),
        thruData: safeJsonParse(r.thruData),
        isolationData: safeJsonParse(r.isolationData),
        isActive: r.isActive === 1,
        updatedAt: r.updatedAt,
      })),
    );
  } catch {
    res.status(500).json({ error: 'Failed to load calibrations' });
  }
});

app.put('/api/calibrations/:slot', (req, res) => {
  const slot = parseIdParam(req.params.slot);
  if (slot === null || slot > 4) {
    res.status(400).json({ error: 'Calibration slot must be between 0 and 4' });
    return;
  }
  const parsed = updateCalibrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calibration payload', details: parsed.error.flatten() });
    return;
  }

  try {
    const now = new Date().toISOString();
    const tx = sqlite.transaction(() => {
      if (parsed.data.isActive) {
        db.update(calibrations).set({ isActive: 0 }).run();
      }
      const existing = db.select().from(calibrations).where(eq(calibrations.slot, slot)).get();
      if (!existing) {
        return db
          .insert(calibrations)
          .values({
            slot,
            name: parsed.data.name ?? `SLOT ${slot}`,
            z0: parsed.data.z0 ?? 50,
            delayPs: parsed.data.delayPs ?? 0,
            standard: parsed.data.standard ?? 'SMA Female',
            openData: parsed.data.openData !== undefined ? (parsed.data.openData ? JSON.stringify(parsed.data.openData) : null) : null,
            shortData: parsed.data.shortData !== undefined ? (parsed.data.shortData ? JSON.stringify(parsed.data.shortData) : null) : null,
            loadData: parsed.data.loadData !== undefined ? (parsed.data.loadData ? JSON.stringify(parsed.data.loadData) : null) : null,
            thruData: parsed.data.thruData !== undefined ? (parsed.data.thruData ? JSON.stringify(parsed.data.thruData) : null) : null,
            isolationData:
              parsed.data.isolationData !== undefined ? (parsed.data.isolationData ? JSON.stringify(parsed.data.isolationData) : null) : null,
            isActive: parsed.data.isActive ? 1 : 0,
            updatedAt: now,
          })
          .returning()
          .get();
      }

      return db
        .update(calibrations)
        .set({
          name: parsed.data.name ?? existing.name,
          z0: parsed.data.z0 ?? existing.z0,
          delayPs: parsed.data.delayPs ?? existing.delayPs,
          standard: parsed.data.standard ?? existing.standard,
          openData: parsed.data.openData !== undefined ? (parsed.data.openData ? JSON.stringify(parsed.data.openData) : null) : existing.openData,
          shortData: parsed.data.shortData !== undefined ? (parsed.data.shortData ? JSON.stringify(parsed.data.shortData) : null) : existing.shortData,
          loadData: parsed.data.loadData !== undefined ? (parsed.data.loadData ? JSON.stringify(parsed.data.loadData) : null) : existing.loadData,
          thruData: parsed.data.thruData !== undefined ? (parsed.data.thruData ? JSON.stringify(parsed.data.thruData) : null) : existing.thruData,
          isolationData:
            parsed.data.isolationData !== undefined
              ? parsed.data.isolationData
                ? JSON.stringify(parsed.data.isolationData)
                : null
              : existing.isolationData,
          isActive: parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : existing.isActive,
          updatedAt: now,
        })
        .where(eq(calibrations.slot, slot))
        .returning()
        .get();
    });

    const r = tx();
    res.json({
      id: r.id,
      slot: r.slot,
      name: r.name,
      z0: r.z0,
      delayPs: r.delayPs,
      standard: r.standard,
      openData: safeJsonParse(r.openData),
      shortData: safeJsonParse(r.shortData),
      loadData: safeJsonParse(r.loadData),
      thruData: safeJsonParse(r.thruData),
      isolationData: safeJsonParse(r.isolationData),
      isActive: r.isActive === 1,
      updatedAt: r.updatedAt,
    });
  } catch {
    res.status(500).json({ error: 'Failed to save calibration slot' });
  }
});

// --- PRESETS API ---
app.get('/api/presets', (_req, res) => {
  try {
    const rows = db.select().from(presets).orderBy(asc(presets.id)).all();
    res.json(rows.map((p) => ({ ...p, isDefault: p.isDefault === 1 })));
  } catch {
    res.status(500).json({ error: 'Failed to load presets' });
  }
});

app.post('/api/presets', (req, res) => {
  const parsed = createPresetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preset payload' });
    return;
  }
  if (parsed.data.stopFreq <= parsed.data.startFreq) {
    res.status(400).json({ error: 'stopFreq must be greater than startFreq' });
    return;
  }
  try {
    const created = db
      .insert(presets)
      .values({
        label: parsed.data.label,
        shortLabel: parsed.data.shortLabel,
        startFreq: parsed.data.startFreq,
        stopFreq: parsed.data.stopFreq,
        points: parsed.data.points,
        isDefault: 0,
      })
      .returning()
      .get();
    res.status(201).json({ ...created, isDefault: false });
  } catch {
    res.status(500).json({ error: 'Failed to create preset' });
  }
});

app.delete('/api/presets/:id', (req, res) => {
  const id = parseIdParam(req.params.id);
  if (id === null) {
    res.status(400).json({ error: 'Invalid preset id' });
    return;
  }
  try {
    const existing = db.select().from(presets).where(eq(presets.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Preset not found' });
      return;
    }
    db.delete(presets).where(eq(presets.id, id)).run();
    res.json({ deleted: true, id });
  } catch {
    res.status(500).json({ error: 'Failed to delete preset' });
  }
});

// --- DEVICE LOGS API ---
app.get('/api/logs', (_req, res) => {
  try {
    const rows = db.select().from(deviceLogs).orderBy(desc(deviceLogs.id)).limit(150).all();
    res.json(rows.reverse());
  } catch {
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

app.post('/api/logs', (req, res) => {
  const parsed = createLogSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid log entry' });
    return;
  }
  try {
    const created = db
      .insert(deviceLogs)
      .values({
        direction: parsed.data.direction,
        message: parsed.data.message,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();
    res.status(201).json(created);
  } catch {
    res.status(500).json({ error: 'Failed to write log entry' });
  }
});

app.delete('/api/logs', (_req, res) => {
  try {
    db.delete(deviceLogs).run();
    res.json({ cleared: true });
  } catch {
    res.status(500).json({ error: 'Failed to clear logs' });
  }
});

// --- APP SETTINGS API ---
app.get('/api/settings', (_req, res) => {
  try {
    const row = db.select().from(appSettings).where(eq(appSettings.id, 1)).get();
    if (!row) {
      res.status(404).json({ error: 'Settings not initialized' });
      return;
    }
    res.json(serializeSettings(row));
  } catch (err) {
    console.error('[API GET /api/settings]', err);
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.put('/api/settings', (req, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload', details: parsed.error.flatten() });
    return;
  }
  try {
    const existing = db.select().from(appSettings).where(eq(appSettings.id, 1)).get();
    const now = new Date().toISOString();
    const nextStart = parsed.data.startFreq ?? existing?.startFreq ?? 50_000;
    const nextStop = parsed.data.stopFreq ?? existing?.stopFreq ?? 900_000_000;
    if (nextStop <= nextStart) {
      res.status(400).json({ error: 'stopFreq must be greater than startFreq' });
      return;
    }
    const nextDbMin = parsed.data.dbMin ?? existing?.dbMin ?? -40;
    const nextDbMax = parsed.data.dbMax ?? existing?.dbMax ?? 5;
    if (nextDbMax <= nextDbMin) {
      res.status(400).json({ error: 'dbMax must be greater than dbMin' });
      return;
    }

    const updated = db
      .insert(appSettings)
      .values({
        id: 1,
        z0: parsed.data.z0 ?? existing?.z0 ?? 50,
        sweepIntervalMs: parsed.data.sweepIntervalMs ?? existing?.sweepIntervalMs ?? 1000,
        showGroupDelay:
          parsed.data.showGroupDelay !== undefined ? (parsed.data.showGroupDelay ? 1 : 0) : (existing?.showGroupDelay ?? 1),
        soltEnabled:
          parsed.data.soltEnabled !== undefined ? (parsed.data.soltEnabled ? 1 : 0) : (existing?.soltEnabled ?? 0),
        startFreq: nextStart,
        stopFreq: nextStop,
        numPoints: parsed.data.numPoints ?? existing?.numPoints ?? 101,
        avgCount: parsed.data.avgCount ?? existing?.avgCount ?? 1,
        traceSmith: parsed.data.traces !== undefined ? (parsed.data.traces.smith ? 1 : 0) : (existing?.traceSmith ?? 1),
        traceLogMag: parsed.data.traces !== undefined ? (parsed.data.traces.logMag ? 1 : 0) : (existing?.traceLogMag ?? 1),
        traceVswr: parsed.data.traces !== undefined ? (parsed.data.traces.vswr ? 1 : 0) : (existing?.traceVswr ?? 1),
        traceS21: parsed.data.traces !== undefined ? (parsed.data.traces.s21Gain ? 1 : 0) : (existing?.traceS21 ?? 0),
        traceS21Phase: parsed.data.traces !== undefined ? (parsed.data.traces.s21Phase ? 1 : 0) : (existing?.traceS21Phase ?? 0),
        analysisMode: parsed.data.analysisMode ?? existing?.analysisMode ?? 's11',
        enabledMarkers:
          parsed.data.enabledMarkers !== undefined
            ? JSON.stringify(Array.from(new Set(parsed.data.enabledMarkers)))
            : (existing?.enabledMarkers ?? '["M1","M2","M3"]'),
        dbMin: nextDbMin,
        dbMax: nextDbMax,
        dbAutoScale:
          parsed.data.dbAutoScale !== undefined ? (parsed.data.dbAutoScale ? 1 : 0) : (existing?.dbAutoScale ?? 0),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: {
          z0: parsed.data.z0 ?? existing?.z0 ?? 50,
          sweepIntervalMs: parsed.data.sweepIntervalMs ?? existing?.sweepIntervalMs ?? 1000,
          showGroupDelay:
            parsed.data.showGroupDelay !== undefined ? (parsed.data.showGroupDelay ? 1 : 0) : (existing?.showGroupDelay ?? 1),
          soltEnabled:
            parsed.data.soltEnabled !== undefined ? (parsed.data.soltEnabled ? 1 : 0) : (existing?.soltEnabled ?? 0),
          startFreq: nextStart,
          stopFreq: nextStop,
          numPoints: parsed.data.numPoints ?? existing?.numPoints ?? 101,
          avgCount: parsed.data.avgCount ?? existing?.avgCount ?? 1,
          traceSmith: parsed.data.traces !== undefined ? (parsed.data.traces.smith ? 1 : 0) : (existing?.traceSmith ?? 1),
          traceLogMag: parsed.data.traces !== undefined ? (parsed.data.traces.logMag ? 1 : 0) : (existing?.traceLogMag ?? 1),
          traceVswr: parsed.data.traces !== undefined ? (parsed.data.traces.vswr ? 1 : 0) : (existing?.traceVswr ?? 1),
          traceS21: parsed.data.traces !== undefined ? (parsed.data.traces.s21Gain ? 1 : 0) : (existing?.traceS21 ?? 0),
          traceS21Phase: parsed.data.traces !== undefined ? (parsed.data.traces.s21Phase ? 1 : 0) : (existing?.traceS21Phase ?? 0),
          analysisMode: parsed.data.analysisMode ?? existing?.analysisMode ?? 's11',
          enabledMarkers:
            parsed.data.enabledMarkers !== undefined
              ? JSON.stringify(Array.from(new Set(parsed.data.enabledMarkers)))
              : (existing?.enabledMarkers ?? '["M1","M2","M3"]'),
          dbMin: nextDbMin,
          dbMax: nextDbMax,
          dbAutoScale:
            parsed.data.dbAutoScale !== undefined ? (parsed.data.dbAutoScale ? 1 : 0) : (existing?.dbAutoScale ?? 0),
          updatedAt: now,
        },
      })
      .returning()
      .get();

    res.json(serializeSettings(updated));
  } catch (err) {
    console.error('[API PUT /api/settings]', err);
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// Vite middleware in dev, static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NanoVNA Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NanoVNA Studio server:', err);
  process.exit(1);
});
