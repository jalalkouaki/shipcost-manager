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

export type TransportMode = 'land' | 'water' | 'air';

export interface Scenario {
  schemaVersion?: number;
  id: string;
  name: string;
  transportMode?: TransportMode;
  product: ProductBase;
  profiles: ShippingProfile[];
  sources?: AssumptionSource[];
  quoteHistory?: QuoteRecord[];
  auditLog?: AuditEntry[];
  tariffRules?: TariffRule[];
  shipmentEvents?: ShipmentEvent[];
  demurrageCases?: DemurrageEvidencePack[];
  complianceDocuments?: ComplianceDocument[];
  customsConfig?: CustomsConfig;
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
  version?: number;
  quoteGroupId?: string;
  parentQuoteId?: string;
  status?: 'active' | 'superseded';
  transportMode?: TransportMode;
  fxRateToBase?: number;
  fxBaseCurrency?: string;
  fxSnapshotAt?: string;
  fxSource?: string;
  convertedUnitPrice?: number;
}

export interface DemurrageMilestone {
  id: string;
  label: string;
  timestamp: string;
  location: string;
  source: string;
}

export interface DemurrageEvidenceItem {
  id: string;
  docType: 'bl_awb_cmr' | 'eir_gate_out' | 'customs_release' | 'terminal_notice' | 'carrier_correspondence' | 'other';
  reference: string;
  url?: string;
  notes: string;
  addedAt: string;
}

export interface DemurrageEvidencePack {
  id: string;
  transportMode: TransportMode;
  shipmentRef: string;
  equipmentOrWaybillRef: string;
  carrierOrTerminal: string;
  disputeReason: 'port_congestion' | 'customs_hold' | 'carrier_delay' | 'gate_closure' | 'blank_sailing' | 'force_majeure' | 'other';
  freeDays: number;
  dailyRate: number;
  arrivalDate: string;
  gateOutDate: string;
  claimedAmount: number;
  disputedAmount: number;
  status: 'draft' | 'submitted' | 'recovered' | 'closed';
  milestones: DemurrageMilestone[];
  evidenceItems: DemurrageEvidenceItem[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceDocument {
  id: string;
  name: string;
  category: 'transport' | 'customs' | 'origin' | 'safety' | 'commercial';
  transportMode: TransportMode | 'all';
  required: boolean;
  status: 'missing' | 'pending_review' | 'verified' | 'expired';
  referenceNumber: string;
  issuer: string;
  issuedAt?: string;
  expiresAt?: string;
  evidenceUrl?: string;
  fileChecksum?: string;
  verifiedBy?: string;
  notes: string;
}

export interface CustomsConfig {
  valuationIncoterm: 'EXW' | 'FOB' | 'CIF' | 'DDP';
  insurancePct: number;
  ftaProgram: 'none' | 'eu_ma' | 'afcfta' | 'usmca' | 'eu_uk' | 'custom';
  preferentialDutyRate: number;
  rvcActualPct: number;
  rvcThresholdPct: number;
  hasOriginProof: boolean;
  parafiscalRatePct: number;
  customsFlatFee: number;
  exciseRatePct: number;
  vatRatePct: number;
  vatRecoverable: boolean;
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
  language?: string;
}

export interface WaterModeInputs {
  freeDays: number;
  dailyDemurrageRate: number;
  arrivalDate: string;
  gateOutDate: string;
  lclRatePerWm: number;
  lclFixedFee: number;
  fclContainerCost: number;
  containerType: '20ft' | '40ft' | '40ft_hc';
  shipmentUnits: number;
  portPairId: string;
  customTransitDays: number;
  blankSailingProbPct: number;
  congestionBufferDays: number;
  bafCharge: number;
  cafPct: number;
  peakSeasonSurcharge: number;
  cfsCutoffHoursRemaining: number;
}

export interface AirModeInputs {
  cartonLengthCm: number;
  cartonWidthCm: number;
  cartonHeightCm: number;
  unitsPerCarton: number;
  isExpress: boolean;
  shipmentUnits: number;
  airRatePerKg: number;
  seaBenchmarkPerWm: number;
  uldType: 'LD3' | 'PMC' | 'PAG';
  cargoReadyHoursFromNow: number;
  cutoffHoursFromNow: number;
  handlingBufferHours: number;
  transitHours: number;
  customsHours: number;
  securityScreened: boolean;
  iataDgRequired: boolean;
  iataDgCertified: boolean;
  lithiumBatteryType: 'none' | 'pi965_bulk' | 'pi966_packed' | 'pi967_contained';
  perishableRequired: boolean;
  coldChainValidated: boolean;
  serviceType: 'belly' | 'freighter';
  flightsPerWeek: number;
  hubConnections: number;
  connectionMissProbPct: number;
  fuelSurchargePerKg: number;
  securitySurchargePerKg: number;
  awbFlatFee: number;
}

export interface LandModeInputs {
  truckConfig: '2axle_18t' | '3axle_26t' | '5axle_40t' | '6axle_44t';
  palletType: 'eur' | 'iso';
  palletCount: number;
  stackable: boolean;
  shipmentUnits: number;
  routeDistanceKm: number;
  avgSpeedKmh: number;
  numStops: number;
  dwellPerStopHours: number;
  borderCrossings: number;
  borderDwellHours: number;
  eldDailyDrivingLimitHours: number;
  directLinehaulCost: number;
  crossDockLinehaulCost: number;
  crossDockHubFee: number;
  palletUnitValue: number;
  palletLossPct: number;
  adrRequired: boolean;
  adrCertified: boolean;
  cabotageViolation: boolean;
  tempControlledRequired: boolean;
  atpValidated: boolean;
  roadRatePerKm: number;
  railRatePerKm: number;
  intermodalRatePerKm: number;
  railTerminalDwellHours: number;
  intermodalTerminalDwellHours: number;
  emptyRunningPct: number;
}
