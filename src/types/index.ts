export interface VolumeTier {
  minQty: number;
  unitCost: number;
}

export interface ProductBase {
  unitCost: number;
  dutyRate: number;
  annualDemand: number;
  holdingRate: number; // percentage, e.g. 20 for 20%
  safetyStock: number;
  weightKg?: number; // per unit weight in kg
  cbm?: number; // per unit volume in cubic meters
  priceBreaks?: VolumeTier[]; // Supplier quantity discounts
  demandCvPct?: number; // daily demand coefficient of variation, percentage
  hsCode?: string;
  countryOfOrigin?: string;
  importCountry?: string;
  importDate?: string;
  tariffVersion?: string;
  tariffSource?: string;
  cartonLengthCm?: number;
  cartonWidthCm?: number;
  cartonHeightCm?: number;
}

export interface SkuItem {
  id: string;
  name: string;
  unitCost: number;
  annualDemand: number;
  cbm: number; // m³ per unit
  weightKg: number; // kg per unit
  dutyRate: number;
}

export interface ShippingProfileBase {
  portDelayDays?: number;
  portDelayVarianceDays?: number;
  disruptionBufferDays?: number;
  mode?: 'sea' | 'road' | 'rail' | 'air';
  emissionsFactorKgPerTonneKm?: number;
  emissionsFactorSource?: string;
  emissionsMethodVersion?: string;
  volumeCapacityCbm?: number;
  maxPayloadKg?: number;
  containerLengthCm?: number;
  containerWidthCm?: number;
  containerHeightCm?: number;
  wmRatePerUnit?: number;
  accessorialCharges?: AdditionalCharge[];
}

export interface LCLProfile extends ShippingProfileBase {
  id: string;
  type: 'lcl';
  name: string;
  fixedHandling: number;
  variablePerUnit: number;
  leadTimeDays?: number;
  leadTimeVarianceDays?: number;
  distanceKm?: number;
}

export interface FCLProfile extends ShippingProfileBase {
  id: string;
  type: 'fcl';
  name: string;
  containerCost: number;
  capacity: number; // max units capacity
  containerType?: '20ft' | '40ft' | '40ft_hc';
  leadTimeDays?: number;
  leadTimeVarianceDays?: number;
  distanceKm?: number;
}

export type ShippingProfile = LCLProfile | FCLProfile;

export interface IncotermQuote {
  term: 'FOB' | 'CIF' | 'DDP';
  supplierQuotePerUnit: number;
  includesTariff: boolean;
  notes?: string;
}

export interface Scenario {
  schemaVersion?: number;
  id: string;
  name: string;
  product: ProductBase;
  profiles: ShippingProfile[];
  secondarySkus?: SkuItem[];
  incotermQuotes?: IncotermQuote[];
  sources?: AssumptionSource[];
  quoteHistory?: QuoteRecord[];
  auditLog?: AuditEntry[];
  tariffRules?: TariffRule[];
  shipmentEvents?: ShipmentEvent[];
}

export interface AdditionalCharge {
  id: string;
  name: string;
  amount: number;
  basis: 'per_shipment' | 'per_unit' | 'annual';
}

export interface TariffRule {
  id: string;
  hsCode: string;
  originCountry: string;
  importCountry: string;
  dutyRate: number;
  validFrom: string;
  validTo?: string;
  version: string;
  source: string;
}

export interface ShipmentEvent {
  id: string;
  shipmentId?: string;
  eventType: string;
  eventTime: string;
  location?: string;
  vessel?: string;
  voyage?: string;
  carrier?: string;
  source: string;
}

export interface AssumptionSource {
  id: string;
  title: string;
  url: string;
  notes: string;
  addedAt: string;
  assumption: AssumptionField;
}

export const ASSUMPTION_FIELDS = [
  'General',
  'Purchase cost',
  'Import duty',
  'Annual demand',
  'Holding rate',
  'Safety stock',
  'Freight rate',
  'Transit lead time',
  'Container capacity',
  'Supplier quote',
] as const;

export type AssumptionField = typeof ASSUMPTION_FIELDS[number];

export interface QuoteRecord {
  id: string;
  supplier: string;
  term: 'FOB' | 'CIF' | 'DDP';
  unitPrice: number;
  currency: string;
  deliveryPoint: string;
  includesDuty: boolean;
  validUntil: string;
  capturedAt: string;
  sourceUrl: string;
  notes: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  action: string;
  detail: string;
}

export interface CostCurvePoint {
  q: number;
  shippingCost: number;
  holdingCost: number;
  totalCost: number;
  purchaseCost: number;
  unitCostAtQ?: number;
  accessorialChargesCost: number;
}

export interface CarbonMetrics {
  co2PerShipmentKg: number;
  annualCo2MetricTons: number;
  emissionRating: 'A+' | 'A' | 'B' | 'C' | 'D' | 'E';
  factorKgPerTonneKm?: number;
  factorSource?: string;
  methodVersion?: string;
}

export interface StockoutMetrics {
  recommendedSafetyStock: number;
  stockoutProbabilityPct: number;
  simulatedFillRatePct: number;
  reorderPoint: number;
}

export interface OptimizationResult {
  profileId: string;
  optimalQ: number;
  minTotalCost: number;
  shippingCost: number;
  holdingCost: number;
  purchaseCost: number;
  effectiveUnitCostAtQ: number;

  // Derived KPIs
  shipmentsPerYear: number;
  avgInventoryValue: number;
  daysOfInventory: number;
  cashTiedUp: number;
  effectiveLandedCost: number;
  accessorialChargesCost: number;

  // ESG & Risk Metrics
  carbon?: CarbonMetrics;
  stockout?: StockoutMetrics;

  costCurve: CostCurvePoint[];
}

export interface AppSettings {
  currency: string;
  defaultHoldingRate: number;
}
