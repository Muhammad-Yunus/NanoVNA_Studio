import type { CalibrationProfile, ComputedRfPoint } from '../../shared/types.ts';

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportTouchstoneS1P(points: ComputedRfPoint[], name = 'nanovna-sweep', z0 = 50) {
  const lines = [
    `! NanoVNA Studio Touchstone S1P export`,
    `! Capture: ${name}`,
    `! Date: ${new Date().toISOString()}`,
    `# HZ S RI R ${z0.toFixed(1)}`,
    ...points.map((p) => `${p.freq.toFixed(0)} ${p.s11Re.toFixed(6)} ${p.s11Im.toFixed(6)}`),
  ];
  const safeName = name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 40) || 'sweep';
  downloadTextFile(`${safeName}.s1p`, lines.join('\n'));
}

export function exportTouchstoneS2P(points: ComputedRfPoint[], name = 'nanovna-sweep', z0 = 50) {
  const lines = [
    `! NanoVNA Studio Touchstone S2P export`,
    `! Capture: ${name}`,
    `! Date: ${new Date().toISOString()}`,
    `# HZ S RI R ${z0.toFixed(1)}`,
    ...points.map(
      (p) =>
        `${p.freq.toFixed(0)} ${p.s11Re.toFixed(6)} ${p.s11Im.toFixed(6)} ${p.s21Re.toFixed(6)} ${p.s21Im.toFixed(6)} 0 0 0 0`,
    ),
  ];
  const safeName = name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 40) || 'sweep';
  downloadTextFile(`${safeName}.s2p`, lines.join('\n'));
}

export function exportSweepCsv(points: ComputedRfPoint[], name = 'nanovna-sweep') {
  const header = 'freq_hz,s11_re,s11_im,s11_logmag_db,vswr,phase_deg,group_delay_ns,z_re_ohm,z_im_ohm,s21_re,s21_im,s21_logmag_db';
  const rows = points.map((p) =>
    [
      p.freq.toFixed(0),
      p.s11Re.toFixed(6),
      p.s11Im.toFixed(6),
      p.logMagDb.toFixed(3),
      p.vswr.toFixed(3),
      p.phaseDeg.toFixed(2),
      p.groupDelayNs.toFixed(3),
      p.zInfinite ? 'inf' : p.zRe.toFixed(2),
      p.zInfinite ? 'inf' : p.zIm.toFixed(2),
      p.s21Re.toFixed(6),
      p.s21Im.toFixed(6),
      p.s21LogMagDb.toFixed(3),
    ].join(','),
  );
  const safeName = name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 40) || 'sweep';
  downloadTextFile(`${safeName}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
}

export function exportCalKitFile(profile: CalibrationProfile) {
  const payload = JSON.stringify(
    {
      format: 'nanovna-studio-cal-v1',
      slot: profile.slot,
      name: profile.name,
      z0: profile.z0,
      delayPs: profile.delayPs,
      standard: profile.standard,
      openData: profile.openData,
      shortData: profile.shortData,
      loadData: profile.loadData,
      thruData: profile.thruData,
      isolationData: profile.isolationData,
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );
  downloadTextFile(`nanovna-slot-${profile.slot}.cal`, payload, 'application/json;charset=utf-8');
}

export function exportChartsScreenshot(canvases: Array<{ title: string; canvas: HTMLCanvasElement | null }>, filename = 'nanovna-charts.png') {
  const valid = canvases.filter((c): c is { title: string; canvas: HTMLCanvasElement } => c.canvas !== null);
  if (valid.length === 0) return;

  const cols = valid.length >= 2 ? 2 : 1;
  const rows = Math.ceil(valid.length / cols);
  const tileW = 720;
  const tileH = 440;
  const pad = 24;
  const headerH = 40;
  const out = document.createElement('canvas');
  out.width = cols * tileW + (cols + 1) * pad;
  out.height = rows * (tileH + headerH) + (rows + 1) * pad + 48;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#F7FAFC';
  ctx.fillRect(0, 0, out.width, out.height);

  // Header
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 20px "Space Grotesk", sans-serif';
  ctx.fillText(`NanoVNA Studio — RF Measurement Snapshot (${new Date().toLocaleString()})`, pad, 34);

  valid.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + pad);
    const y = 52 + pad + row * (tileH + headerH + pad);

    // Neo shadow
    ctx.fillStyle = '#000000';
    ctx.fillRect(x + 4, y + 4, tileW, tileH + headerH);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, tileW, tileH + headerH);
    ctx.fillStyle = i === 0 ? '#F7CB46' : i === 1 ? '#C0F7FE' : i === 2 ? '#99E885' : '#FE90E8';
    ctx.fillRect(x, y, tileW, headerH);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, tileW, tileH + headerH);
    ctx.beginPath();
    ctx.moveTo(x, y + headerH);
    ctx.lineTo(x + tileW, y + headerH);
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = 'bold 14px "Space Grotesk", sans-serif';
    ctx.fillText(item.title, x + 14, y + 25);

    ctx.drawImage(item.canvas, x + 8, y + headerH + 8, tileW - 16, tileH - 16);
  });

  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
