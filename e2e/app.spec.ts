import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import * as XLSX from 'xlsx';
import { encodeScenarioToHash } from '../src/utils/permalink.ts';
import type { Scenario } from '../src/types/index.ts';

const require = createRequire(import.meta.url);
const { webAppStore } = require('../server-manager/passcodeStore.cjs');

const validTestScenario: Scenario = {
  schemaVersion: 2,
  id: 'e2e_valid',
  name: 'E2E Logistics Route',
  transportMode: 'water',
  product: {
    unitCost: 120,
    dutyRate: 10,
    annualDemand: 5000,
    holdingRate: 20,
    safetyStock: 150,
    weightKg: 2,
    cbm: 0.03,
    demandCvPct: 20,
    priceBreaks: [],
  },
  profiles: [
    {
      id: 'e2e_lcl',
      name: 'Standard LCL',
      type: 'lcl',
      mode: 'sea',
      fixedHandling: 250,
      variablePerUnit: 4.5,
      distanceKm: 11000,
      leadTimeDays: 38,
      leadTimeVarianceDays: 7,
    },
    {
      id: 'e2e_fcl',
      name: '20ft FCL',
      type: 'fcl',
      mode: 'sea',
      containerCost: 2900,
      capacity: 1200,
      containerType: '20ft',
      distanceKm: 11000,
      leadTimeDays: 34,
      leadTimeVarianceDays: 5,
    },
  ],
};

async function openValidScenarioAndRun(page: import('@playwright/test').Page) {
  const hash = encodeScenarioToHash(validTestScenario);
  await page.goto(`/#${hash}`);
  const runBtn = page.getByRole('button', { name: /Run EOQ Optimization|Analysis Up to Date/i });
  await expect(runBtn).toBeVisible();
  await expect(runBtn).toBeEnabled();
  if (await page.getByRole('button', { name: /Run EOQ Optimization/i }).isVisible()) {
    await runBtn.click();
  }
}

test.describe('ShipCost Optimizer E2E', () => {
  test('1. App loads with no console errors and no uncaught page errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /ShipCost Optimizer/i })).toBeVisible();
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. Create/edit a scenario, reload, and verify localStorage persistence', async ({ page }) => {
    await page.goto('/');

    // Clone scenario via prompt dialog
    page.once('dialog', async (dialog) => {
      await dialog.accept('E2E Persistence Test');
    });
    await page.getByRole('button', { name: /Clone/i }).click();

    const scenarioSelect = page.locator('header select').first();
    await expect(scenarioSelect.locator('option:checked')).toHaveText('E2E Persistence Test');

    // Edit unit cost
    const unitCostInput = page.locator('input[name="unitCost"]');
    await unitCostInput.fill('88.5');
    await unitCostInput.blur();

    // Reload and verify the cloned scenario & edited unitCost persisted in localStorage
    await page.reload();
    const reloadedSelect = page.locator('header select').first();
    await expect(reloadedSelect.locator('option', { hasText: 'E2E Persistence Test' })).toHaveCount(1);
    const clonedValue = await reloadedSelect.locator('option', { hasText: 'E2E Persistence Test' }).getAttribute('value');
    await reloadedSelect.selectOption(clonedValue!);
    await expect(page.locator('input[name="unitCost"]')).toHaveValue('88.5');
  });

  test('3. Navigate across main panels (EOQ, Water/Air/Land, Customs, Compliance, Demurrage, Quotes)', async ({ page }) => {
    await openValidScenarioAndRun(page);

    // EOQ & Water results visible
    await expect(page.getByText(/Optimal Order Quantity|EOQ/i).first()).toBeVisible();

    // Open collapsible domain panels: Customs, Quotes, Compliance, Demurrage
    for (const summaryPattern of [
      /Customs/i,
      /Quote/i,
      /Compliance/i,
      /Demurrage/i,
    ]) {
      const summary = page.locator('details > summary', { hasText: summaryPattern }).first();
      await summary.scrollIntoViewIfNeeded();
      await summary.click();
      await expect(summary.locator('..')).toHaveAttribute('open', '');
    }

    // Switch transport modes: Water -> Air -> Land -> Water
    const modeBtn = page.getByTestId('transport-mode-dropdown');
    await modeBtn.click();
    await page.getByRole('listbox').getByRole('option', { name: /Air/i }).click();
    await expect(modeBtn).toContainText(/Air/i);

    await modeBtn.click();
    await page.getByRole('listbox').getByRole('option', { name: /Land/i }).click();
    await expect(modeBtn).toContainText(/Land/i);

    await modeBtn.click();
    await page.getByRole('listbox').getByRole('option', { name: /Water/i }).click();
    await expect(modeBtn).toContainText(/Water/i);
  });

  test('4. Export CSV triggers a download with expected filename and non-empty content', async ({ page }) => {
    await openValidScenarioAndRun(page);

    await page.getByRole('button', { name: /More Formats/i }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /\.CSV/i }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^shipcost_summary_.*\.csv$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const content = fs.readFileSync(filePath!, 'utf8');
    expect(content).toContain('# SHIPCOST SCENARIO CONFIGURATION');
    expect(content.length).toBeGreaterThan(100);
  });

  test('5. Export .xlsx triggers a download and the file opens with SheetJS', async ({ page }) => {
    await openValidScenarioAndRun(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export Excel/i }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();

    const buf = fs.readFileSync(filePath!);
    const workbook = XLSX.read(buf, { type: 'buffer' });
    expect(workbook.SheetNames.length).toBeGreaterThanOrEqual(3);
    expect(workbook.SheetNames).toContain('Mode Comparison');
  });

  test('6. Permalink restores state in a fresh browser context', async ({ browser }) => {
    const sharedScenario: Scenario = {
      schemaVersion: 2,
      id: 'e2e_shared',
      name: 'Permalink Restored Route',
      transportMode: 'water',
      product: {
        unitCost: 142,
        dutyRate: 8,
        annualDemand: 4200,
        holdingRate: 18,
        safetyStock: 120,
        weightKg: 2,
        cbm: 0.03,
        demandCvPct: 20,
        priceBreaks: [],
      },
      profiles: [
        {
          id: 'p_lcl',
          name: 'Permalink LCL',
          type: 'lcl',
          mode: 'sea',
          fixedHandling: 180,
          variablePerUnit: 4,
          distanceKm: 11000,
          leadTimeDays: 35,
          leadTimeVarianceDays: 6,
        },
      ],
    };

    const hash = encodeScenarioToHash(sharedScenario);
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:5173/#${hash}`);
      await expect(page.locator('header select').first().locator('option:checked')).toHaveText('Permalink Restored Route');
      await expect(page.locator('input[name="unitCost"]')).toHaveValue('142');
    } finally {
      await context.close();
    }
  });

  test('7. PasscodeGate locks app when passcode is set and unlocks with valid passcode', async ({ page }) => {
    const hadEnc = fs.existsSync(webAppStore.PASSCODE_FILE);
    const hadKey = fs.existsSync(webAppStore.KEY_FILE);
    const prevEnc = hadEnc ? fs.readFileSync(webAppStore.PASSCODE_FILE) : null;
    const prevKey = hadKey ? fs.readFileSync(webAppStore.KEY_FILE) : null;

    try {
      webAppStore.savePasscode('e2e-secret-2026');
      await page.goto('/');

      const passcodeInput = page.locator('input[type="password"]');
      await expect(passcodeInput).toBeVisible();

      await passcodeInput.fill('e2e-secret-2026');
      await page.locator('form button[type="submit"]').click();

      await expect(page.getByRole('heading', { name: /ShipCost Optimizer/i })).toBeVisible();
    } finally {
      if (prevEnc !== null) fs.writeFileSync(webAppStore.PASSCODE_FILE, prevEnc);
      else if (fs.existsSync(webAppStore.PASSCODE_FILE)) fs.unlinkSync(webAppStore.PASSCODE_FILE);

      if (prevKey !== null) fs.writeFileSync(webAppStore.KEY_FILE, prevKey);
      else if (fs.existsSync(webAppStore.KEY_FILE)) fs.unlinkSync(webAppStore.KEY_FILE);
    }
  });

  test('8. Permalink preserves all 3 existing localStorage scenarios without overwriting', async ({ browser }) => {
    const savedScenarios: Scenario[] = [
      { ...validTestScenario, id: 'saved_1', name: 'Saved Route 1' },
      { ...validTestScenario, id: 'saved_2', name: 'Saved Route 2' },
      { ...validTestScenario, id: 'saved_3', name: 'Saved Route 3' },
    ];
    const sharedFourth: Scenario = {
      ...validTestScenario,
      id: 'saved_1',
      name: 'Shared Fourth Route',
    };
    const hash = encodeScenarioToHash(sharedFourth);

    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.addInitScript((serialized) => {
        localStorage.setItem('shipcost-scenarios', serialized);
      }, JSON.stringify(savedScenarios));

      await page.goto(`http://127.0.0.1:5173/#${hash}`);
      const options = page.locator('header select').first().locator('option');
      await expect(options).toHaveCount(4);
      await expect(page.locator('header select').first().locator('option:checked')).toHaveText('Shared Fourth Route');
    } finally {
      await context.close();
    }
  });

  test('9. App still loads and renders when localStorage.setItem throws QuotaExceededError', async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      // Stub alert so QuotaExceededError handler does not block headless execution
      await page.addInitScript(() => {
        window.alert = () => {};
        Storage.prototype.setItem = () => {
          const err = new DOMException('Quota exceeded', 'QuotaExceededError');
          throw err;
        };
      });

      await page.goto('http://127.0.0.1:5173/');
      await expect(page.getByRole('heading', { name: /ShipCost Optimizer/i })).toBeVisible();
      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('10. Reloading with the same permalink hash does not duplicate the scenario', async ({ browser }) => {
    const hash = encodeScenarioToHash({
      ...validTestScenario,
      id: 'dedupe_e2e',
      name: 'Deduplicated Permalink Route',
    });

    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:5173/#${hash}`);
      const options = page.locator('header select').first().locator('option');
      await expect(options).toHaveCount(1);
      await expect(page.locator('header select').first().locator('option:checked')).toHaveText('Deduplicated Permalink Route');

      // Reload with the exact same #scenario= hash
      await page.reload();
      await expect(options).toHaveCount(1);
      await expect(page.locator('header select').first().locator('option:checked')).toHaveText('Deduplicated Permalink Route');
    } finally {
      await context.close();
    }
  });

  test('11. Settings modal includes Q&A button with FAQ items and contact email', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Settings/i }).click();
    await page.getByRole('button', { name: /Q&A/i }).click();

    await expect(page.getByRole('heading', { name: /Frequently Asked Questions/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'jalalkouaki@outlook.com' })).toHaveAttribute(
      'href',
      'mailto:jalalkouaki@outlook.com',
    );

    await page.getByRole('button', { name: /Back to Settings/i }).first().click();
    await expect(page.getByRole('heading', { name: /Scenario & Global Settings/i })).toBeVisible();
  });

  test('12. Invalid import shows error with ShipCost variable:value format example', async ({ page }) => {
    await page.goto('/');
    page.once('dialog', async (dialog) => {
      await dialog.accept();
    });

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'bad_import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('foo,bar\n1,2'),
    });

    const banner = page.locator('span.whitespace-pre-line');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/Import error:/i);
    await expect(banner).toContainText(/Make sure your file matches how ShipCost reads import data/i);
    await expect(banner).toContainText(/Base Unit Cost: 120/i);
  });

  test('13. Valid digital PDF imports via pdfjs-dist in browser', async ({ page }) => {
    // Build a minimal valid 1-page PDF containing Key: Value lines
    const streamText = [
      'BT',
      '/F1 12 Tf',
      '72 720 Td',
      '(Scenario Name: PDF E2E Route) Tj',
      '0 -20 Td',
      '(Base Unit Cost: 95) Tj',
      '0 -20 Td',
      '(Annual Demand: 3000) Tj',
      'ET',
    ].join('\n');

    const objs = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
      `4 0 obj\n<< /Length ${Buffer.byteLength(streamText, 'utf8')} >>\nstream\n${streamText}\nendstream\nendobj\n`,
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    ];
    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [];
    for (const obj of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += obj;
    }
    const xrefStart = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) {
      pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    await page.goto('/');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'digital_quote.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(pdf, 'utf8'),
    });

    await expect(page.locator('header select').first().locator('option:checked')).toHaveText('PDF E2E Route', {
      timeout: 15_000,
    });
    await expect(page.locator('input[name="unitCost"]')).toHaveValue('95');
  });
});
