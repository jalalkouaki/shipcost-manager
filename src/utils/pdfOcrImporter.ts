import type { FCLProfile, LCLProfile, ProductBase, Scenario, ShippingProfile, TransportMode } from '../types/index.ts';
import { parseCsvToScenario, type CsvImportResult } from './csvImporter.ts';
import { validateScenario } from './scenarioValidation.ts';

export const MAX_IMPORT_FILE_BYTES = 10_000_000;

export const IMPORT_FORMAT_EXAMPLE = [
  'Scenario Name: Sample Electronics Import',
  'Transport Mode: water',
  'Base Unit Cost: 120',
  'Annual Demand: 5000',
  'Import Tariff Rate: 10',
  'Annual Holding Rate: 20',
  'Safety Stock: 150',
  'Fixed Handling: 250',
  'Variable Cost: 4.5',
].join('\n');

/**
 * Formats any import error with a clear explanation and a concrete variable:value example
 * matching the fields ShipCost reads on import.
 */
export function formatImportErrorWithExample(reason: string): string {
  const cleanReason = reason.trim() || 'Unrecognized or invalid import data.';
  return (
    `Import error: ${cleanReason}\n\n` +
    `Make sure your file matches how ShipCost reads import data. Example:\n` +
    `${IMPORT_FORMAT_EXAMPLE}`
  );
}

function cleanKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseNumber(val: string, fallback: number): number {
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Parses extracted PDF/OCR text (Key: Value or CSV-like lines) into a validated Scenario.
 */
export function parseExtractedTextToScenario(text: string, fileName = 'imported.pdf'): CsvImportResult {
  if (!text || !text.trim()) {
    return {
      success: false,
      error: formatImportErrorWithExample('No readable text could be extracted from the PDF.'),
    };
  }

  // First try structured Key: Value / Key = Value extraction (common in PDFs & OCR output)
  const baseName = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ').trim();
  let scenarioName = baseName ? baseName.charAt(0).toUpperCase() + baseName.slice(1) : 'Imported PDF Scenario';
  let transportMode: TransportMode | undefined;

  const product: ProductBase = {
    unitCost: 50,
    annualDemand: 10000,
    dutyRate: 5,
    holdingRate: 20,
    safetyStock: 500,
    weightKg: 2.0,
    cbm: 0.04,
    priceBreaks: [],
  };

  let fixedHandling: number | undefined;
  let variablePerUnit: number | undefined;
  let containerCost: number | undefined;
  let capacity: number | undefined;
  let distanceKm = 11000;
  let leadTimeDays: number | undefined;
  let matchedAny = false;

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^([A-Za-z0-9 _/()%-]{2,50}?)\s*[:=]\s*(.+)$/);
    if (!match) continue;
    const key = cleanKey(match[1]);
    const val = match[2].trim();
    if (!val) continue;

    if (key === 'scenarioname' || key === 'scenario') {
      scenarioName = val;
      matchedAny = true;
    } else if (key === 'transportmode' || key === 'mode') {
      const m = val.toLowerCase();
      if (m === 'water' || m === 'air' || m === 'land') {
        transportMode = m;
        matchedAny = true;
      }
    } else if (key.includes('unitcost') || key === 'baseunitcost') {
      product.unitCost = parseNumber(val, product.unitCost);
      matchedAny = true;
    } else if (key.includes('annualdemand') || key === 'demand') {
      product.annualDemand = parseNumber(val, product.annualDemand);
      matchedAny = true;
    } else if (key.includes('tariff') || key.includes('dutyrate')) {
      product.dutyRate = parseNumber(val, product.dutyRate);
      matchedAny = true;
    } else if (key.includes('holdingrate')) {
      product.holdingRate = parseNumber(val, product.holdingRate);
      matchedAny = true;
    } else if (key.includes('safetystock')) {
      product.safetyStock = parseNumber(val, product.safetyStock);
      matchedAny = true;
    } else if (key === 'weightkg' || key === 'unitweight') {
      product.weightKg = parseNumber(val, product.weightKg ?? 2);
      matchedAny = true;
    } else if (key === 'cbm' || key === 'unitcbm') {
      product.cbm = parseNumber(val, product.cbm ?? 0.04);
      matchedAny = true;
    } else if (key.includes('fixedhandling') || key === 'fixedcost') {
      fixedHandling = parseNumber(val, 150);
      matchedAny = true;
    } else if (key.includes('variablecost') || key.includes('variableperunit')) {
      variablePerUnit = parseNumber(val, 3.5);
      matchedAny = true;
    } else if (key.includes('containercost') || key === 'fclcost') {
      containerCost = parseNumber(val, 2800);
      matchedAny = true;
    } else if (key === 'capacity' || key === 'maxunits') {
      capacity = parseNumber(val, 1200);
      matchedAny = true;
    } else if (key.includes('distance')) {
      distanceKm = Math.max(1, parseNumber(val, 11000));
      matchedAny = true;
    } else if (key.includes('leadtime')) {
      leadTimeDays = Math.max(1, parseNumber(val, 35));
      matchedAny = true;
    }
  }

  // Fallback: if no Key: Value pairs matched, try CSV parser on extracted text
  if (!matchedAny) {
    const csvAttempt = parseCsvToScenario(text, fileName);
    if (csvAttempt.success) return csvAttempt;
    return {
      success: false,
      error: formatImportErrorWithExample(
        'Unrecognized PDF/OCR content. Could not find supported logistics fields.',
      ),
    };
  }

  const profiles: ShippingProfile[] = [];
  const profMode: ShippingProfile['mode'] =
    transportMode === 'air' ? 'air' : transportMode === 'land' ? 'road' : 'sea';

  if (containerCost !== undefined || capacity !== undefined) {
    profiles.push({
      id: `pdf_fcl_${Date.now()}`,
      name: 'Imported FCL Profile',
      type: 'fcl',
      mode: profMode,
      containerCost: Math.max(1, containerCost ?? 2800),
      capacity: Math.max(1, capacity ?? 1200),
      containerType: '20ft',
      distanceKm,
      leadTimeDays: leadTimeDays ?? 35,
      leadTimeVarianceDays: 6,
    } as FCLProfile);
  } else {
    profiles.push({
      id: `pdf_lcl_${Date.now()}`,
      name: 'Imported LCL Profile',
      type: 'lcl',
      mode: profMode,
      fixedHandling: Math.max(0, fixedHandling ?? 150),
      variablePerUnit: Math.max(0, variablePerUnit ?? 3.5),
      distanceKm,
      leadTimeDays: leadTimeDays ?? 40,
      leadTimeVarianceDays: 8,
    } as LCLProfile);
  }

  const scenario: Scenario = {
    id: `pdf_imported_${Date.now()}`,
    schemaVersion: 2,
    name: scenarioName,
    ...(transportMode ? { transportMode } : {}),
    product,
    profiles,
  };

  const validationErrors = validateScenario(scenario);
  if (validationErrors.length > 0) {
    return {
      success: false,
      error: formatImportErrorWithExample(`Scenario validation failed: ${validationErrors.join(' ')}`),
    };
  }

  return {
    success: true,
    scenario,
    importedItemsSummary: `Imported "${scenario.name}" from PDF.`,
  };
}

/**
 * Extracts text from a PDF using pdfjs-dist, falling back to Tesseract.js OCR
 * on rendered canvas pages when the PDF is scanned/image-only.
 */
export async function importPdfWithOcr(file: File): Promise<CsvImportResult> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      success: false,
      error: formatImportErrorWithExample('The PDF file exceeds the 10 MB import limit.'),
    };
  }

  try {
    const pdfjsLib = await import('pdfjs-dist');
    const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const maxPages = Math.min(pdf.numPages, 15);
    const extractedPages: string[] = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      let pageText = '';
      let lastY: number | null = null;
      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const y = Array.isArray(item.transform) ? Number(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
          pageText += '\n';
        }
        pageText += item.str;
        if (item.hasEOL) {
          pageText += '\n';
        } else if (item.str && !item.str.endsWith(' ')) {
          pageText += ' ';
        }
        if (y !== null) lastY = y;
      }
      if (pageText.trim()) extractedPages.push(pageText.trim());
    }

    let combinedText = extractedPages.join('\n').trim();

    // OCR fallback for scanned / image-based PDFs
    if (combinedText.replace(/\s+/g, '').length < 20) {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      try {
        const ocrPages: string[] = [];
        const ocrMaxPages = Math.min(pdf.numPages, 5);
        for (let pageNum = 1; pageNum <= ocrMaxPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const { data } = await worker.recognize(canvas);
          if (data?.text?.trim()) ocrPages.push(data.text.trim());
        }
        combinedText = ocrPages.join('\n').trim();
      } finally {
        await worker.terminate();
      }
    }

    return parseExtractedTextToScenario(combinedText, file.name);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process PDF/OCR file.';
    return {
      success: false,
      error: formatImportErrorWithExample(message),
    };
  }
}
