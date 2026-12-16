import { generateBrailleReport, type ScenarioReportData } from './braille.ts';
import { formatCurrency } from './format.ts';
import {
  buildModeComparisonRows,
  calculateAirAnalysis,
  calculateLandAnalysis,
  calculateWaterAnalysis,
  getDefaultAirInputs,
  getDefaultLandInputs,
  getDefaultWaterInputs,
} from './modeCalculations.ts';
import type { AirModeInputs, LandModeInputs, TransportMode, WaterModeInputs } from '../types';

export interface ExportContext {
  activeScenario: any;
  results: Record<string, any>;
  settings: { currency: string; language?: string };
  demandMultiplier: number;
  transportMode?: TransportMode;
  waterInputs?: WaterModeInputs;
  airInputs?: AirModeInputs;
  landInputs?: LandModeInputs;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
}

function downloadBlob(content: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 1. Excel (.xlsx) Export with multi-sheet enterprise model
 */
export async function exportToExcel({
  activeScenario,
  results,
  settings,
  transportMode,
  waterInputs,
  airInputs,
  landInputs,
}: ExportContext) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const safeName = sanitizeFilename(activeScenario.name);
  const activeMode: TransportMode = transportMode || activeScenario.transportMode || 'water';
  const wInputs = waterInputs || getDefaultWaterInputs(activeScenario);
  const aInputs = airInputs || getDefaultAirInputs(activeScenario);
  const lInputs = landInputs || getDefaultLandInputs(activeScenario);

  if (activeMode === 'air') {
    const airRes = calculateAirAnalysis(aInputs, activeScenario.product);
    const airRows = [
      { Metric: 'Compliance Gate', Value: airRes.compliance.isBlocked ? 'BLOCKED' : 'CLEARED', Detail: airRes.compliance.violations.join('; ') || 'All checks passed' },
      { Metric: 'Chargeable Weight (kg)', Value: Number(airRes.chargeable.chargeableWeightKg.toFixed(1)), Detail: `Divisor ÷${airRes.chargeable.divisor} (Actual ${airRes.chargeable.actualWeightKg.toFixed(1)} kg / Vol ${airRes.chargeable.volumetricWeightKg.toFixed(1)} kg)` },
      { Metric: 'Volumetric Penalty (kg)', Value: Number(airRes.chargeable.volumetricPenaltyKg.toFixed(1)), Detail: airRes.chargeable.densityAlert ? 'Volume makes air uneconomic, consider sea' : 'Density within air threshold' },
      { Metric: 'ULDs Required', Value: airRes.uld.uldsRequired, Detail: `${airRes.uld.uldLabel} (${airRes.uld.volumeUtilPct.toFixed(0)}% vol)` },
      { Metric: 'Cutoff Status', Value: airRes.uld.willMissCutoff ? 'WILL MISS CUTOFF' : 'ON TIME', Detail: `Door-to-door ${airRes.uld.doorToDoorHours} h` },
      { Metric: 'Flight Risk & Lead Time (Days)', Value: airRes.flightRisk.projectedLeadTimeDays, Detail: `Missed connection risk ${airRes.flightRisk.missedConnectionProbPct}%` },
      { Metric: `All-In Air Freight (${settings.currency})`, Value: Number(airRes.surcharges.totalAirShipping.toFixed(2)), Detail: `FSC + SSC + AWB stacked` },
      { Metric: `All-In Landed / kg (${settings.currency})`, Value: Number(airRes.surcharges.allInPerKgLandedCost.toFixed(2)), Detail: `Freight / chargeable kg: ${airRes.surcharges.freightPerChargeableKg.toFixed(2)}` },
    ];
    const wsAir = XLSX.utils.json_to_sheet(airRows);
    wsAir['!cols'] = [{ wch: 30 }, { wch: 22 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, wsAir, 'Air Mode Summary');
  } else if (activeMode === 'land') {
    const landRes = calculateLandAnalysis(lInputs, activeScenario.product);
    const landRows = [
      { Metric: 'Compliance Gate', Value: landRes.compliance.isBlocked ? 'BLOCKED' : 'CLEARED', Detail: landRes.compliance.violations.join('; ') || 'ADR, Cabotage & ATP passed' },
      { Metric: 'Vehicle & Load Validator', Value: landRes.loadValidator.isOverweight ? 'OVERWEIGHT' : 'OK', Detail: `${landRes.loadValidator.truckLabel} · LDM ${landRes.loadValidator.requiredLdm}/${landRes.loadValidator.maxLdm}m · Peak Axle ${landRes.loadValidator.estimatedPeakAxleKg} kg` },
      { Metric: 'ELD Route Feasibility', Value: landRes.routeFeasibility.eldViolated ? 'ELD VIOLATION' : 'SINGLE SHIFT OK', Detail: `Driving ${landRes.routeFeasibility.drivingHours}h · Total w/ rest ${landRes.routeFeasibility.totalTransitHours}h` },
      { Metric: 'Fulfillment Recommendation', Value: landRes.fulfillment.recommended, Detail: `Direct ${landRes.fulfillment.directTotal.toFixed(2)} vs Cross-Dock ${landRes.fulfillment.crossDockTotal.toFixed(2)} (Saves ${landRes.fulfillment.savings.toFixed(2)})` },
      { Metric: `Road Cost (${settings.currency})`, Value: Number(landRes.intermodal.roadCost.toFixed(2)), Detail: `${landRes.intermodal.roadHours}h · ${landRes.intermodal.roadCo2Kg} kg CO2e` },
      { Metric: `Rail Cost (${settings.currency})`, Value: Number(landRes.intermodal.railCost.toFixed(2)), Detail: `${landRes.intermodal.railHours}h · ${landRes.intermodal.railCo2Kg} kg CO2e` },
      { Metric: `Intermodal Cost (${settings.currency})`, Value: Number(landRes.intermodal.intermodalCost.toFixed(2)), Detail: `${landRes.intermodal.intermodalHours}h · ${landRes.intermodal.intermodalCo2Kg} kg CO2e` },
    ];
    const wsLand = XLSX.utils.json_to_sheet(landRows);
    wsLand['!cols'] = [{ wch: 30 }, { wch: 22 }, { wch: 58 }];
    XLSX.utils.book_append_sheet(wb, wsLand, 'Land Mode Summary');
  } else {
    const bestId = Object.entries(results).reduce((best, [id, res]: [string, any]) => {
      if (!best || res.minTotalCost < best.cost) {
        return { id, cost: res.minTotalCost };
      }
      return best;
    }, null as { id: string; cost: number } | null)?.id;

    // Sheet 1: Executive Logistics Summary (Water LCL/FCL)
    const summaryRows = activeScenario.profiles.map((p: any) => {
      const res = results[p.id];
      if (!res) return null;
      const isBest = p.id === bestId;

      return {
        'Profile Name': p.name,
        'Freight Mode': p.type.toUpperCase(),
        'Optimal Order Qty (Q)': res.optimalQ,
        [`Total Annual Cost (${settings.currency})`]: Number(res.minTotalCost.toFixed(2)),
        [`Freight Spend (${settings.currency})`]: Number(res.shippingCost.toFixed(2)),
        [`Holding Cost (${settings.currency})`]: Number(res.holdingCost.toFixed(2)),
        [`Annual Purchase + Duty (${settings.currency})`]: Number((res.purchaseCost || 0).toFixed(2)),
        [`Avg Inventory Value (${settings.currency})`]: Number(res.avgInventoryValue.toFixed(2)),
        [`Cash Tied Up (${settings.currency})`]: Number(res.cashTiedUp.toFixed(2)),
        'Days of Inventory (DOI)': Number(res.daysOfInventory.toFixed(1)),
        [`Landed Unit Cost (${settings.currency})`]: Number(res.effectiveLandedCost.toFixed(2)),
        'CO2 / Shipment (kg)': res.carbon?.co2PerShipmentKg || 0,
        'Annual CO2 (Tons)': res.carbon?.annualCo2MetricTons || 0,
        'ESG Rating': res.carbon?.emissionRating || 'B',
        'Stockout Risk (%)': res.stockout?.stockoutProbabilityPct || 0,
        'Rec. Safety Stock': res.stockout?.recommendedSafetyStock || 0,
        'Status': isBest ? 'RECOMMENDED' : 'Alternative',
      };
    }).filter(Boolean);

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [
      { wch: 20 }, { wch: 14 }, { wch: 22 }, { wch: 22 }, { wch: 20 },
      { wch: 20 }, { wch: 22 }, { wch: 20 }, { wch: 20 }, { wch: 20 },
      { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 18 }, { wch: 16 }
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Logistics Summary');
  }

  // Sheet 2: Scenario Parameters & SKU Footprint
  const product = activeScenario.product;
  const paramRows = [
    { 'Parameter': 'Scenario Name', 'Value': activeScenario.name, 'Unit': 'Text' },
    { 'Parameter': 'Active Transport Mode', 'Value': activeMode.toUpperCase(), 'Unit': 'Mode' },
    { 'Parameter': 'Export Timestamp', 'Value': new Date().toISOString(), 'Unit': 'ISO Date' },
    { 'Parameter': 'Target Currency', 'Value': settings.currency, 'Unit': 'Currency' },
    { 'Parameter': 'Product Unit Cost', 'Value': product.unitCost, 'Unit': settings.currency },
    { 'Parameter': 'Annual Demand', 'Value': product.annualDemand, 'Unit': 'Units / Year' },
    { 'Parameter': 'Import Duty / Tariff', 'Value': product.dutyRate || 0, 'Unit': '%' },
    { 'Parameter': 'Annual Holding Cost Rate', 'Value': product.holdingRate, 'Unit': '%' },
    { 'Parameter': 'Safety Stock Level', 'Value': product.safetyStock, 'Unit': 'Units' },
    { 'Parameter': 'Unit Weight', 'Value': product.weightKg || 2.0, 'Unit': 'kg' },
    { 'Parameter': 'Unit Volume (CBM)', 'Value': product.cbm || 0.04, 'Unit': 'm³' },
    { 'Parameter': 'Price Breaks Configured', 'Value': product.priceBreaks?.length || 0, 'Unit': 'Tiers' },
  ];
  const wsParams = XLSX.utils.json_to_sheet(paramRows);
  wsParams['!cols'] = [{ wch: 28 }, { wch: 24 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsParams, 'Scenario Parameters');

  // Sheet 3: Detailed Cost Curves (Water EOQ Range)
  const curveRows: any[] = [];
  if (activeMode === 'water') {
    activeScenario.profiles.forEach((p: any) => {
      const res = results[p.id];
      if (res?.costCurve) {
        res.costCurve.forEach((pt: any) => {
          curveRows.push({
            'Profile Name': p.name,
            'Order Quantity (Q)': pt.q,
            [`Total Cost (${settings.currency})`]: Number(pt.totalCost.toFixed(2)),
            [`Purchase + Duty (${settings.currency})`]: Number((pt.purchaseCost || 0).toFixed(2)),
            [`Shipping Cost (${settings.currency})`]: Number(pt.shippingCost.toFixed(2)),
            [`Holding Cost (${settings.currency})`]: Number(pt.holdingCost.toFixed(2)),
            'Is Optimal Q': pt.q === res.optimalQ ? 'YES' : 'NO',
          });
        });
      }
    });
  }

  if (curveRows.length > 0) {
    const wsCurves = XLSX.utils.json_to_sheet(curveRows);
    XLSX.utils.book_append_sheet(wb, wsCurves, 'Cost Curves Analysis');
  }

  // Sheet 4: Mode Comparison (Water / Air / Land)
  const modeRows = buildModeComparisonRows(activeScenario, wInputs, aInputs, lInputs).map(
    (row) => ({
      'Transport Mode': row.modeLabel,
      'Active Dashboard Mode': row.mode === activeMode ? 'ACTIVE' : 'Alternative',
      [`Est. Freight Cost (${settings.currency})`]: row.estimatedFreightCost,
      'Projected Lead Time (Days)': row.leadTimeDays,
      'CO2 / Shipment (kg)': row.co2Kg,
      'Status Flag': row.statusFlag,
      'Recommendation': row.recommendation,
    })
  );
  const wsModeComp = XLSX.utils.json_to_sheet(modeRows);
  wsModeComp['!cols'] = [
    { wch: 26 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 20 },
    { wch: 24 },
    { wch: 42 },
  ];
  XLSX.utils.book_append_sheet(wb, wsModeComp, 'Mode Comparison');

  XLSX.writeFile(wb, `shipcost_analysis_${safeName}.xlsx`);
}

/**
 * 2. Braille (.brf / .txt) Export using the active language's Braille standard
 */
export function exportToBraille({
  activeScenario,
  results,
  settings,
  transportMode,
  waterInputs,
  airInputs,
  landInputs,
}: ExportContext) {
  const safeName = sanitizeFilename(activeScenario.name);
  const activeMode: TransportMode = transportMode || activeScenario.transportMode || 'water';
  const lang = settings.language || 'en';

  const bestId = Object.entries(results).reduce((best, [id, res]: [string, any]) => {
    if (!best || res.minTotalCost < best.cost) {
      return { id, cost: res.minTotalCost };
    }
    return best;
  }, null as { id: string; cost: number } | null)?.id;

  let modeSummaryLines: string[] | undefined;
  if (activeMode === 'air') {
    const airRes = calculateAirAnalysis(airInputs || getDefaultAirInputs(activeScenario), activeScenario.product);
    modeSummaryLines = [
      `AIR MODE ANALYSIS:`,
      `- COMPLIANCE: ${airRes.compliance.isBlocked ? 'BLOCKED' : 'CLEARED'}`,
      `- CHARGEABLE WEIGHT: ${airRes.chargeable.chargeableWeightKg.toFixed(1)} KG`,
      `- ULDS REQUIRED: ${airRes.uld.uldsRequired} (${airRes.uld.willMissCutoff ? 'WILL MISS CUTOFF' : 'ON TIME'})`,
      `- ALL-IN AIR FREIGHT: ${airRes.surcharges.totalAirShipping.toFixed(2)} ${settings.currency}`,
      `- ALL-IN LANDED/KG: ${airRes.surcharges.allInPerKgLandedCost.toFixed(2)} ${settings.currency}/KG`,
    ];
  } else if (activeMode === 'land') {
    const landRes = calculateLandAnalysis(landInputs || getDefaultLandInputs(activeScenario), activeScenario.product);
    modeSummaryLines = [
      `LAND MODE ANALYSIS:`,
      `- COMPLIANCE: ${landRes.compliance.isBlocked ? 'BLOCKED' : 'CLEARED'}`,
      `- VEHICLE: ${landRes.loadValidator.truckLabel} (${landRes.loadValidator.isOverweight ? 'OVERWEIGHT' : 'OK'})`,
      `- ELD TRANSIT: ${landRes.routeFeasibility.totalTransitHours} H`,
      `- FULFILLMENT: ${landRes.fulfillment.recommended}`,
      `- CHEAPEST MODE: ${landRes.intermodal.cheapestOption}`,
    ];
  } else if (waterInputs) {
    const wRes = calculateWaterAnalysis(waterInputs, activeScenario.product);
    modeSummaryLines = undefined;
    void wRes;
  }

  const reportData: ScenarioReportData = {
    scenarioName: activeScenario.name,
    language: lang,
    transportMode: activeMode,
    product: {
      unitCost: activeScenario.product.unitCost,
      annualDemand: activeScenario.product.annualDemand,
      holdingRate: activeScenario.product.holdingRate,
      safetyStock: activeScenario.product.safetyStock,
      dutyRate: activeScenario.product.dutyRate,
    },
    profiles: activeScenario.profiles.map((p: any) => {
      const res = results[p.id] || {};
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        optimalQ: res.optimalQ || 0,
        minTotalCost: res.minTotalCost || 0,
        shippingCost: res.shippingCost || 0,
        holdingCost: res.holdingCost || 0,
        daysOfInventory: res.daysOfInventory || 0,
        cashTiedUp: res.cashTiedUp || 0,
        isBest: p.id === bestId,
      };
    }),
    modeSummaryLines,
    currency: settings.currency,
  };

  const brailleContent = generateBrailleReport(reportData);
  downloadBlob(brailleContent, `shipcost_braille_${lang}_${safeName}.brf`, 'text/plain;charset=utf-8;');
}

/**
 * 3. Executive Markdown Briefing (.md) Export
 */
export function exportToMarkdown({
  activeScenario,
  results,
  settings,
  transportMode,
  waterInputs,
  airInputs,
  landInputs,
}: ExportContext) {
  const safeName = sanitizeFilename(activeScenario.name);
  const activeMode: TransportMode = transportMode || activeScenario.transportMode || 'water';
  const wInputs = waterInputs || getDefaultWaterInputs(activeScenario);
  const aInputs = airInputs || getDefaultAirInputs(activeScenario);
  const lInputs = landInputs || getDefaultLandInputs(activeScenario);
  const modeComparison = buildModeComparisonRows(activeScenario, wInputs, aInputs, lInputs);
  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const bestProfile = activeScenario.profiles.reduce((best: any, p: any) => {
    const res = results[p.id];
    if (!res) return best;
    if (!best || res.minTotalCost < results[best.id]?.minTotalCost) return p;
    return best;
  }, null);

  const bestRes = bestProfile ? results[bestProfile.id] : null;

  let modeSectionLines: string[] = [];
  if (activeMode === 'air') {
    const airRes = calculateAirAnalysis(aInputs, activeScenario.product);
    modeSectionLines = [
      `## Air Freight Executive Summary`,
      `* **Compliance Gate:** ${airRes.compliance.isBlocked ? `BLOCKED (${airRes.compliance.violations.join(', ')})` : 'CLEARED'}`,
      `* **Chargeable Weight:** ${airRes.chargeable.chargeableWeightKg.toFixed(1)} kg (÷${airRes.chargeable.divisor}, volumetric penalty +${airRes.chargeable.volumetricPenaltyKg.toFixed(1)} kg)`,
      `* **ULD & Cutoff:** ${airRes.uld.uldsRequired}× ${airRes.uld.uldLabel} · ${airRes.uld.willMissCutoff ? 'WILL MISS CUTOFF' : 'Cutoff met'} (${airRes.uld.doorToDoorHours}h door-to-door)`,
      `* **Projected Lead Time:** ${airRes.flightRisk.projectedLeadTimeDays} days (missed-connection risk ${airRes.flightRisk.missedConnectionProbPct}%)`,
      `* **All-In Air Freight:** ${formatCurrency(airRes.surcharges.totalAirShipping, settings.currency)} (${formatCurrency(airRes.surcharges.allInPerKgLandedCost, settings.currency)}/kg landed)`,
    ];
  } else if (activeMode === 'land') {
    const landRes = calculateLandAnalysis(lInputs, activeScenario.product);
    modeSectionLines = [
      `## Land Freight Executive Summary`,
      `* **Compliance Gate:** ${landRes.compliance.isBlocked ? `BLOCKED (${landRes.compliance.violations.join(', ')})` : 'CLEARED'}`,
      `* **Load & Axle Validator:** ${landRes.loadValidator.truckLabel} · ${landRes.loadValidator.requiredLdm}/${landRes.loadValidator.maxLdm} LDM · ${landRes.loadValidator.isOverweight ? 'OVERWEIGHT' : 'Weight OK'}`,
      `* **ELD Route Feasibility:** ${landRes.routeFeasibility.drivingHours}h driving · ${landRes.routeFeasibility.totalTransitHours}h total (${landRes.routeFeasibility.eldViolated ? 'ELD VIOLATION' : 'Single shift OK'})`,
      `* **Fulfillment:** ${landRes.fulfillment.recommended} saves ${formatCurrency(landRes.fulfillment.savings, settings.currency)}`,
      `* **Lowest Cost Mode:** ${landRes.intermodal.cheapestOption} · **Lowest CO₂e:** ${landRes.intermodal.lowestCo2Option}`,
    ];
  } else {
    modeSectionLines = [
      `## Executive Recommendation (Water LCL/FCL)`,
      bestProfile && bestRes ? [
        `The optimization solver recommends **${bestProfile.name}** (${bestProfile.type.toUpperCase()} mode).`,
        ``,
        `* **Optimal Order Quantity (EOQ):** **${bestRes.optimalQ.toLocaleString()} units** per cycle`,
        `* **Minimized Total Annual Cost:** **${formatCurrency(bestRes.minTotalCost, settings.currency)}**`,
        `* **Annual Freight Spend:** ${formatCurrency(bestRes.shippingCost, settings.currency)}`,
        `* **Annual Inventory Holding Cost:** ${formatCurrency(bestRes.holdingCost, settings.currency)}`,
        `* **Working Capital Tied Up:** ${formatCurrency(bestRes.cashTiedUp, settings.currency)}`,
        `* **Days of Inventory (DOI):** **${bestRes.daysOfInventory.toFixed(1)} days**`,
        `* **Effective Landed Unit Cost:** **${formatCurrency(bestRes.effectiveLandedCost, settings.currency)}**`,
        `* **Scope 3 Carbon Footprint:** **${bestRes.carbon?.annualCo2MetricTons || 0} Metric Tons CO₂e/yr** (Rating: ${bestRes.carbon?.emissionRating || 'B'})`,
        `* **Recommended Safety Buffer:** **${bestRes.stockout?.recommendedSafetyStock || activeScenario.product.safetyStock} units** (Fill Rate: ${bestRes.stockout?.simulatedFillRatePct || 95}%)`,
      ].join('\n') : `No analysis results available.`,
      ``,
      `---`,
      ``,
      `## Comparative Logistics Evaluation`,
      ``,
      `| Profile | Mode | Optimal Q | Total Annual Cost | Freight Spend | Holding Cost | DOI | CO₂e / Yr | Stockout Risk | Status |`,
      `| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`,
      ...activeScenario.profiles.map((p: any) => {
        const res = results[p.id];
        if (!res) return '';
        const isBest = p.id === bestProfile?.id;
        return `| **${p.name}** | \`${p.type.toUpperCase()}\` | ${res.optimalQ.toLocaleString()} | **${formatCurrency(res.minTotalCost, settings.currency)}** | ${formatCurrency(res.shippingCost, settings.currency)} | ${formatCurrency(res.holdingCost, settings.currency)} | ${res.daysOfInventory.toFixed(1)}d | ${res.carbon?.annualCo2MetricTons || 0}T | ${res.stockout?.stockoutProbabilityPct || 0}% | ${isBest ? '**Recommended**' : 'Alternative'} |`;
      }).filter(Boolean),
    ];
  }

  const md = [
    `# 🚢 ShipCost Optimizer, Executive Logistics Briefing`,
    ``,
    `**Scenario:** ${activeScenario.name}  `,
    `**Active Transport Mode:** ${activeMode.toUpperCase()}  `,
    `**Date Generated:** ${dateStr}  `,
    `**Target Currency:** ${settings.currency}  `,
    ``,
    `---`,
    ``,
    ...modeSectionLines,
    ``,
    `---`,
    ``,
    `## Mode Comparison (Water vs Air vs Land)`,
    ``,
    `| Transport Mode | Active | Est. Freight Cost | Lead Time | CO₂e / Shipment | Status | Recommendation |`,
    `| :--- | :---: | :---: | :---: | :---: | :--- | :--- |`,
    ...modeComparison.map(
      (row) =>
        `| **${row.modeLabel}** | ${row.mode === activeMode ? 'YES' : 'NO'} | ${formatCurrency(row.estimatedFreightCost, settings.currency)} | ${row.leadTimeDays}d | ${row.co2Kg} kg | \`${row.statusFlag}\` | ${row.recommendation} |`
    ),
    ``,
    `---`,
    ``,
    `## SKU Baseline & Assumptions`,
    ``,
    `- **Annual Product Demand:** ${activeScenario.product.annualDemand.toLocaleString()} units / year`,
    `- **Base Unit Purchase Cost:** ${formatCurrency(activeScenario.product.unitCost, settings.currency)}`,
    `- **Import Tariff / Duty Rate:** ${(activeScenario.product.dutyRate || 0).toFixed(1)}%`,
    `- **Annual Holding Rate:** ${activeScenario.product.holdingRate.toFixed(1)}% / year`,
    `- **Safety Stock Buffer:** ${activeScenario.product.safetyStock.toLocaleString()} units`,
    `- **Weight per Unit:** ${activeScenario.product.weightKg || 2.0} kg`,
    ``,
    `---`,
    `*Report generated by ShipCost Optimizer.*`,
  ].join('\n');

  downloadBlob(md, `shipcost_executive_brief_${safeName}.md`, 'text/markdown;charset=utf-8;');
}

/**
 * 4. Raw JSON Dataset (.json) Export
 */
export function exportToJSON({
  activeScenario,
  results,
  settings,
  transportMode,
  waterInputs,
  airInputs,
  landInputs,
}: ExportContext) {
  const safeName = sanitizeFilename(activeScenario.name);
  const activeMode: TransportMode = transportMode || activeScenario.transportMode || 'water';
  const wInputs = waterInputs || getDefaultWaterInputs(activeScenario);
  const aInputs = airInputs || getDefaultAirInputs(activeScenario);
  const lInputs = landInputs || getDefaultLandInputs(activeScenario);
  const activeModeAnalysis =
    activeMode === 'air'
      ? calculateAirAnalysis(aInputs, activeScenario.product)
      : activeMode === 'land'
      ? calculateLandAnalysis(lInputs, activeScenario.product)
      : calculateWaterAnalysis(wInputs, activeScenario.product);
  const payload = {
    exportedAt: new Date().toISOString(),
    generator: 'ShipCost Optimizer Enterprise',
    version: '2.1.0',
    transportMode: activeMode,
    activeModeAnalysis,
    modeComparison: buildModeComparisonRows(activeScenario, wInputs, aInputs, lInputs),
    settings,
    scenario: { ...activeScenario, transportMode: activeMode },
    analysisResults: activeMode === 'water' ? results : {},
  };

  const jsonStr = JSON.stringify(payload, null, 2);
  downloadBlob(jsonStr, `shipcost_dataset_${safeName}.json`, 'application/json;charset=utf-8;');
}

/**
 * 5. CSV Spreadsheet (.csv) Export
 */
export function serializeScenarioCsv({ activeScenario, results, settings, transportMode }: ExportContext): string {
  const p = activeScenario.product;
  const currency = settings?.currency || 'MAD';
  const activeMode: TransportMode = transportMode || activeScenario.transportMode || 'water';

  const sections: string[] = [];

  // Section 1: Scenario & Product Configuration
  sections.push('# SHIPCOST SCENARIO CONFIGURATION');
  sections.push('Parameter,Value');
  sections.push(`Scenario Name,${csvTextCell(activeScenario.name)}`);
  sections.push(`Transport Mode,${csvTextCell(activeMode)}`);
  sections.push(`Scenario Schema Version,${activeScenario.schemaVersion || 2}`);
  sections.push(`Currency,${csvTextCell(currency)}`);
  sections.push(`Base Unit Cost,${p.unitCost}`);
  sections.push(`Annual Demand,${p.annualDemand}`);
  sections.push(`Import Tariff Rate,${p.dutyRate || 0}`);
  sections.push(`Annual Holding Rate,${p.holdingRate || 20}`);
  sections.push(`Safety Stock,${p.safetyStock || 0}`);
  sections.push(`Weight Kg,${p.weightKg || 2.0}`);
  sections.push(`CBM,${p.cbm || 0.04}`);
  sections.push(`Demand CV Pct,${p.demandCvPct ?? 20}`);
  sections.push(`Price Breaks JSON,${csvTextCell(JSON.stringify(p.priceBreaks || []))}`);
  sections.push(`Assumption Sources JSON,${csvTextCell(JSON.stringify(activeScenario.sources || []))}`);
  sections.push(`Quote History JSON,${csvTextCell(JSON.stringify(activeScenario.quoteHistory || []))}`);
  sections.push(`Audit Log JSON,${csvTextCell(JSON.stringify(activeScenario.auditLog || []))}`);
  sections.push(`Technical Logistics JSON,${csvTextCell(JSON.stringify({ product: { hsCode: p.hsCode, countryOfOrigin: p.countryOfOrigin, importCountry: p.importCountry, importDate: p.importDate, tariffVersion: p.tariffVersion, tariffSource: p.tariffSource, cartonLengthCm: p.cartonLengthCm, cartonWidthCm: p.cartonWidthCm, cartonHeightCm: p.cartonHeightCm }, profiles: activeScenario.profiles, tariffRules: activeScenario.tariffRules || [], shipmentEvents: activeScenario.shipmentEvents || [] }))}`);
  sections.push(`Demurrage Cases JSON,${csvTextCell(JSON.stringify(activeScenario.demurrageCases || []))}`);
  sections.push(`Compliance Documents JSON,${csvTextCell(JSON.stringify(activeScenario.complianceDocuments || []))}`);
  sections.push(`Customs Config JSON,${csvTextCell(JSON.stringify(activeScenario.customsConfig || null))}`);

  // Section 2: Shipping Profiles
  sections.push('');
  sections.push('# SHIPPING PROFILES');
  sections.push('Profile Name,Type,Mode,Fixed Handling,Variable Cost,Container Cost,Capacity,Distance Km,Lead Time Days,Lead Time Variance');
  activeScenario.profiles.forEach((prof: any) => {
    const isFcl = prof.type === 'fcl';
    const profileMode = prof.mode || (activeMode === 'air' ? 'air' : activeMode === 'land' ? 'road' : 'sea');
    sections.push([
      csvTextCell(prof.name),
      csvTextCell(prof.type),
      csvTextCell(profileMode),
      isFcl ? 0 : (prof.fixedHandling || 0),
      isFcl ? 0 : (prof.variablePerUnit || 0),
      isFcl ? (prof.containerCost || 0) : 0,
      isFcl ? (prof.capacity || 0) : 0,
      prof.distanceKm || 11000,
      prof.leadTimeDays || (isFcl ? 35 : 42),
      prof.leadTimeVarianceDays || (isFcl ? 6 : 8),
    ].join(','));
  });

  // Section 3: Optimization Results Summary
  sections.push('');
  sections.push('# OPTIMIZATION RESULTS SUMMARY');
  sections.push([
    'Profile Name',
    'Optimal Order Quantity',
    'Total Annual Cost',
    'Annual Freight Cost',
    'Annual Holding Cost',
    'Annual Purchase + Duty',
    'Average Inventory Value',
    'Cash Tied Up',
    'Days of Inventory',
    'Landed Unit Cost',
    'Annual CO2 Tons',
    'Stockout Risk Pct'
  ].join(','));

  activeScenario.profiles.forEach((prof: any) => {
    const res = results[prof.id];
    if (!res) return;
    sections.push([
      csvTextCell(prof.name),
      res.optimalQ,
      res.minTotalCost.toFixed(2),
      res.shippingCost.toFixed(2),
      res.holdingCost.toFixed(2),
      (res.purchaseCost || 0).toFixed(2),
      res.avgInventoryValue.toFixed(2),
      res.cashTiedUp.toFixed(2),
      res.daysOfInventory.toFixed(2),
      res.effectiveLandedCost.toFixed(2),
      res.carbon?.annualCo2MetricTons || 0,
      res.stockout?.stockoutProbabilityPct || 0
    ].join(','));
  });

  return sections.join('\n');
}

function hasFormulaLeadingPrefix(text: string): boolean {
  let i = 0;
  while (i < text.length && text.charCodeAt(i) <= 0x20) {
    i++;
  }
  const ch = text[i];
  return ch === '=' || ch === '+' || ch === '-' || ch === '@';
}

/** Quote CSV text and neutralize formula-leading content for spreadsheet apps. */
function csvTextCell(value: unknown): string {
  const text = String(value ?? '');
  const safeText = hasFormulaLeadingPrefix(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function exportToCSV(context: ExportContext) {
  const csvContent = serializeScenarioCsv(context);
  const safeName = sanitizeFilename(context.activeScenario.name);
  downloadBlob(csvContent, `shipcost_summary_${safeName}.csv`, 'text/csv;charset=utf-8;');
}

/**
 * 6. Print to PDF
 */
export function exportToPDF() {
  window.print();
}
