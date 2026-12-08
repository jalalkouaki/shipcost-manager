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

export interface LCLProfile {
  id: string;
  type: 'lcl';
  name: string;
  fixedHandling: number;
  variablePerUnit: number;
  leadTimeDays?: number;
  leadTimeVarianceDays?: number;
  distanceKm?: number;
}

export interface FCLProfile {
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
}

export interface AssumptionSource {
  id: string;
  title: string;
  url: string;
  notes: string;
  addedAt: string;
}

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
}

export interface CarbonMetrics {
  co2PerShipmentKg: number;
  annualCo2MetricTons: number;
  emissionRating: 'A+' | 'A' | 'B' | 'C' | 'D' | 'E';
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

  // ESG & Risk Metrics
  carbon?: CarbonMetrics;
  stockout?: StockoutMetrics;

  costCurve: CostCurvePoint[];
}

export interface AppSettings {
  currency: string;
  defaultHoldingRate: number;
}
