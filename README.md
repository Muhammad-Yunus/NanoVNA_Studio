<div align="center">

# NanoVNA Studio

**Real-time Web VNA Client, SOLT Calibration Suite & RF Analyzer for NanoVNA-H 2.8" (50 kHz – 900 MHz)**

Connect directly over USB via the browser-native Web Serial API, visualize complex S-parameters with exact RF physics, perform 1-port & 2-port SOLT calibration, and persist real sweep history in SQLite — all inside a high-contrast Neo-Brutalist engineering console.

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=000000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/SQLite-Drizzle_ORM-F7CB46?style=for-the-badge&logo=sqlite&logoColor=000000" alt="SQLite & Drizzle ORM" />
  <img src="https://img.shields.io/badge/Web_Serial_API-USB_CDC--ACM-99E885?style=for-the-badge&logo=usb&logoColor=000000" alt="Web Serial API" />
  <img src="https://img.shields.io/badge/Target-NanoVNA--H_2.8%22-FE90E8?style=for-the-badge" alt="NanoVNA-H 2.8 inch" />
</p>

</div>

---

## Screenshots

### Dashboard — Live Sweep & Active Markers
![NanoVNA Studio Dashboard](docs/dashboard.png)

### Analysis — 2×2 Multi-Chart, Markers, Search & Export Toolbar
![NanoVNA Studio Analysis](docs/analysis.png)

### Calibration — SOLT Wizard & Interactive CH0/CH1 Wiring Guide
![NanoVNA Studio Calibration](docs/calibration.png)

### Device Manager — Hardware Connection, Presets & Serial Console
![NanoVNA Studio Device Manager](docs/device-manager.png)

### Hardware Setup — Real NanoVNA-H 2.8" Measurement
![NanoVNA-H 2.8 inch Hardware Measurement](docs/nanovna-hardware.jpg)

---

## Key Features

- **Zero Fake Data — Direct Hardware USB Communication (DiSlord / NanoVNA-D)**: Connects straight to a physical **NanoVNA-H (2.8" TFT, VID `0x0483` / PID `0x5740`)** at `115200 bps, 8N1` using a single-reader Web Serial loop with strict `\r` ChibiOS framing, command mutex, timeout guards, physical disconnect recovery, atomic `scan` (`outmask 7` calibrated / `15` raw) with automatic segmented scanning (`201`/`401` pts on STM32F072), `cal isoln`, `recall`, `save`, `vbat`, `info`, `pause`/`resume`, and legacy `frequencies`/`data` fallback.
- **Mathematically Verified RF Engine**: Exact complex math from raw $(Re, Im)$ reflection data — **Return Loss (LogMag dB)**, **VSWR**, **Complex Impedance ($Z = R \pm jX\,\Omega$)** with proper infinite-impedance handling, **equivalent series L/C**, **Phase (deg)** with wrap-safe plotting, **Group Delay (ns)** via unwrapped finite differences, **3 dB Bandwidth / Q-factor**, and **1-Port + 2-Port SOLT error correction** with electrical delay compensation.
- **Interactive High-DPI Canvas Charts**: Smith Chart, dual-axis LogMag/VSWR, standalone LogMag, VSWR (with `1.5` target line), and Phase & Group Delay with mouse-following tooltips, click/drag marker snapping, and `MEM_0` overlay comparison.
- **Visual SOLT Calibration Wizard**: Neo-Brutalist circuit symbol icons and an interactive `CH0`/`CH1` physical wiring diagram for `OPEN`, `SHORT`, `LOAD`, `THRU`, and `ISOLATION`, plus 5 persistent calibration slots (`SLOT 0` – `SLOT 4`) and `.cal` import/export.
- **SQLite Persistence & Exports**: All sweeps, calibration profiles, custom presets, and timestamped serial logs (`TX` / `RX` / `SYS` / `ERR`) persist in SQLite via Drizzle ORM (no `localStorage` or `IndexedDB`). Export captures as **Touchstone `.s1p` / `.s2p`**, **`.csv`**, and composite **PNG screenshots**.
- **Desktop Fit-to-Viewport Layout**: Every view fits cleanly inside desktop screens without page scrolling, with independent scrolling reserved strictly for the serial console and history modal.

---

## Project Structure

```text
nanovna-studio/
├── docs/                                # README screenshots and documentation assets
│   ├── dashboard.png
│   ├── analysis.png
│   ├── calibration.png
│   ├── device-manager.png
│   └── nanovna-hardware.jpg
├── public/                              # Public static assets committed to Git
│   ├── favicon.svg                      # Neo-Brutalist app favicon
│   └── images/
│       ├── nanovna_cal_transparent.png  # Calibration CH0/CH1 wiring diagram base asset
│       └── nanovna_usb_transparent.png  # Device Manager USB connection illustration
├── server/
│   └── db/
│       ├── index.ts                     # SQLite WAL setup, migrations, presets & empty cal slots
│       └── schema.ts                    # Drizzle ORM tables (sweeps, sweep_points, calibrations, presets, device_logs)
├── shared/
│   └── types.ts                         # Shared TypeScript domain interfaces (sweep, RF, calibration, device, logs)
├── src/
│   ├── components/
│   │   ├── charts/
│   │   │   ├── SmithChartCanvas.tsx     # Interactive unit-circle Smith chart with pointer-following tooltip
│   │   │   ├── DualAxisLogMagSwrCanvas.tsx
│   │   │   └── SingleSeriesCanvas.tsx   # LogMag, VSWR, and wrap-safe Phase / Group Delay plots
│   │   ├── HistoryModal.tsx             # Saved SQLite sweep history manager (load, MEM_0, rename, delete)
│   │   ├── NanoVnaSchematic.tsx         # Hardware & USB connection visual component
│   │   ├── SaveSnapshotModal.tsx        # Persist current sweep & notes to SQLite
│   │   ├── SettingsModal.tsx            # Z0, poll interval, SOLT toggle, and Group Delay overlay
│   │   ├── SoltVisualGuide.tsx          # SOLT mini symbols & interactive CH0/CH1 wiring diagrams
│   │   └── TopNav.tsx                   # Navigation bar, USB connect trigger, and live battery telemetry
│   ├── lib/
│   │   ├── api.ts                       # Typed REST client for /api/*
│   │   ├── exporters.ts                 # Touchstone .s1p/.s2p, CSV, .cal kit, and PNG screenshot exporters
│   │   ├── nanoVnaSerial.ts             # Production-grade Web Serial API driver with mutex & disconnect recovery
│   │   └── rfMath.ts                    # RF physics, group delay, 3dB BW/Q, and SOLT 3-term/2-port math
│   ├── pages/
│   │   ├── DashboardView.tsx
│   │   ├── AnalysisView.tsx
│   │   ├── CalibrationView.tsx
│   │   └── DeviceManagerView.tsx
│   ├── App.tsx                          # Root state orchestration, polling loop, and hardware listeners
│   ├── index.css                        # Tailwind CSS v4 theme & Neo-Brutalism design tokens
│   └── main.tsx                         # React entry point
├── server.ts                            # Express REST API server + Vite dev middleware / static prod server
├── index.html                           # HTML entry point & Google Fonts (Space Grotesk + JetBrains Mono)
├── package.json
├── tsconfig.json
└── vite.config.ts
```

> **Note:** `public/assets/aistudio/` is intentionally excluded via `.gitignore` so local reference/uploaded assets are not pushed to remote repositories.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Hardware["Physical Hardware"]
        VNA["NanoVNA-H 2.8 in<br/>USB CDC-ACM · 115200 8N1<br/>VID 0x0483 / PID 0x5740"]
    end

    subgraph Browser["Browser Client (React 19 + TypeScript)"]
        SER["NanoVnaSerialClient<br/>Command Queue · Timeout · Retry<br/>Disconnect Listener"]
        MATH["RF Physics Engine (rfMath.ts)<br/>1P/2P SOLT · Delay · Z · VSWR<br/>LogMag · Phase · Group Delay"]
        UI["Neo-Brutalist UI<br/>Dashboard · Analysis · Calibration<br/>Device Manager"]
        CH["High-DPI HTML5 Canvas<br/>Smith · LogMag · VSWR · Phase"]
        EXP["Exporters<br/>.s1p / .s2p / .csv / .cal / .png"]
    end

    subgraph Server["Node.js + Express Backend"]
        API["REST API (/api/*)<br/>Zod Input Validation"]
        DB[("SQLite (WAL)<br/>via Drizzle ORM<br/>better-sqlite3")]
    end

    VNA <-->|"Web Serial API"| SER
    SER -->|"Raw S11 / S21 + Frequencies"| MATH
    MATH --> CH
    CH --> UI
    UI --> EXP
    SER -.->|"TX / RX / SYS / ERR Logs"| API
    UI <-->|"Sweeps, Cal Slots, Presets"| API
    API <--> DB
```

### Runtime Data Flow
1. **Acquire**: `NanoVnaSerialClient` serializes every shell command (`frequencies`, `data 0`, `data 1`, `vbat`, `info`) through a promise mutex to avoid interleaved frames over USB CDC-ACM.
2. **Calibrate & Compute**: Raw $(Re, Im)$ arrays pass through `applySoltCorrection` (when enabled with valid `OPEN`/`SHORT`/`LOAD` data in the active slot) and `computeSweepAnalysis` to derive impedance, LogMag, VSWR, phase, and group delay.
3. **Render**: Custom `ResizeObserver`-aware Canvas charts draw crisp high-DPI traces with pointer-tracking tooltips and draggable markers.
4. **Persist**: Snapshots, calibration slots, custom frequency presets, and structured logs are validated with Zod and persisted in SQLite (`data/nanovna.sqlite`).

### REST API Endpoints
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `GET` / `POST` | `/api/sweeps` | List saved sweep headers or create a new sweep snapshot with raw points |
| `GET` / `PATCH` / `DELETE` | `/api/sweeps/:id` | Load sweep points, rename/update notes, or delete a snapshot |
| `GET` | `/api/calibrations` | Retrieve all 5 device calibration slots (`0` – `4`) |
| `PUT` | `/api/calibrations/:slot` | Save SOLT standards, `Z0`, electrical delay, or activate a slot |
| `GET` / `POST` | `/api/presets` | List or create frequency sweep presets |
| `DELETE` | `/api/presets/:id` | Delete a custom frequency preset |
| `GET` / `POST` / `DELETE` | `/api/logs` | Read recent runtime logs, append `TX`/`RX`/`SYS`/`ERR` entries, or clear logs |
| `GET` / `PUT` | `/api/settings` | Read or persist analyzer settings, sweep range, and trace visibility in SQLite |

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript, Vite 8 |
| **Styling** | Tailwind CSS v4, strict Neo-Brutalism tokens, `lucide-react` |
| **Typography** | `Space Grotesk` (UI/headings), `JetBrains Mono` (telemetry/logs) |
| **Visualization** | Native high-DPI HTML5 `<canvas>` charts & custom inline SVGs |
| **Hardware Interface** | Browser Web Serial API (`navigator.serial`, 115200 8N1) |
| **Backend Server** | Node.js, Express 4, Zod validation |
| **Database & ORM** | SQLite (`better-sqlite3`, WAL mode) + Drizzle ORM |

---

## How to Build & Run

### Prerequisites
- **Node.js** `22.6+` (for `npm start` via native TS execution; on Node `20.x`, run `NODE_ENV=production npx tsx server.ts`)
- **Chromium-based browser** (Google Chrome or Microsoft Edge) for **Web Serial API** USB access
- **NanoVNA-H 2.8"** connected via USB data cable *(Linux users: ensure your user is in the `dialout` / `uucp` group for `/dev/ttyACM*` access)*

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
Copy `.env.example` if you need custom environment settings (default port is `3000`):
```bash
cp .env.example .env
```

### 3. Run in development
Starts Express REST API with SQLite auto-initialization and mounted Vite middleware:
```bash
npm run dev
```
Open `http://localhost:3000` in Chrome or Edge.

### 4. Type-check & build for production
```bash
npm run lint
npm run build
```

### 5. Start the production server
```bash
NODE_ENV=production npm start
```
Express automatically serves the compiled frontend from `dist/` and handles all `/api/*` routes on port `3000` (or `process.env.PORT`).

---

## How to Deploy

> **Important (Web Serial API Requirement):** Browsers restrict `navigator.serial` to **secure contexts** — always deploy behind **HTTPS** (or access locally via `http://localhost`).

### Option A — Single-Container / Cloud Run / VPS
1. Build the static frontend bundle:
   ```bash
   npm ci
   npm run build
   ```
2. Mount a persistent volume at `/app/data` so `data/nanovna.sqlite` survives container restarts.
3. Expose port `3000` (or inject `PORT`) and start the app:
   ```bash
   NODE_ENV=production npm start
   ```
4. If using Docker:
   ```dockerfile
   FROM node:22-slim
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci
   COPY . .
   RUN npm run build
   ENV NODE_ENV=production
   ENV PORT=3000
   EXPOSE 3000
   CMD ["npx", "tsx", "server.ts"]
   ```

### Option B — Git Cleanup for Local Assets
If `public/assets/aistudio` was already pushed to a remote repository before adding it to `.gitignore`, untrack it from Git while keeping your local files:
```bash
git rm -r --cached public/assets/aistudio
git commit -m "chore: stop tracking public/assets/aistudio"
git push
```

---

## RF Formulas Reference

| Parameter | Equation |
| :--- | :--- |
| **Reflection Magnitude** | $\|\Gamma\| = \sqrt{\text{Re}(S_{11})^2 + \text{Im}(S_{11})^2}$ |
| **Return Loss (LogMag)** | $20 \log_{10}(\|\Gamma\|)\;\text{dB}$ |
| **VSWR** | $\dfrac{1 + \|\Gamma\|}{1 - \|\Gamma\|}$ |
| **Complex Impedance** | $Z = Z_0 \dfrac{1 + \Gamma}{1 - \Gamma}$ |
| **Phase** | $\phi = \text{atan2}(\text{Im}(\Gamma), \text{Re}(\Gamma)) \cdot \dfrac{180}{\pi}$ |
| **Group Delay** | $\tau_g = -\dfrac{d\phi}{d\omega}$ (computed from unwrapped phase) |
| **1-Port SOLT Error Box** | $e_{00} = \Gamma_{mL},\quad e_{11} = \dfrac{\Gamma_{mO}+\Gamma_{mS}-2e_{00}}{\Gamma_{mO}-\Gamma_{mS}},\quad T = (\Gamma_{mO}-e_{00})(1-e_{11})$ |

---

<div align="center">
  Built for real RF bench measurements with <strong>NanoVNA-H 2.8"</strong>.
</div>
