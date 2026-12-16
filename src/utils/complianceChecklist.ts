import type { ComplianceDocument, TransportMode } from '../types/index.ts';

export interface DocumentTemplate {
  name: string;
  category: ComplianceDocument['category'];
  transportMode: TransportMode | 'all';
  required: boolean;
  issuer: string;
  notes: string;
}

export const MODE_DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  // Common (All Modes)
  { name: 'Commercial Invoice', category: 'commercial', transportMode: 'all', required: true, issuer: 'Exporter / Supplier', notes: 'Must match HS code, Incoterms, currency, and unit values.' },
  { name: 'Packing List', category: 'commercial', transportMode: 'all', required: true, issuer: 'Exporter / Warehouse', notes: 'Gross/net weights, carton count, and dimensions.' },
  { name: 'Certificate of Origin (EUR.1 / Form A / Non-Pref)', category: 'origin', transportMode: 'all', required: true, issuer: 'Chamber of Commerce / Customs', notes: 'Required for preferential FTA tariff claim or MFN origin verification.' },
  { name: 'Import Customs Declaration (DUM / SAD)', category: 'customs', transportMode: 'all', required: true, issuer: 'Customs Broker', notes: 'Official customs entry filing with HS classification.' },
  { name: 'Cargo Insurance Certificate', category: 'commercial', transportMode: 'all', required: false, issuer: 'Insurer / Broker', notes: 'Mandatory under CIF/CIP; recommended for FOB/EXW.' },

  // Water (Sea Freight)
  { name: 'Bill of Lading (B/L or Sea Waybill)', category: 'transport', transportMode: 'water', required: true, issuer: 'Ocean Carrier / NVOCC', notes: 'Title document & freight receipt; verify consignee and notify party.' },
  { name: 'SOLAS VGM Declaration', category: 'safety', transportMode: 'water', required: true, issuer: 'Shipper', notes: 'Verified Gross Mass (cargo + tare <= 30,480 kg ISO limit) before gate-in.' },
  { name: 'ISPM-15 Fumigation / Phytosanitary Cert', category: 'safety', transportMode: 'water', required: false, issuer: 'Accredited Treatment Provider', notes: 'Required for wooden pallets/crating on sea shipments.' },
  { name: 'ISF / ENS Advance Security Filing', category: 'customs', transportMode: 'water', required: true, issuer: 'Customs Broker / Carrier', notes: 'Must be filed prior to vessel loading.' },

  // Air Freight
  { name: 'Master / House Air Waybill (MAWB / HAWB)', category: 'transport', transportMode: 'air', required: true, issuer: 'Airline / Air Freight Forwarder', notes: 'Contract of carriage & chargeable weight verification.' },
  { name: "IATA Shipper's Declaration for Dangerous Goods (DGD)", category: 'safety', transportMode: 'air', required: false, issuer: 'IATA-Certified Shipper', notes: 'Mandatory if cargo contains regulated DG or lithium batteries (PI965-967).' },
  { name: 'Air Cargo Security Declaration (CSD)', category: 'safety', transportMode: 'air', required: true, issuer: 'Regulated Agent / Known Consignor', notes: 'X-ray / ETD screening clearance prior to aircraft loading.' },

  // Land (Road / Rail / Intermodal)
  { name: 'CMR / CIM Consignment Note', category: 'transport', transportMode: 'land', required: true, issuer: 'Haulier / Rail Operator', notes: 'International road (CMR) or rail (CIM) consignment note.' },
  { name: 'ADR Dangerous Goods Transport Note', category: 'safety', transportMode: 'land', required: false, issuer: 'ADR-Certified Shipper', notes: 'Mandatory for hazardous road freight under ADR.' },
  { name: 'ATP Perishable / Cold-Chain Certificate', category: 'safety', transportMode: 'land', required: false, issuer: 'Competent Authority', notes: 'Required for temperature-controlled road/rail equipment.' },
  { name: 'Border Transit / TIR Carnet', category: 'customs', transportMode: 'land', required: false, issuer: 'IRU / Customs', notes: 'Streamlines multi-border road transit without intermediate duty deposits.' },
];

export function seedChecklistForMode(
  mode: TransportMode,
  existing: ComplianceDocument[] = [],
): ComplianceDocument[] {
  const existingNames = new Set(existing.map(doc => doc.name.toLowerCase()));
  const relevantTemplates = MODE_DOCUMENT_TEMPLATES.filter(
    tpl => tpl.transportMode === 'all' || tpl.transportMode === mode,
  );
  const additions: ComplianceDocument[] = relevantTemplates
    .filter(tpl => !existingNames.has(tpl.name.toLowerCase()))
    .map(tpl => ({
      id: crypto.randomUUID(),
      name: tpl.name,
      category: tpl.category,
      transportMode: tpl.transportMode,
      required: tpl.required,
      status: 'missing',
      referenceNumber: '',
      issuer: tpl.issuer,
      notes: tpl.notes,
    }));
  return [...existing, ...additions];
}

export interface ComplianceReadiness {
  totalApplicable: number;
  requiredTotal: number;
  requiredVerified: number;
  missingRequired: number;
  expiredCount: number;
  readinessPct: number;
}

export function evaluateComplianceReadiness(
  docs: ComplianceDocument[],
  mode: TransportMode,
  today = new Date().toISOString().slice(0, 10),
): ComplianceReadiness {
  const applicable = docs.filter(d => d.transportMode === 'all' || d.transportMode === mode);
  const normalized = applicable.map(d => ({
    ...d,
    effectiveStatus: d.expiresAt && d.expiresAt < today && d.status !== 'missing' ? 'expired' : d.status,
  }));
  const required = normalized.filter(d => d.required);
  const requiredVerified = required.filter(d => d.effectiveStatus === 'verified').length;
  const missingRequired = required.filter(d => d.effectiveStatus !== 'verified').length;
  const expiredCount = normalized.filter(d => d.effectiveStatus === 'expired').length;
  const readinessPct = required.length > 0 ? Math.round((requiredVerified / required.length) * 100) : 100;

  return {
    totalApplicable: normalized.length,
    requiredTotal: required.length,
    requiredVerified,
    missingRequired,
    expiredCount,
    readinessPct,
  };
}
