# ShipCost Optimizer

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19.2-blue?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.3-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)

**Jalal Kouaki**

- Email: [jalalkouaki@outlook.com](mailto:jalalkouaki@outlook.com)
- Portfolio: [jalalkouaki.co](https://jalalkouaki.co)
- GitHub: [shipcost-manager](https://github.com/jalalkouaki/shipcost-manager)

**ShipCost Optimizer** is a local-first logistics cost planning tool for importers and freight planners. It supports **Water** (LCL/FCL ocean EOQ optimization), **Air** (chargeable weight, ULD & IATA compliance), and **Land** (road/rail/intermodal, LDM/axle-load & ELD routing) modes, comparing landed costs, lead times, and risks.

---

## Features

### 1. Logistics Optimization Engine
- **Order quantity search**: Searches integer candidates around each quantity tier's cost minimum and at tier boundaries.
- **Capacity constraints**: FCL order quantities respect user-entered unit count, usable CBM, payload, and (when carton and container dimensions are available) the best axis-aligned grid orientation for identical rectangular cartons. This is not a mixed-SKU or irregular 3D packing solver.
- **Tariff & Landed Cost Integration**: Incorporates customs duties and tariffs into effective unit costs.
- **Landed charge stack**: Adds named per-shipment, per-unit, and annual fees to the freight model, and exposes them separately in result summaries. LCL supports chargeable weight/measurement (max unit CBM or unit tonnes). Only entered charges and duty are included.
- **Freight input guardrail**: Analysis is blocked when an LCL profile has no positive freight rate or landed charge, so an unconfigured zero-cost profile cannot appear as the recommended option.
- **Working Capital Analysis**: Computes average cycle stock, days of inventory on hand (DOI), and capital tied up in inventory.

### 2. Supplier Tiered Volume Discounts (Price Breaks)
- **Discount Step Curves**: Configure quantity break brackets (e.g. 1,000+ units -> 45.00, 5,000+ units -> 38.00).
- **EOQ Evaluation**: Evaluates whether volume discounts lower total annual landed expenditure despite higher inventory holding costs.

### 3. Demand Sensitivity Simulator
- **Demand Shock Slider**: Adjust annual demand from `-50%` to `+50%` in `5%` increments to stress-test optimal order quantities, freight profile rankings, and annual landed costs.
- **Quick Reset**: One-click reset back to `100%` baseline demand.

### 4. Transit Lead Time & Stockout Simulator
- **Route and port risk**: Combines lane lead time, port delay mean/variance, and a disruption buffer; reports assumption-based P50/P90 transit planning ranges and feeds delays into reorder risk and simulation.
- **Reorder Point (ROP) & Safety Stock**: Calculates recommended safety stock buffers based on lead-time and demand variance.
- **Seeded Monte Carlo Simulation**: Runs 1,000 reproducible cycles using normally distributed lead time and daily demand variation. Demand variability is configurable (default 20% CV). Results are estimates based on those assumptions, not observed service performance.

### 5. Transport Emissions Estimate
- **Factor provenance**: Computes indicative emissions using a mode-specific default or user-entered factor and records the source and methodology version. The estimate is not a verified GLEC/ISO 14083 or regulatory disclosure.

### 6. Customs and tariff schedule
- Keep user-maintained tariff rules by HS code prefix, origin, import country, effective dates, rate, schedule version, and source. The most specific valid match can be applied to the product duty rate. No customs authority feed or automatic classification is connected.

### 7. Shipment event visibility
- Import DCSA-shaped JSON event records, deduplicate by event ID, group transit events by container/shipment reference, and calculate observed departure-to-arrival time when both events exist. Live carrier APIs require provider credentials and are not connected.

### 8. Incoterms Decision Matrix (FOB vs. CIF vs. DDP)
- **Buyer vs. Supplier Comparison**: Compares buyer-managed annual cost with supplier unit quotes and records quote term, delivery point, duty inclusion, validity, notes, and source URL.
- **Quote History**: Quote records are saved with the scenario and included in JSON and CSV exports. Confirm the delivery point and duty basis before comparing quotes.

### 9. CSV & PDF/OCR Scenario Import
- **Direct File Import**: Upload and parse `.csv` or `.pdf` files directly through the **Import** button in the top navigation bar.
- **PDF Text & OCR Fallback**: Extracts selectable text from digital PDFs via `pdfjs-dist` and automatically falls back to `tesseract.js` OCR on rendered pages when a scanned/image-only PDF is uploaded.
- **Recognized formats**: Parses ShipCost multi-section exports, supported legacy summary layouts, tabular SKU/freight-profile CSVs, and `Key: Value` PDF/OCR text. Arbitrary layouts are not guaranteed to import.
- **Input limits and actionable errors**: Files are limited to 10 MB. Empty, binary, corrupted, or unrecognized inputs are rejected with a clear error message and an example `variable: value` format showing how ShipCost reads import data.
- **Results after import**: Valid imported scenarios become active and their calculated results are shown. Review imported assumptions and freight rates before using a recommendation.

### 10. Multi-Format Export Center
Export logistics models and analytical results in multiple standardized formats:
- **Excel Workbook (`.xlsx`)**: Multi-sheet financial model generated via SheetJS with mode-specific summary sheets (`Logistics Summary` for Water, `Air Mode Summary` for Air, `Land Mode Summary` for Land), `Scenario Parameters`, `Cost Curves Analysis`, and a cross-mode **`Mode Comparison`** sheet.
- **Scenario CSV (`.csv`)**: Re-importable scenario configuration with `Transport Mode` and per-profile `Mode` round-trip tagging, SKU records, price tiers, assumption sources, quote history, tariff rules, shipment events, technical profile settings, audit entries, and results.
- **Spreadsheet safety and schema checks**: Formula-leading CSV text is escaped for spreadsheet applications. Future or malformed scenario schema versions are preserved and rejected instead of being silently downgraded.
- **Braille Accessibility Report (`.brf` & `.txt`)**: Exports in **9 language-specific Braille standards** (UEB Grade 1 for English, Unified Arabic Braille for Arabic, Tifinagh Amazigh Braille for Standard Moroccan Tamazight, Bharati Braille for Hindi, CBFU for French, ONCE for Spanish, Deutsche Brailleschrift for German, Grafia Braille Portuguesa for Brazilian Portuguese, and Mainland Chinese Braille for Simplified Chinese) with localized headings, mode-aware summaries, and embossable `.brf` ASCII Braille.
- **Markdown Briefing (`.md`)**: Mode-aware executive briefing with comparative Markdown tables (including `Mode Comparison` across Water, Air, and Land) for Notion, Obsidian, and GitHub documentation.
- **JSON Dataset (`.json`)**: Machine-readable export including `transportMode`, `activeModeAnalysis`, and `modeComparison`. No ERP connector or pipeline integration is included.
- **PDF**: Opens the browser print dialog for saving the current report as a PDF.

### 11. Styling & Theme
- **Premade Color Themes**: Choose from 5 built-in color palettes (**Marine** `#396b6d` default, **Navy**, **Emerald**, **Indigo**, and **Amber**) via a draggable, resizable theme picker modal. Theme choice is persisted in `localStorage`.
- **Light & Dark Mode**: Theme mode is stored in `localStorage`. The initial mode follows the system preference when no saved choice exists.
- **Typography**: Uses **Plus Jakarta Sans** for headings, **Inter** for UI text, and **JetBrains Mono** for numbers (`tabular-nums`).
- **Interactive Visualizations**: Recharts-powered stacked cost comparison charts and convexity total cost curves with optimal-point indicators.

### 12. Multi-Currency Configuration
- **Moroccan Dirham (`MAD`) by Default**: Uses MAD as the default display currency.
- **Currency Dropdown**: Supports switching between:
  - Moroccan Dirham (`MAD`)
  - US Dollar (`$`)
  - Euro (`€`)
  - Saudi Arabian Riyal (`SAR`)
  - United Arab Emirates Dirham (`AED`)
  - Japanese Yen (`¥`)
  - British Pound Sterling (`£`)
  - Swiss Franc (`CHF`)
  - Custom Currency option for any user-defined code (e.g. CAD, AUD, SGD, DZD).
- **Format Engine**: Formats currency values using the selected label (e.g. `MAD 12,345.67`) and compact axis formatting (e.g. `MAD 50k`). Currency selection does not perform exchange-rate conversion.

### 13. Local service controls
- **Python desktop launcher**: Starts the web app (`127.0.0.1:5173`) and Node manager (`127.0.0.1:9000`) separately or together, shows port status, streams logs, and opens available pages.
- **Tracked process shutdown**: Stops only process trees started by the launcher. It leaves unrelated programs on the same ports alone.
- **Local service manager**: A loopback-only dashboard to start or stop the web app, set its browser title, configure default currency and language (`/__app-config`), and manage passcode protection. Readiness requires the Vite development marker and a ShipCost-specific page marker; a different service on the app port is reported as a conflict.

### 14. Multi-Scenario Management, Comparison & Permalinks
- **Scenario Switching & Resilient Persistence**: Create (clone), rename, switch between, and delete scenarios, persisted in `localStorage` via a safe storage wrapper (`safeStorage.ts`) that guards against `QuotaExceededError`, blocked storage (`SecurityError`), and partially corrupted entries.
- **Side-by-Side Scenario Comparison**: When 2 or more scenarios exist, compares each scenario's best freight profile, optimal order quantity, and minimum annual cost (reflecting any active demand sensitivity multiplier).
- **Shareable URL Permalinks**: Encodes the active scenario into a Base64 URL hash (`#scenario=...`) via the **Share** button. Opening a permalink merges the shared scenario with your existing saved scenarios without overwriting them, and deduplicates repeated opens by content hash.

### 15. Assumption Sources & Audit Log
- **Evidence Linking**: Attach references to specific scenario assumptions (e.g., unit cost, freight rate, duty rate, lead time) with a title, validated `http`/`https` URL, notes, and timestamp.
- **Scenario Audit Log**: Records bounded activity entries for source, quote, and scenario changes.

### 16. Internationalization (i18n) & RTL Support
- **9 Built-in Languages**: Powered by `i18next` and `react-i18next`, supporting:
  - **English (`en`)**
  - **Arabic (`ar`)**
  - **Standard Moroccan Tamazight / Amazigh (`zgh`)**
  - **Hindi (`hi`)**
  - **French (`fr`)**
  - **Spanish (`es`)**
  - **Simplified Chinese (`zh-CN`)**
  - **German (`de`)**
  - **Brazilian Portuguese (`pt-BR`)**
- **Automatic RTL Layout**: Switching to Arabic automatically sets `dir="rtl"` and `lang="ar"` on the document root. Language preferences persist in `localStorage` and can inherit defaults from the Server Manager.

### 17. Web App Passcode Gate
- **Local Access Lock**: Optional passcode gate (`/__passcode/status`, `/__passcode/verify`) backed by an AES-256-GCM encrypted local passcode store (`passcodeStore.cjs`) in the Vite dev/preview middleware.
- **Employer Passcode**: Separate employer passcode in the Server Manager to protect critical settings (port, title, default currency/language, web app lock toggle, and stopping the server).

### 18. Multi-Mode Transport Planning (Land, Water, Air)
- **Header Mode Switcher**: Dropdown next to **ShipCost Optimizer** (`Land`, `Water`, `Air`) persisted in `localStorage` and included in scenario exports. Switching modes swaps both the left-column freight controls and the right-column results without mixing outputs.
- **Water (Sea / LCL & FCL)**: Inherits the existing LCL/FCL EOQ engine and adds a Demurrage & Detention clock (with shipment event sync), W/M revenue-ton LCL vs. FCL break-even, container utilization & SOLAS VGM (`30,480 kg`) check, port-pair disruption buffer feeding the lead-time simulator, BAF/CAF/PSS surcharge stacking & CFS cut-off planner, and Assumptions & Limits.
- **Air (Belly / Freighter)**: Chargeable weight (`÷ 6000` standard / `÷ 5000` express) with volumetric penalty & low-density alert, ULD/pallet build feasibility (`LD3`, `PMC`, `PAG`) & cutoff-to-delivery schedule, SPX/IATA DGR/Lithium/Cold-chain compliance gate (hard-blocking on violations), AWB & flight-frequency/connection risk, FSC/SSC/AWB surcharge stacking & all-in per-kg landed cost, and Assumptions & Limits.
- **Land (Road / Rail / Intermodal)**: Pallet/LDM/axle-load validator, multi-stop route feasibility with ELD driving-hour limits & border-crossing dwell, cross-dock vs. direct comparison with pallet-exchange accounting, ADR/Cabotage/ATP compliance gate (hard-blocking on violations), Rail vs. Road vs. Intermodal cost & CO₂e comparison with terminal dwell and empty-running load factor, and Assumptions & Limits.

### 19. Customs Valuation, Quote Vault, Demurrage Evidence & Compliance Vault
- **Customs Duty, Tax & Origin Calculator (`CustomsCalculatorPanel`)**: Models `CIF`/`FOB`/`DDP`/`EXW` customs valuation, FTA preferential origin qualification (EU–Morocco EUR.1, AfCFTA, USMCA, EU–UK TCA, Custom FTA with RVC threshold and origin-proof checks), parafiscal fees, excise, and recoverable/non-recoverable import VAT.
- **Quote Versioning, Expiry & FX Snapshot (`QuoteVaultPanel`)**: Tracks supplier/carrier quote revisions (`v1`, `v2`…), expiry status (`active`, `expiring_soon`, `expired`, `superseded`), and locked FX conversion rates.
- **Demurrage & Detention Evidence Pack (`DemurrageEvidencePanel`)**: Builds dispute-ready D&D, airport storage, and detention packs with Last Free Day (LFD), billable days, disputed vs. net payable amounts, DCSA milestone timeline sync, and Markdown export.
- **Document Checklist & Compliance Evidence Vault (`ComplianceVaultPanel`)**: Mode-aware trade document checklist (`Water`, `Air`, `Land`), expiry monitoring, readiness percentage, and verifiable evidence links.

### 20. In-App Settings Q&A
- **Built-in FAQ & Support**: Clicking **Q&A** inside the **Settings** modal opens answers to common logistics, validation, currency, export, and storage questions, with direct email support (`jalalkouaki@outlook.com`).

---

## Tech Stack

| Category | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19 (TypeScript), Vite 8 with Rolldown |
| **Styling** | Tailwind CSS v4, Plus Jakarta Sans, Inter, JetBrains Mono |
| **Data Visualizations** | Recharts (Responsive SVG Charts) |
| **Icons** | Lucide React |
| **Internationalization** | `i18next`, `react-i18next` (9 languages, automatic RTL) |
| **Spreadsheet Engine** | SheetJS (`xlsx`) |
| **Data Import Engine** | RFC 4180 CSV parser (`csvImporter.ts`) + PDF/OCR importer (`pdfjs-dist`, `tesseract.js`) |
| **Testing & Quality** | `node:test` (39 unit/integration tests), Playwright (13 E2E tests), `oxlint` |
| **Currency & Format Engine** | Multi-currency formatter (`src/utils/format.ts`) |
| **Accessibility Engine** | 9-language Unicode Braille standards & ASCII Braille (`.brf`) |
| **Simulation Engine** | Monte Carlo lead time simulator (Box-Muller Gaussian jitter) |
| **Desktop Launcher** | Python 3 (Tkinter, subprocess, sockets, signal) |
| **Backend / API Manager** | Node.js, Express.js |

---

## Getting Started

### Prerequisites
- **Node.js**: `v20.19.0` or `v22.12+` (LTS recommended)
- **npm**: `v10.x` or higher
- **Python**: `v3.8+` (for the Desktop GUI Launcher, using built-in Tkinter)

### Installation

1. Download or clone the project source, then open its folder:
   ```bash
   cd shipcost-manager
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. If you plan to use the Python launcher or local manager, install its dependencies:
   ```bash
   cd server-manager
   npm install
   cd ..
   ```
   This step is optional when you only run the web app directly with Vite.

4. Environment configuration is optional. The app uses its built-in defaults unless you set `VITE_APP_TITLE` in a local `.env` file.

---

## Running the Application

You have three convenient ways to launch and use ShipCost Optimizer:

### Option 1: Python Desktop GUI Launcher (Recommended)
Launch the desktop controller to start both local servers and open them in your default browser:
```bash
python gui_launcher.py
```
*(or run `python launcher.py`)*

The launcher can start the web app, the service manager, or both. It opens either page with the corresponding button, shows service status and logs, and stops only processes started from that launcher window. Selected services start automatically on launch by default; turn that option off to launch manually.

---

### Option 2: Direct Vite Development Server
Run Vite directly from your terminal:
```bash
npm run dev
```
Navigate to **http://localhost:5173** in your browser.

---

### Option 3: Node.js Server Manager
Run the web-based Server Manager dashboard:
```bash
npm run manager
```
Navigate to **http://127.0.0.1:9000** to start or stop the web app and change its browser title. The manager is bound to the loopback interface.

---

## Production Build

To compile TypeScript and bundle optimized static assets:
```bash
npm run build
```

To preview the production bundle locally:
```bash
npm run preview
```

## Testing & Linting

```bash
npm run lint      # oxlint static analysis
npm test          # 39 Node.js unit & integration tests
npm run test:e2e  # 13 Playwright headless Chromium E2E tests
```

---

## Project Structure

```
shipcost-manager/
├── gui_launcher.py                  # Modern Python Tkinter desktop controller
├── launcher.py                      # Desktop launcher entrypoint
├── server-manager/                  # Express server management dashboard (port 9000)
│   ├── server.js
│   ├── passcodeStore.cjs            # AES-256-GCM encrypted passcode storage
│   ├── readiness.cjs                # Vite and ShipCost app readiness check
│   └── config.json
├── src/
│   ├── App.tsx                      # Main dashboard layout & scenario toolbar
│   ├── components/
│   │   ├── CarbonFootprintESG.tsx   # Indicative transport emissions estimate
│   │   ├── EvaluationTable.tsx      # Granular cost breakdown table
│   │   ├── ExportButtons.tsx        # Multi-format export center (Excel, Braille, MD, etc.)
│   │   ├── IncotermsComparison.tsx  # FOB vs. CIF vs. DDP strategic decision matrix
│   │   ├── InventoryImpact.tsx      # Cycle stock & working capital metrics
│   │   ├── LeadTimeStockoutSimulator.tsx # Monte Carlo lead time simulator & ROP
│   │   ├── PasscodeGate.tsx         # Optional local passcode lock screen
│   │   ├── ProductForm.tsx          # SKU pricing, tariffs, and tiered price breaks
│   │   ├── ResultsPanel.tsx         # Optimization cards & recommended badges
│   │   ├── ScenarioComparison.tsx   # Compare saved scenarios at best freight profile
│   │   ├── ScenarioSourcesPanel.tsx # Assumption-linked evidence and source/quote activity
│   │   ├── TechnicalLogisticsPanel.tsx # Route costs, tariff rules, and shipment events
│   │   ├── RunAnalysisButton.tsx    # Optimization trigger with validation
│   │   ├── SensitivitySlider.tsx    # Demand sensitivity shock simulator
│   │   ├── ComplianceVaultPanel.tsx # Mode-aware trade document checklist & evidence vault
│   │   ├── CustomsCalculatorPanel.tsx # CIF/FOB/DDP customs, FTA origin, and VAT calculator
│   │   ├── DemurrageEvidencePanel.tsx # D&D dispute pack builder and Markdown export
│   │   ├── QuoteVaultPanel.tsx      # Versioned quotes, expiry alerts, and FX snapshots
│   │   ├── SettingsPanel.tsx        # Language, currency, holding cost config & Q&A modal
│   │   ├── ShippingProfilesForm.tsx # LCL and FCL freight profile cards
│   │   ├── ThemeMenu.tsx            # Light/dark mode & draggable color theme picker
│   │   ├── TransportModeDropdown.tsx # Header Land / Water / Air mode switcher
│   │   ├── modes/                   # Mode-specific left controls & right result panels
│   │   │   ├── WaterModeControls.tsx
│   │   │   ├── WaterModePanel.tsx
│   │   │   ├── AirModeControls.tsx
│   │   │   ├── AirModePanel.tsx
│   │   │   ├── LandModeControls.tsx
│   │   │   └── LandModePanel.tsx
│   │   └── charts/
│   │       ├── CostComparisonChart.tsx # Stacked bar chart (Freight vs. Holding)
│   │       └── CostCurveChart.tsx     # Convex total cost curve chart
│   ├── context/
│   │   └── ScenarioContext.tsx      # React Context state engine with URL hash sync
│   ├── i18n/                        # i18next setup & 9 locale files (en, ar, zgh, hi, fr, es, zh-CN, de, pt-BR)
│   ├── types/
│   │   └── index.ts                 # Full TypeScript definitions for all features
│   ├── utils/
│   │   ├── braille.ts               # 9-language Unicode Braille & ASCII Braille (.brf) generator
│   │   ├── modeCalculations.ts      # Water, Air, Land, and cross-mode comparison engine
│   │   ├── calculations.ts          # Non-linear EOQ, price breaks, carbon, and ROP solver
│   │   ├── scenarioValidation.ts    # Scenario schema migration and input validation
│   │   ├── scenarioRecords.ts       # Bounded scenario activity records
│   │   ├── scenarioStorage.ts       # localStorage & URL hash scenario loader
│   │   ├── quoteHistory.ts          # Current quote selection and expiry rules
│   │   ├── technicalLogistics.ts    # Tariff, event, W/M, and FCL packing rules
│   │   ├── stockoutSimulation.ts    # Reproducible lead-time demand simulation
│   │   ├── csvImporter.ts           # RFC 4180 CSV parser, validator, and scenario importer
│   │   ├── pdfOcrImporter.ts        # PDF text extraction (pdfjs-dist) & OCR fallback (tesseract.js)
│   │   ├── customsCalculator.ts     # Customs valuation, FTA RVC, excise & VAT engine
│   │   ├── demurrageEvidence.ts     # D&D clock, milestone sync & Markdown evidence pack
│   │   ├── complianceChecklist.ts   # Mode-aware document templates & expiry readiness
│   │   ├── safeStorage.ts           # Safe localStorage wrapper (QuotaExceeded/SecurityError)
│   │   ├── exportReport.ts          # Multi-format export engine (XLSX, MD, JSON, CSV)
│   │   ├── format.ts                # Multi-currency and compact number formatter
│   │   ├── permalink.ts             # Base64 URL hash serializer & deserializer
│   │   └── themes.ts                # Premade color theme definitions
│   └── index.css                    # Tailwind CSS v4 theme, fonts, and dark mode
└── package.json
```

---

## License

This project is open-source and licensed under the [MIT License](LICENSE).

Copyright (c) 2026 Jalal Kouaki.
