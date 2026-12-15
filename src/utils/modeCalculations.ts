import type {
  AirModeInputs,
  LandModeInputs,
  ProductBase,
  Scenario,
  TransportMode,
  WaterModeInputs,
} from '../types';

export const SOLAS_VGM_LIMIT_KG = 30_480;

export interface PortPairPreset {
  id: string;
  label: string;
  origin: string;
  destination: string;
  baseTransitDays: number;
  defaultBlankSailingProbPct: number;
  defaultCongestionDays: number;
  distanceKm: number;
}

export const WATER_PORT_PAIRS: PortPairPreset[] = [
  {
    id: 'sha-cas',
    label: 'Shanghai (CNSHA) → Casablanca (MACAS)',
    origin: 'CNSHA',
    destination: 'MACAS',
    baseTransitDays: 34,
    defaultBlankSailingProbPct: 14,
    defaultCongestionDays: 3,
    distanceKm: 17500,
  },
  {
    id: 'ngb-rtm',
    label: 'Ningbo (CNNGB) → Rotterdam (NLRTM)',
    origin: 'CNNGB',
    destination: 'NLRTM',
    baseTransitDays: 31,
    defaultBlankSailingProbPct: 12,
    defaultCongestionDays: 2.5,
    distanceKm: 19400,
  },
  {
    id: 'szx-lax',
    label: 'Shenzhen (CNSZX) → Los Angeles (USLAX)',
    origin: 'CNSZX',
    destination: 'USLAX',
    baseTransitDays: 16,
    defaultBlankSailingProbPct: 18,
    defaultCongestionDays: 4,
    distanceKm: 11600,
  },
  {
    id: 'bom-tng',
    label: 'Mumbai (INNSA) → Tangier Med (MAPTM)',
    origin: 'INNSA',
    destination: 'MAPTM',
    baseTransitDays: 21,
    defaultBlankSailingProbPct: 10,
    defaultCongestionDays: 2,
    distanceKm: 10800,
  },
  {
    id: 'custom',
    label: 'Custom Port Pair',
    origin: 'ORIG',
    destination: 'DEST',
    baseTransitDays: 28,
    defaultBlankSailingProbPct: 10,
    defaultCongestionDays: 2,
    distanceKm: 11000,
  },
];

export const CONTAINER_SPECS: Record<
  WaterModeInputs['containerType'],
  { label: string; cbm: number; maxPayloadKg: number; tareKg: number }
> = {
  '20ft': { label: '20ft Standard', cbm: 33.2, maxPayloadKg: 28_200, tareKg: 2_200 },
  '40ft': { label: '40ft Standard', cbm: 67.7, maxPayloadKg: 28_800, tareKg: 3_750 },
  '40ft_hc': { label: '40ft High Cube', cbm: 76.3, maxPayloadKg: 28_600, tareKg: 3_900 },
};

export const ULD_SPECS: Record<
  AirModeInputs['uldType'],
  { label: string; maxCbm: number; maxKg: number }
> = {
  LD3: { label: 'LD3 (AKE) Container', maxCbm: 4.5, maxKg: 1_588 },
  PMC: { label: 'PMC Pallet (96×125")', maxCbm: 11.5, maxKg: 4_626 },
  PAG: { label: 'PAG Pallet (88×125")', maxCbm: 10.6, maxKg: 4_626 },
};

export const TRUCK_SPECS: Record<
  LandModeInputs['truckConfig'],
  { label: string; maxPayloadKg: number; maxLdm: number; axles: number; maxAxleKg: number }
> = {
  '2axle_18t': { label: '2-Axle Rigid (18t GVW)', maxPayloadKg: 9_500, maxLdm: 7.2, axles: 2, maxAxleKg: 10_000 },
  '3axle_26t': { label: '3-Axle Rigid (26t GVW)', maxPayloadKg: 15_500, maxLdm: 8.2, axles: 3, maxAxleKg: 10_000 },
  '5axle_40t': { label: '5-Axle Semi (40t GVW)', maxPayloadKg: 24_000, maxLdm: 13.6, axles: 5, maxAxleKg: 10_000 },
  '6axle_44t': { label: '6-Axle Heavy (44t GVW)', maxPayloadKg: 28_000, maxLdm: 13.6, axles: 6, maxAxleKg: 10_000 },
};

export function getDefaultWaterInputs(scenario?: Scenario): WaterModeInputs {
  const today = new Date();
  const arrival = new Date(today.getTime() - 4 * 86_400_000).toISOString().slice(0, 10);
  const gateOut = today.toISOString().slice(0, 10);
  const fclProf = scenario?.profiles.find((p) => p.type === 'fcl');
  const lclProf = scenario?.profiles.find((p) => p.type === 'lcl');
  return {
    freeDays: 5,
    dailyDemurrageRate: 120,
    arrivalDate: arrival,
    gateOutDate: gateOut,
    lclRatePerWm: lclProf?.wmRatePerUnit || 95,
    lclFixedFee: lclProf?.type === 'lcl' ? lclProf.fixedHandling || 150 : 150,
    fclContainerCost: fclProf?.type === 'fcl' ? fclProf.containerCost || 2800 : 2800,
    containerType: fclProf?.type === 'fcl' && fclProf.containerType ? fclProf.containerType : '20ft',
    shipmentUnits: Math.max(100, Math.min(1200, Math.round((scenario?.product.annualDemand || 5000) / 6))),
    portPairId: 'sha-cas',
    customTransitDays: 28,
    blankSailingProbPct: 14,
    congestionBufferDays: 3,
    bafCharge: 240,
    cafPct: 4.5,
    peakSeasonSurcharge: 350,
    cfsCutoffHoursRemaining: 18,
  };
}

export function getDefaultAirInputs(scenario?: Scenario): AirModeInputs {
  const p = scenario?.product;
  return {
    cartonLengthCm: p?.cartonLengthCm || 50,
    cartonWidthCm: p?.cartonWidthCm || 40,
    cartonHeightCm: p?.cartonHeightCm || 35,
    unitsPerCarton: 10,
    isExpress: false,
    shipmentUnits: Math.max(50, Math.min(500, Math.round((p?.annualDemand || 3000) / 12))),
    airRatePerKg: 4.8,
    seaBenchmarkPerWm: 110,
    uldType: 'LD3',
    cargoReadyHoursFromNow: 4,
    cutoffHoursFromNow: 8,
    handlingBufferHours: 3,
    transitHours: 18,
    customsHours: 10,
    securityScreened: true,
    iataDgRequired: false,
    iataDgCertified: false,
    lithiumBatteryType: 'none',
    perishableRequired: false,
    coldChainValidated: true,
    serviceType: 'belly',
    flightsPerWeek: 4,
    hubConnections: 1,
    connectionMissProbPct: 12,
    fuelSurchargePerKg: 0.95,
    securitySurchargePerKg: 0.25,
    awbFlatFee: 85,
  };
}

export function getDefaultLandInputs(scenario?: Scenario): LandModeInputs {
  const p = scenario?.product;
  return {
    truckConfig: '5axle_40t',
    palletType: 'eur',
    palletCount: 18,
    stackable: false,
    shipmentUnits: Math.max(100, Math.min(2000, Math.round((p?.annualDemand || 6000) / 8))),
    routeDistanceKm: 950,
    avgSpeedKmh: 72,
    numStops: 2,
    dwellPerStopHours: 1.5,
    borderCrossings: 1,
    borderDwellHours: 3,
    eldDailyDrivingLimitHours: 9,
    directLinehaulCost: 1850,
    crossDockLinehaulCost: 1420,
    crossDockHubFee: 320,
    palletUnitValue: 18,
    palletLossPct: 6,
    adrRequired: false,
    adrCertified: false,
    cabotageViolation: false,
    tempControlledRequired: false,
    atpValidated: true,
    roadRatePerKm: 1.85,
    railRatePerKm: 1.15,
    intermodalRatePerKm: 1.35,
    railTerminalDwellHours: 14,
    intermodalTerminalDwellHours: 8,
    emptyRunningPct: 22,
  };
}

function resolveUnitMetrics(product: ProductBase) {
  const unitWeightKg = product.weightKg && product.weightKg > 0 ? product.weightKg : 2;
  const unitCbm =
    product.cartonLengthCm && product.cartonWidthCm && product.cartonHeightCm
      ? (product.cartonLengthCm * product.cartonWidthCm * product.cartonHeightCm) / 1_000_000
      : product.cbm && product.cbm > 0
      ? product.cbm
      : 0.04;
  return { unitWeightKg, unitCbm };
}

export interface WaterAnalysis {
  demurrage: {
    elapsedDays: number;
    remainingFreeDays: number;
    billableDays: number;
    projectedCharge: number;
    status: 'ok' | 'expiring' | 'exceeded';
  };
  breakEven: {
    wmPerUnit: number;
    currentWmTons: number;
    breakEvenWmTons: number;
    crossoverUnits: number;
    currentLclCost: number;
    currentFclCost: number;
    winner: 'LCL' | 'FCL';
    savings: number;
  };
  vgm: {
    cargoWeightKg: number;
    tareWeightKg: number;
    vgmKg: number;
    volumeUtilPct: number;
    weightUtilPct: number;
    isOverweight: boolean;
    excessKg: number;
    limitingFactor: 'weight' | 'volume' | 'balanced';
  };
  portDisruption: {
    portPairLabel: string;
    baseTransitDays: number;
    blankSailingDelayDays: number;
    totalDisruptionBufferDays: number;
    effectiveTransitDays: number;
  };
  surcharges: {
    baseFreight: number;
    cafAmount: number;
    totalSurcharges: number;
    allInOceanCost: number;
    cfsStatus: 'ok' | 'urgent' | 'missed';
    cfsLeadTimePenaltyDays: number;
  };
}

export function calculateWaterAnalysis(inputs: WaterModeInputs, product: ProductBase): WaterAnalysis {
  const { unitWeightKg, unitCbm } = resolveUnitMetrics(product);

  // 1. Demurrage & Detention clock
  const arrivalMs = Date.parse(inputs.arrivalDate);
  const gateOutMs = Date.parse(inputs.gateOutDate);
  const elapsedDays =
    Number.isFinite(arrivalMs) && Number.isFinite(gateOutMs)
      ? Math.max(0, (gateOutMs - arrivalMs) / 86_400_000)
      : 0;
  const remainingFreeDays = Math.max(0, inputs.freeDays - elapsedDays);
  const billableDays = Math.max(0, elapsedDays - inputs.freeDays);
  const projectedCharge = billableDays * inputs.dailyDemurrageRate;
  const ddStatus: WaterAnalysis['demurrage']['status'] =
    billableDays > 0 ? 'exceeded' : remainingFreeDays <= 2 ? 'expiring' : 'ok';

  // 2. LCL vs FCL break-even using W/M revenue ton = max(CBM, tonnes/1.0)
  const wmPerUnit = Math.max(unitCbm, unitWeightKg / 1000);
  const currentWmTons = inputs.shipmentUnits * wmPerUnit;
  const lclRate = Math.max(0.01, inputs.lclRatePerWm);
  const breakEvenWmTons = Math.max(0, (inputs.fclContainerCost - inputs.lclFixedFee) / lclRate);
  const crossoverUnits = wmPerUnit > 0 ? Math.ceil(breakEvenWmTons / wmPerUnit) : 0;
  const currentLclCost = inputs.lclFixedFee + currentWmTons * inputs.lclRatePerWm;
  const currentFclCost = inputs.fclContainerCost;
  const winner: 'LCL' | 'FCL' = currentLclCost <= currentFclCost ? 'LCL' : 'FCL';
  const savings = Math.abs(currentLclCost - currentFclCost);

  // 3. Container utilization + SOLAS VGM check
  const spec = CONTAINER_SPECS[inputs.containerType];
  const cargoWeightKg = inputs.shipmentUnits * unitWeightKg;
  const vgmKg = cargoWeightKg + spec.tareKg;
  const volumeUtilPct = (inputs.shipmentUnits * unitCbm / spec.cbm) * 100;
  const weightUtilPct = (cargoWeightKg / spec.maxPayloadKg) * 100;
  const isOverweight = vgmKg > SOLAS_VGM_LIMIT_KG || cargoWeightKg > spec.maxPayloadKg;
  const excessKg = Math.max(0, vgmKg - SOLAS_VGM_LIMIT_KG, cargoWeightKg - spec.maxPayloadKg);
  const limitingFactor =
    Math.abs(volumeUtilPct - weightUtilPct) < 5
      ? 'balanced'
      : weightUtilPct > volumeUtilPct
      ? 'weight'
      : 'volume';

  // 4. Port-pair selection + blank-sailing / congestion buffer
  const preset = WATER_PORT_PAIRS.find((p) => p.id === inputs.portPairId) || WATER_PORT_PAIRS[0];
  const baseTransitDays = inputs.portPairId === 'custom' ? inputs.customTransitDays : preset.baseTransitDays;
  const blankSailingDelayDays = Number(((inputs.blankSailingProbPct / 100) * 7).toFixed(1));
  const totalDisruptionBufferDays = Number((inputs.congestionBufferDays + blankSailingDelayDays).toFixed(1));
  const effectiveTransitDays = Number((baseTransitDays + totalDisruptionBufferDays).toFixed(1));

  // 5. Surcharge stacking + CFS cut-off
  const baseFreight = winner === 'FCL' ? currentFclCost : currentLclCost;
  const cafAmount = baseFreight * (inputs.cafPct / 100);
  const totalSurcharges = inputs.bafCharge + cafAmount + inputs.peakSeasonSurcharge;
  const allInOceanCost = baseFreight + totalSurcharges;
  const cfsStatus: WaterAnalysis['surcharges']['cfsStatus'] =
    inputs.cfsCutoffHoursRemaining <= 0
      ? 'missed'
      : inputs.cfsCutoffHoursRemaining < 12
      ? 'urgent'
      : 'ok';
  const cfsLeadTimePenaltyDays = cfsStatus === 'missed' ? 7 : 0;

  return {
    demurrage: {
      elapsedDays: Number(elapsedDays.toFixed(1)),
      remainingFreeDays: Number(remainingFreeDays.toFixed(1)),
      billableDays: Number(billableDays.toFixed(1)),
      projectedCharge,
      status: ddStatus,
    },
    breakEven: {
      wmPerUnit,
      currentWmTons,
      breakEvenWmTons,
      crossoverUnits,
      currentLclCost,
      currentFclCost,
      winner,
      savings,
    },
    vgm: {
      cargoWeightKg,
      tareWeightKg: spec.tareKg,
      vgmKg,
      volumeUtilPct,
      weightUtilPct,
      isOverweight,
      excessKg,
      limitingFactor,
    },
    portDisruption: {
      portPairLabel: preset.label,
      baseTransitDays,
      blankSailingDelayDays,
      totalDisruptionBufferDays,
      effectiveTransitDays,
    },
    surcharges: {
      baseFreight,
      cafAmount,
      totalSurcharges,
      allInOceanCost,
      cfsStatus,
      cfsLeadTimePenaltyDays,
    },
  };
}

export interface AirAnalysis {
  chargeable: {
    divisor: 5000 | 6000;
    cartons: number;
    actualWeightKg: number;
    volumetricWeightKg: number;
    chargeableWeightKg: number;
    volumetricPenaltyKg: number;
    volumetricPenaltyCost: number;
    totalVolumeCbm: number;
    densityKgPerCbm: number;
    densityAlert: boolean;
    seaComparisonCost: number;
  };
  uld: {
    uldLabel: string;
    uldsRequired: number;
    volumeUtilPct: number;
    weightUtilPct: number;
    willMissCutoff: boolean;
    slackHours: number;
    doorToDoorHours: number;
  };
  compliance: {
    isBlocked: boolean;
    violations: string[];
  };
  flightRisk: {
    bellyConstraintViolated: boolean;
    missedConnectionProbPct: number;
    frequencyWaitDays: number;
    expectedDelayDays: number;
    projectedLeadTimeDays: number;
  };
  surcharges: {
    baseAirFreight: number;
    fuelSurchargeTotal: number;
    securitySurchargeTotal: number;
    totalAirShipping: number;
    allInLandedCost: number;
    allInPerKgLandedCost: number;
    freightPerChargeableKg: number;
  };
}

export function calculateAirAnalysis(inputs: AirModeInputs, product: ProductBase): AirAnalysis {
  const { unitWeightKg } = resolveUnitMetrics(product);

  // 1. Chargeable weight & density break-even
  const divisor: 5000 | 6000 = inputs.isExpress ? 5000 : 6000;
  const unitsPerCarton = Math.max(1, inputs.unitsPerCarton);
  const cartons = Math.max(1, Math.ceil(inputs.shipmentUnits / unitsPerCarton));
  const cartonVolCm3 = inputs.cartonLengthCm * inputs.cartonWidthCm * inputs.cartonHeightCm;
  const actualWeightKg = inputs.shipmentUnits * unitWeightKg;
  const volumetricWeightKg = (cartons * cartonVolCm3) / divisor;
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);
  const volumetricPenaltyKg = Math.max(0, chargeableWeightKg - actualWeightKg);
  const totalRatePerKg = inputs.airRatePerKg + inputs.fuelSurchargePerKg + inputs.securitySurchargePerKg;
  const volumetricPenaltyCost = volumetricPenaltyKg * totalRatePerKg;
  const totalVolumeCbm = (cartons * cartonVolCm3) / 1_000_000;
  const densityKgPerCbm = totalVolumeCbm > 0 ? actualWeightKg / totalVolumeCbm : 0;
  const seaWm = Math.max(totalVolumeCbm, actualWeightKg / 1000);
  const seaComparisonCost = seaWm * inputs.seaBenchmarkPerWm;
  const densityThreshold = inputs.isExpress ? 200 : 167;
  const densityAlert = densityKgPerCbm > 0 && densityKgPerCbm < densityThreshold;

  // 2. ULD / pallet build feasibility + cutoff-to-delivery schedule
  const uld = ULD_SPECS[inputs.uldType];
  const uldsByVol = Math.ceil(totalVolumeCbm / uld.maxCbm);
  const uldsByWeight = Math.ceil(actualWeightKg / uld.maxKg);
  const uldsRequired = Math.max(1, uldsByVol, uldsByWeight);
  const volumeUtilPct = (totalVolumeCbm / (uldsRequired * uld.maxCbm)) * 100;
  const weightUtilPct = (actualWeightKg / (uldsRequired * uld.maxKg)) * 100;
  const slackHours = inputs.cutoffHoursFromNow - (inputs.cargoReadyHoursFromNow + inputs.handlingBufferHours);
  const willMissCutoff = slackHours < 0;
  const doorToDoorHours =
    (willMissCutoff ? 24 : 0) + Math.max(0, inputs.cutoffHoursFromNow) + inputs.transitHours + inputs.customsHours;

  // 3. Compliance flags (block on hard violations)
  const violations: string[] = [];
  if (!inputs.securityScreened) {
    violations.push('securityUnscreened');
  }
  if (inputs.iataDgRequired && !inputs.iataDgCertified) {
    violations.push('iataDgUncertified');
  }
  if (inputs.lithiumBatteryType === 'pi965_bulk' && inputs.serviceType === 'belly') {
    violations.push('lithiumBellyProhibited');
  }
  if (inputs.perishableRequired && !inputs.coldChainValidated) {
    violations.push('coldChainUnvalidated');
  }

  // 4. AWB + flight-frequency risk
  const perCartonKg = actualWeightKg / cartons;
  const bellyConstraintViolated =
    inputs.serviceType === 'belly' && (inputs.cartonHeightCm > 160 || perCartonKg > 1500);
  const missedConnectionProbPct =
    inputs.hubConnections > 0
      ? (1 - Math.pow(1 - Math.min(100, Math.max(0, inputs.connectionMissProbPct)) / 100, inputs.hubConnections)) * 100
      : 0;
  const freq = Math.max(1, inputs.flightsPerWeek);
  const frequencyWaitDays = Number(((7 / freq) / 2).toFixed(1));
  const expectedDelayDays = Number(
    (frequencyWaitDays + (missedConnectionProbPct / 100) * (7 / freq)).toFixed(1)
  );
  const projectedLeadTimeDays = Number(
    ((inputs.transitHours + inputs.customsHours) / 24 + expectedDelayDays + (willMissCutoff ? 1 : 0)).toFixed(1)
  );

  // 5. Fuel + security surcharge stacking & all-in per-kg landed cost
  const baseAirFreight = chargeableWeightKg * inputs.airRatePerKg;
  const fuelSurchargeTotal = chargeableWeightKg * inputs.fuelSurchargePerKg;
  const securitySurchargeTotal = chargeableWeightKg * inputs.securitySurchargePerKg;
  const totalAirShipping = baseAirFreight + fuelSurchargeTotal + securitySurchargeTotal + inputs.awbFlatFee;
  const productLandedValue = inputs.shipmentUnits * product.unitCost * (1 + (product.dutyRate || 0) / 100);
  const allInLandedCost = productLandedValue + totalAirShipping;
  const allInPerKgLandedCost = actualWeightKg > 0 ? allInLandedCost / actualWeightKg : 0;
  const freightPerChargeableKg = chargeableWeightKg > 0 ? totalAirShipping / chargeableWeightKg : 0;

  return {
    chargeable: {
      divisor,
      cartons,
      actualWeightKg,
      volumetricWeightKg,
      chargeableWeightKg,
      volumetricPenaltyKg,
      volumetricPenaltyCost,
      totalVolumeCbm,
      densityKgPerCbm,
      densityAlert,
      seaComparisonCost,
    },
    uld: {
      uldLabel: uld.label,
      uldsRequired,
      volumeUtilPct,
      weightUtilPct,
      willMissCutoff,
      slackHours: Number(slackHours.toFixed(1)),
      doorToDoorHours: Number(doorToDoorHours.toFixed(1)),
    },
    compliance: {
      isBlocked: violations.length > 0,
      violations,
    },
    flightRisk: {
      bellyConstraintViolated,
      missedConnectionProbPct: Number(missedConnectionProbPct.toFixed(1)),
      frequencyWaitDays,
      expectedDelayDays,
      projectedLeadTimeDays,
    },
    surcharges: {
      baseAirFreight,
      fuelSurchargeTotal,
      securitySurchargeTotal,
      totalAirShipping,
      allInLandedCost,
      allInPerKgLandedCost,
      freightPerChargeableKg,
    },
  };
}

export interface LandAnalysis {
  loadValidator: {
    truckLabel: string;
    cargoWeightKg: number;
    maxPayloadKg: number;
    requiredLdm: number;
    maxLdm: number;
    ldmUtilPct: number;
    estimatedPeakAxleKg: number;
    maxAxleKg: number;
    isOverweight: boolean;
    exceedsLdm: boolean;
  };
  routeFeasibility: {
    drivingHours: number;
    stopDwellHours: number;
    borderDwellHoursTotal: number;
    totalActiveHours: number;
    restCyclesRequired: number;
    totalTransitHours: number;
    eldViolated: boolean;
  };
  fulfillment: {
    palletLossCost: number;
    directTotal: number;
    crossDockTotal: number;
    recommended: 'Direct' | 'Cross-Dock';
    savings: number;
  };
  compliance: {
    isBlocked: boolean;
    violations: string[];
  };
  intermodal: {
    roadCost: number;
    roadHours: number;
    roadCo2Kg: number;
    railCost: number;
    railHours: number;
    railCo2Kg: number;
    intermodalCost: number;
    intermodalHours: number;
    intermodalCo2Kg: number;
    cheapestOption: 'Road' | 'Rail' | 'Intermodal';
    lowestCo2Option: 'Road' | 'Rail' | 'Intermodal';
  };
}

export function calculateLandAnalysis(inputs: LandModeInputs, product: ProductBase): LandAnalysis {
  const { unitWeightKg } = resolveUnitMetrics(product);

  // 1. Pallet / LDM / Axle-load validator
  const truck = TRUCK_SPECS[inputs.truckConfig];
  const floorPallets = inputs.stackable ? Math.ceil(inputs.palletCount / 2) : inputs.palletCount;
  const ldmPerPallet = inputs.palletType === 'eur' ? 0.4 : 0.5;
  const requiredLdm = Number((floorPallets * ldmPerPallet).toFixed(1));
  const ldmUtilPct = (requiredLdm / truck.maxLdm) * 100;
  const cargoWeightKg = inputs.shipmentUnits * unitWeightKg;
  const estimatedPeakAxleKg = Math.round((cargoWeightKg / truck.axles) * 1.35 + 2200);
  const isOverweight = cargoWeightKg > truck.maxPayloadKg || estimatedPeakAxleKg > truck.maxAxleKg;
  const exceedsLdm = requiredLdm > truck.maxLdm;

  // 2. Multi-stop route feasibility with ELD + border dwell
  const speed = Math.max(10, inputs.avgSpeedKmh);
  const drivingHours = inputs.routeDistanceKm / speed;
  const stopDwellHours = inputs.numStops * inputs.dwellPerStopHours;
  const borderDwellHoursTotal = inputs.borderCrossings * inputs.borderDwellHours;
  const totalActiveHours = drivingHours + stopDwellHours + borderDwellHoursTotal;
  const eldLimit = Math.max(1, inputs.eldDailyDrivingLimitHours);
  const eldViolated = drivingHours > eldLimit || totalActiveHours > 13;
  const restCyclesRequired = Math.max(
    0,
    Math.ceil(drivingHours / eldLimit) - 1,
    Math.ceil(totalActiveHours / 13) - 1
  );
  const totalTransitHours = totalActiveHours + restCyclesRequired * 11;

  // 3. Cross-dock vs direct comparison + pallet-exchange accounting
  const palletLossCost = inputs.palletCount * inputs.palletUnitValue * (inputs.palletLossPct / 100);
  const directTotal = inputs.directLinehaulCost + palletLossCost;
  const crossDockTotal = inputs.crossDockLinehaulCost + inputs.crossDockHubFee + palletLossCost * 1.5;
  const recommended: 'Direct' | 'Cross-Dock' = directTotal <= crossDockTotal ? 'Direct' : 'Cross-Dock';
  const savings = Math.abs(directTotal - crossDockTotal);

  // 4. Compliance flags (block on hard violations)
  const violations: string[] = [];
  if (inputs.adrRequired && !inputs.adrCertified) violations.push('adrUncertified');
  if (inputs.cabotageViolation) violations.push('cabotageBreach');
  if (inputs.tempControlledRequired && !inputs.atpValidated) violations.push('atpUnvalidated');

  // 5. Rail vs Road vs Intermodal comparison
  const tonnes = cargoWeightKg / 1000;
  const emptyMultiplier = 1 + inputs.emptyRunningPct / 100;
  const roadCost = inputs.routeDistanceKm * inputs.roadRatePerKm * emptyMultiplier;
  const roadHours = totalTransitHours;
  const roadCo2Kg = tonnes * inputs.routeDistanceKm * 0.08 * emptyMultiplier;

  const railCost = inputs.routeDistanceKm * inputs.railRatePerKm * (1 + (inputs.emptyRunningPct * 0.5) / 100);
  const railHours = inputs.routeDistanceKm / 45 + inputs.railTerminalDwellHours;
  const railCo2Kg = tonnes * inputs.routeDistanceKm * 0.025;

  const intermodalCost =
    inputs.routeDistanceKm * inputs.intermodalRatePerKm * (1 + (inputs.emptyRunningPct * 0.6) / 100) +
    inputs.crossDockHubFee;
  const intermodalHours = inputs.routeDistanceKm / 50 + inputs.intermodalTerminalDwellHours;
  const intermodalCo2Kg = tonnes * inputs.routeDistanceKm * 0.042;

  const costs = [
    { name: 'Road' as const, val: roadCost },
    { name: 'Rail' as const, val: railCost },
    { name: 'Intermodal' as const, val: intermodalCost },
  ];
  const co2s = [
    { name: 'Road' as const, val: roadCo2Kg },
    { name: 'Rail' as const, val: railCo2Kg },
    { name: 'Intermodal' as const, val: intermodalCo2Kg },
  ];
  const cheapestOption = costs.sort((a, b) => a.val - b.val)[0].name;
  const lowestCo2Option = co2s.sort((a, b) => a.val - b.val)[0].name;

  return {
    loadValidator: {
      truckLabel: truck.label,
      cargoWeightKg,
      maxPayloadKg: truck.maxPayloadKg,
      requiredLdm,
      maxLdm: truck.maxLdm,
      ldmUtilPct,
      estimatedPeakAxleKg,
      maxAxleKg: truck.maxAxleKg,
      isOverweight,
      exceedsLdm,
    },
    routeFeasibility: {
      drivingHours: Number(drivingHours.toFixed(1)),
      stopDwellHours: Number(stopDwellHours.toFixed(1)),
      borderDwellHoursTotal: Number(borderDwellHoursTotal.toFixed(1)),
      totalActiveHours: Number(totalActiveHours.toFixed(1)),
      restCyclesRequired,
      totalTransitHours: Number(totalTransitHours.toFixed(1)),
      eldViolated,
    },
    fulfillment: {
      palletLossCost,
      directTotal,
      crossDockTotal,
      recommended,
      savings,
    },
    compliance: {
      isBlocked: violations.length > 0,
      violations,
    },
    intermodal: {
      roadCost,
      roadHours: Number(roadHours.toFixed(1)),
      roadCo2Kg: Number(roadCo2Kg.toFixed(1)),
      railCost,
      railHours: Number(railHours.toFixed(1)),
      railCo2Kg: Number(railCo2Kg.toFixed(1)),
      intermodalCost,
      intermodalHours: Number(intermodalHours.toFixed(1)),
      intermodalCo2Kg: Number(intermodalCo2Kg.toFixed(1)),
      cheapestOption,
      lowestCo2Option,
    },
  };
}

export interface ModeComparisonRow {
  mode: TransportMode;
  modeLabel: string;
  estimatedFreightCost: number;
  leadTimeDays: number;
  co2Kg: number;
  statusFlag: string;
  recommendation: string;
}

export function buildModeComparisonRows(
  scenario: Scenario,
  waterInputs?: WaterModeInputs,
  airInputs?: AirModeInputs,
  landInputs?: LandModeInputs
): ModeComparisonRow[] {
  const w = waterInputs || getDefaultWaterInputs(scenario);
  const a = airInputs || getDefaultAirInputs(scenario);
  const l = landInputs || getDefaultLandInputs(scenario);

  const wRes = calculateWaterAnalysis(w, scenario.product);
  const aRes = calculateAirAnalysis(a, scenario.product);
  const lRes = calculateLandAnalysis(l, scenario.product);

  const waterPreset = WATER_PORT_PAIRS.find((p) => p.id === w.portPairId) || WATER_PORT_PAIRS[0];
  const waterCo2 = Number(((wRes.vgm.cargoWeightKg / 1000) * waterPreset.distanceKm * 0.012).toFixed(1));
  const airCo2 = Number(((aRes.chargeable.actualWeightKg / 1000) * 8500 * 0.65).toFixed(1));

  return [
    {
      mode: 'water',
      modeLabel: 'Water (Sea LCL/FCL)',
      estimatedFreightCost: Number(wRes.surcharges.allInOceanCost.toFixed(2)),
      leadTimeDays: Number((wRes.portDisruption.effectiveTransitDays + wRes.surcharges.cfsLeadTimePenaltyDays).toFixed(1)),
      co2Kg: waterCo2,
      statusFlag: wRes.vgm.isOverweight
        ? 'OVERWEIGHT (SOLAS VGM)'
        : wRes.surcharges.cfsStatus === 'missed'
        ? 'CFS CUT-OFF MISSED'
        : wRes.demurrage.status === 'exceeded'
        ? 'D&D INCURRING'
        : 'GO',
      recommendation: `${wRes.breakEven.winner} recommended (FCL wins >= ${wRes.breakEven.crossoverUnits} units)`,
    },
    {
      mode: 'air',
      modeLabel: 'Air (Belly/Freighter)',
      estimatedFreightCost: Number(aRes.surcharges.totalAirShipping.toFixed(2)),
      leadTimeDays: aRes.flightRisk.projectedLeadTimeDays,
      co2Kg: airCo2,
      statusFlag: aRes.compliance.isBlocked
        ? 'BLOCKED (COMPLIANCE)'
        : aRes.uld.willMissCutoff
        ? 'WILL MISS CUTOFF'
        : aRes.chargeable.densityAlert
        ? 'LOW DENSITY ALERT'
        : 'GO',
      recommendation: aRes.compliance.isBlocked
        ? 'Resolve compliance violations before dispatch'
        : aRes.chargeable.densityAlert
        ? 'Volume makes air uneconomic — consider sea'
        : `Chargeable ${aRes.chargeable.chargeableWeightKg.toFixed(1)} kg (${a.serviceType})`,
    },
    {
      mode: 'land',
      modeLabel: 'Land (Road/Rail/Intermodal)',
      estimatedFreightCost: Number(
        Math.min(lRes.intermodal.roadCost, lRes.intermodal.railCost, lRes.intermodal.intermodalCost).toFixed(2)
      ),
      leadTimeDays: Number((lRes.routeFeasibility.totalTransitHours / 24).toFixed(1)),
      co2Kg: Math.min(lRes.intermodal.roadCo2Kg, lRes.intermodal.railCo2Kg, lRes.intermodal.intermodalCo2Kg),
      statusFlag: lRes.compliance.isBlocked
        ? 'BLOCKED (COMPLIANCE)'
        : lRes.loadValidator.isOverweight
        ? 'OVERWEIGHT (AXLE/PAYLOAD)'
        : lRes.routeFeasibility.eldViolated
        ? 'ELD SHIFT VIOLATION'
        : 'GO',
      recommendation: lRes.compliance.isBlocked
        ? 'Resolve ADR/Cabotage/ATP compliance blocks'
        : `${lRes.intermodal.cheapestOption} cheapest; ${lRes.fulfillment.recommended} saves ${lRes.fulfillment.savings.toFixed(0)}`,
    },
  ];
}
