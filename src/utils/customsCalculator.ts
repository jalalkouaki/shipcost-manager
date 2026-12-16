import type { CustomsConfig, ProductBase, TariffRule, TransportMode } from '../types/index.ts';
import { findApplicableTariff } from './technicalLogistics.ts';

export interface FtaPreset {
  id: CustomsConfig['ftaProgram'];
  label: string;
  defaultRvcThresholdPct: number;
  defaultPreferentialRatePct: number;
  originProofName: string;
}

export const FTA_PRESETS: FtaPreset[] = [
  { id: 'none', label: 'Standard MFN (No FTA)', defaultRvcThresholdPct: 0, defaultPreferentialRatePct: 0, originProofName: 'Non-Preferential Certificate of Origin' },
  { id: 'eu_ma', label: 'EU–Morocco Association (EUR.1)', defaultRvcThresholdPct: 40, defaultPreferentialRatePct: 0, originProofName: 'EUR.1 Movement Certificate / Invoice Declaration' },
  { id: 'afcfta', label: 'AfCFTA Preferential', defaultRvcThresholdPct: 40, defaultPreferentialRatePct: 0, originProofName: 'AfCFTA Certificate of Origin' },
  { id: 'usmca', label: 'USMCA / T-MEC', defaultRvcThresholdPct: 60, defaultPreferentialRatePct: 0, originProofName: 'USMCA Certification of Origin' },
  { id: 'eu_uk', label: 'EU–UK TCA', defaultRvcThresholdPct: 50, defaultPreferentialRatePct: 0, originProofName: 'Statement on Origin' },
  { id: 'custom', label: 'Custom Bilateral FTA', defaultRvcThresholdPct: 40, defaultPreferentialRatePct: 0, originProofName: 'Preferential Origin Certificate' },
];

export function getDefaultCustomsConfig(): CustomsConfig {
  return {
    valuationIncoterm: 'CIF',
    insurancePct: 0.5,
    ftaProgram: 'none',
    preferentialDutyRate: 0,
    rvcActualPct: 45,
    rvcThresholdPct: 40,
    hasOriginProof: false,
    parafiscalRatePct: 0.25,
    customsFlatFee: 0,
    exciseRatePct: 0,
    vatRatePct: 20,
    vatRecoverable: true,
  };
}

export interface CustomsBreakdown {
  matchedTariffRule?: TariffRule;
  mfnDutyRatePct: number;
  effectiveDutyRatePct: number;
  originQualified: boolean;
  originDisqualificationReasons: string[];
  goodsValuePerUnit: number;
  freightPerUnit: number;
  insurancePerUnit: number;
  customsValuePerUnit: number;
  dutyPerUnit: number;
  parafiscalPerUnit: number;
  excisePerUnit: number;
  vatBasePerUnit: number;
  vatPerUnit: number;
  nonRecoverableTaxPerUnit: number;
  totalCustomsAndTaxPerUnit: number;
  dutySavingsPerUnit: number;
  shipmentUnits: number;
  annualDemand: number;
  totalDutyShipment: number;
  totalTaxShipment: number;
  totalNonRecoverableAnnual: number;
  totalCashOutlayAnnual: number;
  annualDutySavings: number;
}

export function calculateCustomsBreakdown(params: {
  product: ProductBase;
  tariffRules?: TariffRule[];
  config: CustomsConfig;
  shipmentUnits: number;
  freightPerShipment: number;
  transportMode: TransportMode;
}): CustomsBreakdown {
  const { product, tariffRules = [], config, shipmentUnits, freightPerShipment } = params;
  const safeUnits = Math.max(1, Math.round(shipmentUnits || 1));
  const annualDemand = Math.max(0, product.annualDemand || 0);
  const goodsValuePerUnit = Math.max(0, product.unitCost || 0);

  const matchedTariffRule = findApplicableTariff(product, tariffRules);
  const mfnDutyRatePct = matchedTariffRule ? matchedTariffRule.dutyRate : Math.max(0, product.dutyRate || 0);

  const originDisqualificationReasons: string[] = [];
  if (config.ftaProgram !== 'none') {
    if (config.rvcActualPct < config.rvcThresholdPct) {
      originDisqualificationReasons.push('rvc_below_threshold');
    }
    if (!config.hasOriginProof) {
      originDisqualificationReasons.push('missing_origin_proof');
    }
  }
  const originQualified = config.ftaProgram !== 'none' && originDisqualificationReasons.length === 0;
  const effectiveDutyRatePct = originQualified ? Math.max(0, config.preferentialDutyRate) : mfnDutyRatePct;

  const rawFreightPerUnit = Math.max(0, freightPerShipment) / safeUnits;
  const insurancePerUnit =
    config.valuationIncoterm === 'CIF' || config.valuationIncoterm === 'DDP'
      ? 0
      : (goodsValuePerUnit + rawFreightPerUnit) * (Math.max(0, config.insurancePct) / 100);
  const freightPerUnit =
    config.valuationIncoterm === 'CIF' || config.valuationIncoterm === 'DDP' ? 0 : rawFreightPerUnit;

  const customsValuePerUnit = goodsValuePerUnit + freightPerUnit + insurancePerUnit;
  const dutyPerUnit = customsValuePerUnit * (effectiveDutyRatePct / 100);
  const mfnDutyPerUnit = customsValuePerUnit * (mfnDutyRatePct / 100);
  const dutySavingsPerUnit = Math.max(0, mfnDutyPerUnit - dutyPerUnit);

  const parafiscalPerUnit =
    customsValuePerUnit * (Math.max(0, config.parafiscalRatePct) / 100) +
    Math.max(0, config.customsFlatFee) / safeUnits;
  const excisePerUnit = (customsValuePerUnit + dutyPerUnit) * (Math.max(0, config.exciseRatePct) / 100);

  const vatBasePerUnit = customsValuePerUnit + dutyPerUnit + parafiscalPerUnit + excisePerUnit;
  const vatPerUnit = vatBasePerUnit * (Math.max(0, config.vatRatePct) / 100);

  const nonRecoverableTaxPerUnit =
    dutyPerUnit + parafiscalPerUnit + excisePerUnit + (config.vatRecoverable ? 0 : vatPerUnit);
  const totalCustomsAndTaxPerUnit = dutyPerUnit + parafiscalPerUnit + excisePerUnit + vatPerUnit;

  return {
    matchedTariffRule,
    mfnDutyRatePct,
    effectiveDutyRatePct,
    originQualified,
    originDisqualificationReasons,
    goodsValuePerUnit,
    freightPerUnit,
    insurancePerUnit,
    customsValuePerUnit,
    dutyPerUnit,
    parafiscalPerUnit,
    excisePerUnit,
    vatBasePerUnit,
    vatPerUnit,
    nonRecoverableTaxPerUnit,
    totalCustomsAndTaxPerUnit,
    dutySavingsPerUnit,
    shipmentUnits: safeUnits,
    annualDemand,
    totalDutyShipment: dutyPerUnit * safeUnits,
    totalTaxShipment: totalCustomsAndTaxPerUnit * safeUnits,
    totalNonRecoverableAnnual: nonRecoverableTaxPerUnit * annualDemand,
    totalCashOutlayAnnual: totalCustomsAndTaxPerUnit * annualDemand,
    annualDutySavings: dutySavingsPerUnit * annualDemand,
  };
}
