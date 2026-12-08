# ShipCost Optimizer

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19.2-blue?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.3-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)

**ShipCost Optimizer** is a local-first logistics cost planning tool for importers and freight planners. It compares LCL and FCL rate profiles by order quantity, including purchase spend, modeled import duty, freight, and inventory holding cost.

---

## Features

### 1. Logistics Optimization Engine
- **Order quantity search**: Searches integer candidates around each quantity tier's cost minimum and at tier boundaries.
- **FCL Unit Capacity**: Applies the unit capacity entered for each FCL profile. Volume and weight utilization are estimated separately in the consolidation panel.
- **Tariff & Landed Cost Integration**: Incorporates customs duties and tariffs into effective unit costs.
- **Annual Cost Model**: Compares annual purchase spend (including modeled duty), freight, and holding cost. It does not include taxes or fees not entered in the scenario.
- **Working Capital Analysis**: Computes average cycle stock, days of inventory on hand (DOI), and capital tied up in inventory.

### 2. Multi-SKU Container Consolidation
- **Secondary SKU Inputs**: Add secondary SKUs with annual demand, unit volume (m³ CBM), and unit weight (kg) for capacity estimates.
- **Live Utilization Gauges**: Progress meters for 20ft (33.2 m³ / 28t), 40ft (67.7 m³ / 28.8t), and 40ft High Cube (76.2 m³ / 28.6t) containers.
- **Capacity Planning Gauge**: Estimates volume and weight utilization assuming 12 shipments per year. It does not allocate costs or optimize a consolidated multi-SKU pack plan.

### 3. Supplier Tiered Volume Discounts (Price Breaks)
- **Discount Step Curves**: Configure quantity break brackets (e.g. 1,000+ units -> 45.00, 5,000+ units -> 38.00).
- **EOQ Evaluation**: Evaluates whether volume discounts lower total annual landed expenditure despite higher inventory holding costs.

### 4. Transit Lead Time & Stockout Simulator
- **Risk Calculation**: Factors ocean transit lead times and variance (port congestion, canal delays, customs holds).
- **Reorder Point (ROP) & Safety Stock**: Calculates recommended safety stock buffers based on lead-time and demand variance.
- **Seeded Monte Carlo Simulation**: Runs 1,000 reproducible cycles using normally distributed lead time and daily demand variation. Demand variability is configurable (default 20% CV). Results are estimates based on those assumptions, not observed service performance.

### 5. Transport Emissions Estimate
- **Indicative estimate**: Computes transport emissions from distance, shipment weight, and mode-specific factors. It is not a verified GLEC or regulatory disclosure calculation.

### 6. Incoterms Decision Matrix (FOB vs. CIF vs. DDP)
- **Buyer vs. Supplier Comparison**: Compares buyer-managed annual cost with supplier unit quotes and records quote term, delivery point, duty inclusion, validity, notes, and source URL.
- **Quote History**: Quote records are saved with the scenario and included in JSON and CSV exports. Confirm the delivery point and duty basis before comparing quotes.

### 7. CSV Scenario & SKU Import
- **Direct File Import**: Upload and parse CSV files directly through the **Import** button in the top navigation bar.
- **Multi-Section & Tabular Support**: Seamlessly parses multi-section exported scenarios, raw SKU catalogs, and freight profiles.
- **Backward Compatibility**: Fully compatible with legacy results-only summary CSV files, reconstructing baseline costs and profiles automatically.
- **Validation & Error Guarding**: Strictly validates file contents. If a file is empty, corrupted, binary, or missing required headers, it informs the user with a descriptive error notification and alert dialog.
- **Instant Auto-Calculation**: Automatically executes the optimization solver upon import, populating cards, charts, and tables without requiring manual recalculation.

### 8. Multi-Format Export Center
Export logistics models and analytical results in multiple standardized formats:
- **Excel Workbook (`.xlsx`)**: Multi-sheet financial model (Executive Summary, SKU Assumptions, Multi-SKU Breakdown, and EOQ Curve Tables) generated via SheetJS.
- **Scenario CSV (`.csv`)**: Round-trip importable scenario configuration with profiles, SKU records, price tiers, assumptions sources, quote history, audit entries, and results.
- **Braille Accessibility Report (`.brf` & `.txt`)**: Tactile output featuring standard Unified English Braille (UEB Grade 1) Unicode patterns alongside embossable ASCII Braille (`.brf`) for screen readers and hardware embossers.
- **Markdown Briefing (`.md`)**: Structured briefing with comparative Markdown tables for Notion, Obsidian, and GitHub documentation.
- **JSON Dataset (`.json`)**: Machine-readable schema for ERP ingestion and pipeline automation.
- **PDF**: Opens the browser print dialog for saving the current report as a PDF.

### 9. Styling & Theme
- **Color Palette**: High-contrast enterprise palette featuring Cobalt (`#2563eb`), Emerald (`#059669`), and Amber (`#d97706`).
- **Light & Dark Mode**: Theme choice is stored in localStorage. The initial theme follows the system preference when no saved choice exists.
- **Typography**: Uses **Plus Jakarta Sans** for headings, **Inter** for UI text, and **JetBrains Mono** for numbers (`tabular-nums`).
- **Interactive Visualizations**: Recharts-powered stacked cost comparison charts and convexity total cost curves with optimal-point indicators.

### 10. Multi-Currency Configuration
- **Moroccan Dirham (`MAD`) by Default**: Seamlessly configured for MAD-denominated accounting.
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

### 11. Local service controls
- **Python desktop launcher**: Starts the web app (`127.0.0.1:5173`) and Node manager (`127.0.0.1:9000`) separately or together, shows port status, streams logs, and opens available pages.
- **Tracked process shutdown**: Stops only process trees started by the launcher. It leaves unrelated programs on the same ports alone.
- **Local service manager**: A loopback-only dashboard to start or stop the web app and set its browser title. It reports readiness from an HTTP check.

---

## Tech Stack

| Category | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19 (TypeScript), Vite 8 with Rolldown |
| **Styling** | Tailwind CSS v4, Plus Jakarta Sans, Inter, JetBrains Mono |
| **Data Visualizations** | Recharts (Responsive SVG Charts) |
| **Icons** | Lucide React |
| **Spreadsheet Engine** | SheetJS (`xlsx`) |
| **Data Import Engine** | RFC 4180 CSV parser & validator (`src/utils/csvImporter.ts`) |
| **Currency & Format Engine** | Multi-currency formatter (`src/utils/format.ts`) |
| **Accessibility Engine** | Unified English Braille (UEB Grade 1) & ASCII Braille (`.brf`) |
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

## Verification

Run the focused model and scenario round-trip tests with `npm test` (Node.js 22.12+). Run `npm run build` to type-check and create the production bundle.
Run the Python launcher checks with `python3 -m unittest discover -s tests -p 'test_*.py'`.

The model uses integer order quantities, uses annual demand for purchase spend, adds modeled import duty to unit purchase cost, and adds freight plus holding costs. Demand is assumed constant for the purchasing-cost formula; risk estimates separately use lead-time and demand variability. The 20% demand coefficient of variation is a default assumption that can be changed in Product & Inventory Baseline. Emissions factors are indicative and need replacement with lane-, carrier-, and mode-specific verified data for reporting use.

Scenario sharing uses a URL hash containing scenario data. The link can be shared with colleagues, but this project does not provide user accounts, access control, a shared database, or centralized team history.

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

---

## Project Structure

```
shipcost-manager/
├── gui_launcher.py                  # Modern Python Tkinter desktop controller
├── launcher.py                      # Desktop launcher entrypoint
├── server-manager/                  # Express server management dashboard (port 9000)
│   ├── server.js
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
│   │   ├── MultiSkuConsolidation.tsx # Container stuffing & CBM allocation
│   │   ├── ProductForm.tsx          # SKU pricing, tariffs, and tiered price breaks
│   │   ├── ResultsPanel.tsx         # Optimization cards & recommended badges
│   │   ├── ScenarioComparison.tsx   # Compare saved scenarios at best freight profile
│   │   ├── ScenarioSourcesPanel.tsx # Assumption source references and change log
│   │   ├── RunAnalysisButton.tsx    # Optimization trigger with validation
│   │   ├── SensitivitySlider.tsx    # Demand sensitivity shock simulator
│   │   ├── SettingsPanel.tsx        # Currency & default holding cost config
│   │   ├── ShippingProfilesForm.tsx # LCL and FCL freight profile cards
│   │   └── charts/
│   │       ├── CostComparisonChart.tsx # Stacked bar chart (Freight vs. Holding)
│   │       └── CostCurveChart.tsx     # Convex total cost curve chart
│   ├── context/
│   │   └── ScenarioContext.tsx      # React Context state engine with URL hash sync
│   ├── types/
│   │   └── index.ts                 # Full TypeScript definitions for all features
│   ├── utils/
│   │   ├── braille.ts               # UEB Grade-1 & ASCII Braille (.brf) generator
│   │   ├── calculations.ts          # Non-linear EOQ, price breaks, carbon, and ROP solver
│   │   ├── scenarioValidation.ts    # Scenario schema migration and input validation
│   │   ├── stockoutSimulation.ts    # Reproducible lead-time demand simulation
│   │   ├── csvImporter.ts           # RFC 4180 CSV parser, validator, and scenario importer
│   │   ├── exportReport.ts          # Multi-format export engine (XLSX, MD, JSON, CSV)
│   │   ├── format.ts                # Multi-currency and compact number formatter
│   │   └── permalink.ts             # Base64 URL hash serializer & deserializer
│   └── index.css                    # Tailwind CSS v4 theme, fonts, and dark mode
├── package.json
└── tests/                           # Model, validation, simulation, and CSV round-trip tests
```

---

## License

This project is open-source and licensed under the [MIT License](LICENSE).

Copyright (c) 2026 ShipCost Optimizer contributors.
