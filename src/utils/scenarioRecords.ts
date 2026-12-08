import type { AuditEntry } from '../types';

export const MAX_AUDIT_ENTRIES = 1_000;

export function appendAuditEntry(entries: AuditEntry[] | undefined, entry: AuditEntry): AuditEntry[] {
  return [...(Array.isArray(entries) ? entries : []), entry].slice(-MAX_AUDIT_ENTRIES);
}
