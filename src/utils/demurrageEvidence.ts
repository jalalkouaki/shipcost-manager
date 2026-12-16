import type { DemurrageEvidencePack, DemurrageMilestone, ShipmentEvent } from '../types/index.ts';

export interface DemurragePackSummary {
  elapsedDays: number;
  billableDays: number;
  lastFreeDay: string;
  projectedCharge: number;
  netPayableAfterDispute: number;
}

export function computeDemurrageSummary(pack: Pick<DemurrageEvidencePack, 'arrivalDate' | 'gateOutDate' | 'freeDays' | 'dailyRate' | 'claimedAmount' | 'disputedAmount'>): DemurragePackSummary {
  const arrivalMs = Date.parse(pack.arrivalDate);
  const gateOutMs = Date.parse(pack.gateOutDate);
  const elapsedDays =
    Number.isFinite(arrivalMs) && Number.isFinite(gateOutMs)
      ? Math.max(0, Math.ceil((gateOutMs - arrivalMs) / 86_400_000))
      : 0;
  const freeDays = Math.max(0, Math.round(pack.freeDays || 0));
  const billableDays = Math.max(0, elapsedDays - freeDays);
  const lastFreeDay = Number.isFinite(arrivalMs)
    ? new Date(arrivalMs + freeDays * 86_400_000).toISOString().slice(0, 10)
    : '';
  const projectedCharge = billableDays * Math.max(0, pack.dailyRate || 0);
  const claimed = pack.claimedAmount > 0 ? pack.claimedAmount : projectedCharge;
  const disputed = Math.max(0, Math.min(claimed, pack.disputedAmount || 0));
  const netPayableAfterDispute = Math.max(0, claimed - disputed);

  return {
    elapsedDays,
    billableDays,
    lastFreeDay,
    projectedCharge,
    netPayableAfterDispute,
  };
}

export function milestonesFromShipmentEvents(events: ShipmentEvent[], shipmentRef?: string): DemurrageMilestone[] {
  const filtered = shipmentRef
    ? events.filter(e => !e.shipmentId || e.shipmentId === shipmentRef)
    : events;
  return filtered.slice(0, 50).map(e => ({
    id: `ms-${e.id}`,
    label: e.eventType,
    timestamp: e.eventTime,
    location: e.location || '',
    source: e.source || 'DCSA event import',
  }));
}

export function formatEvidencePackMarkdown(
  pack: DemurrageEvidencePack,
  scenarioName: string,
  currency: string,
): string {
  const summary = computeDemurrageSummary(pack);
  const lines: string[] = [
    `# Demurrage & Detention Evidence Pack`,
    ``,
    `- **Scenario:** ${scenarioName}`,
    `- **Transport Mode:** ${pack.transportMode.toUpperCase()}`,
    `- **Shipment Reference:** ${pack.shipmentRef || 'N/A'}`,
    `- **Container / Waybill / CMR Ref:** ${pack.equipmentOrWaybillRef || 'N/A'}`,
    `- **Carrier / Terminal:** ${pack.carrierOrTerminal || 'N/A'}`,
    `- **Dispute Reason:** ${pack.disputeReason.replace(/_/g, ' ')}`,
    `- **Case Status:** ${pack.status.toUpperCase()}`,
    ``,
    `## Clock & Financial Breakdown (${currency})`,
    `- **Arrival / Discharge Date:** ${pack.arrivalDate || 'N/A'}`,
    `- **Free Days:** ${pack.freeDays}`,
    `- **Last Free Day (LFD):** ${summary.lastFreeDay || 'N/A'}`,
    `- **Gate-Out / Return Date:** ${pack.gateOutDate || 'N/A'}`,
    `- **Elapsed Days:** ${summary.elapsedDays}`,
    `- **Billable Days:** ${summary.billableDays}`,
    `- **Daily Rate:** ${pack.dailyRate.toFixed(2)} ${currency}`,
    `- **Calculated / Claimed Amount:** ${(pack.claimedAmount > 0 ? pack.claimedAmount : summary.projectedCharge).toFixed(2)} ${currency}`,
    `- **Disputed / Waivable Amount:** ${pack.disputedAmount.toFixed(2)} ${currency}`,
    `- **Net Payable After Dispute:** ${summary.netPayableAfterDispute.toFixed(2)} ${currency}`,
    ``,
    `## Milestone Timeline (${pack.milestones.length})`,
  ];

  if (pack.milestones.length === 0) {
    lines.push(`- No milestones recorded.`);
  } else {
    pack.milestones.forEach(m => {
      lines.push(`- **${m.timestamp}** · ${m.label}${m.location ? ` (${m.location})` : ''} — _${m.source}_`);
    });
  }

  lines.push(``, `## Supporting Evidence (${pack.evidenceItems.length})`);
  if (pack.evidenceItems.length === 0) {
    lines.push(`- No supporting documents attached.`);
  } else {
    pack.evidenceItems.forEach(item => {
      lines.push(
        `- **${item.docType.replace(/_/g, ' ').toUpperCase()}** · Ref: ${item.reference || 'N/A'}${item.url ? ` · URL: ${item.url}` : ''}${item.notes ? ` — ${item.notes}` : ''}`,
      );
    });
  }

  if (pack.notes) {
    lines.push(``, `## Case Notes`, pack.notes);
  }

  return lines.join('\n');
}
