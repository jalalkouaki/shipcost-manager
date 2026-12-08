# ShipCost Optimizer

*A local-first planning tool for freight, order quantities, and inventory cost*

## Overview

ShipCost Optimizer helps importers compare shipping profiles and estimate annual purchasing and logistics costs. Users enter product assumptions, LCL or FCL rate profiles, and supplier quantity breaks; the application compares candidate order quantities and summarizes freight, duty-inclusive purchasing spend, and inventory holding cost.

The project combines a React and TypeScript web interface with two local controls: a Python desktop launcher and a small Node.js service manager. The launcher starts and monitors the selected services, streams their logs, and opens their local pages in a browser.

## What the application supports

- **Order quantity comparison:** Evaluates integer order quantities at price-break boundaries and tier-specific EOQ candidates. FCL capacity is entered in units; the optimizer does not solve volumetric container packing.
- **Annual cost breakdown:** Includes annual purchase spend with modeled import duty, freight, and holding cost. It uses the assumptions supplied by the user and does not include unentered taxes, fees, or other charges.
- **Demand and inventory planning:** Provides a demand sensitivity control, reorder point estimates, and a seeded 1,000-cycle simulation using configurable demand variability and profile lead-time assumptions.
- **Scenario evidence:** Saves assumption source links, supplier quote records, and related change entries with each scenario. Users can compare saved scenarios and share one through a URL hash.
- **Exports and import:** Supports CSV scenario round-trips, Excel, JSON, Markdown, Braille, and browser print-to-PDF.
- **Local service controls:** The desktop launcher starts the web app and manager separately or together. The localhost manager can start or stop the web app and change its browser title.

## Interfaces

### Desktop launcher

Run `python gui_launcher.py` or `python launcher.py`. Select both services, the web app, or the manager. The launcher shows the status of ports 5173 and 9000, streams service output, and offers buttons to open each available page. It only stops process trees started from that window; it does not terminate unrelated processes that happen to use the same ports.

### Local service manager

Run `npm run manager` and open `http://127.0.0.1:9000`. The manager is bound to the loopback interface. It reports whether the web app is ready, supports starting and stopping that app, and stores a display title in `server-manager/config.json`.

### Web application

Run `npm run dev` and open `http://127.0.0.1:5173`. Scenarios and settings are stored in the browser. A share link contains the scenario data in its URL, so avoid putting confidential details in a link that will be shared.

## Technical stack

React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Recharts, SheetJS, Node.js with Express, and Python with Tkinter.

## Model boundaries

The stockout figures are estimates based on normal lead-time and demand assumptions, not observed service performance. The emissions factors are indicative and are not a verified regulatory or GLEC disclosure. The multi-SKU panel estimates volume and weight utilization assuming 12 shipments per year; it does not optimize mixed-SKU packing or allocate freight cost. Incoterm comparisons depend on entering comparable quote currencies, delivery points, and duty treatment.

The application does not include user accounts, centralized storage, or a shared team database. Scenario sharing is link-based. Currency selection changes formatting and does not convert exchange rates.

## Run checks

```bash
npm test
npm run build
npm run lint
python3 -m unittest discover -s tests -p 'test_*.py'
```

The focused JavaScript test suite covers cost calculations, price-tier boundaries, input validation, schema migration, seeded simulation, and CSV round-tripping. The Python checks cover local port probing and tracked process shutdown.
