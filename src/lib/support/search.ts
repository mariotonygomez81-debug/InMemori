export type SupportSubjectQuery = { query: string | null; invalid: boolean };

export function normalizeSupportSubjectQuery(value: string | null): SupportSubjectQuery {
  if (value === null) return { query: null, invalid: false };
  const query = value.trim();
  if (query.length > 100) return { query: null, invalid: true };
  return { query: query || null, invalid: false };
}

export function buildSupportSubjectPattern(query: string): string {
  const escaped = query.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
  return `%${escaped}%`;
}
