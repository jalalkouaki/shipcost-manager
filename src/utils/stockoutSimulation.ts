import type { ShippingProfile } from '../types';

export interface StockoutSimulationResult {
  cyclesRun: number;
  stockoutEvents: number;
  fillRatePct: number;
  avgLeadTimeDays: number;
}

/** Simulates replenishment lead-time demand with explicit, reproducible assumptions. */
export function simulateReplenishment(
  annualDemand: number,
  orderQuantity: number,
  safetyStock: number,
  profile: ShippingProfile,
  cyclesRun = 1000,
  seed = 42,
  demandCvPct = 20,
): StockoutSimulationResult {
  const baseLeadTime = (profile.leadTimeDays ?? (profile.type === 'fcl' ? 35 : 42)) + (profile.portDelayDays ?? 0) + (profile.disruptionBufferDays ?? 0);
  const leadTimeStdDev = Math.sqrt(Math.pow(profile.leadTimeVarianceDays ?? (profile.type === 'fcl' ? 6 : 8), 2) + Math.pow(profile.portDelayVarianceDays ?? 0, 2));
  const dailyDemand = annualDemand / 365;
  const dailyDemandStdDev = dailyDemand * Math.max(0, demandCvPct) / 100;
  let randomState = seed >>> 0;
  const random = () => {
    randomState = (1664525 * randomState + 1013904223) >>> 0;
    return (randomState + 1) / 4294967297;
  };
  const gaussian = () => {
    const u1 = Math.max(random(), 1e-12);
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * random());
  };

  let stockoutEvents = 0;
  let totalLeadTime = 0;
  let totalShortage = 0;
  const expectedLeadDemand = dailyDemand * baseLeadTime;

  for (let i = 0; i < cyclesRun; i++) {
    const leadTime = Math.max(1, baseLeadTime + gaussian() * leadTimeStdDev);
    const leadDemand = Math.max(0,
      dailyDemand * leadTime + gaussian() * dailyDemandStdDev * Math.sqrt(leadTime));
    const shortage = Math.max(0, leadDemand - (expectedLeadDemand + safetyStock));
    if (shortage > 0) stockoutEvents++;
    totalShortage += shortage;
    totalLeadTime += leadTime;
  }

  const fillRate = orderQuantity > 0 && cyclesRun > 0
    ? Math.max(0, Math.min(100, (1 - totalShortage / (orderQuantity * cyclesRun)) * 100))
    : 0;
  return {
    cyclesRun,
    stockoutEvents,
    fillRatePct: Math.round(fillRate * 10) / 10,
    avgLeadTimeDays: cyclesRun > 0 ? Math.round((totalLeadTime / cyclesRun) * 10) / 10 : 0,
  };
}
