/** Group already-authorized rows for display. Scope comes from the host.
 * Missing bindings stay separate and a group conveys no approval rights. */
export function groupReviewSources<T>(rows: readonly T[],
  identify: (row:T) => {scope:string;source:string} | undefined): T[][] {
  const groups: T[][] = [];
  const index = new Map<string,T[]>();
  for (const row of rows) {
    const binding = identify(row);
    if (!binding?.scope.trim() || !binding.source.trim()) {
      groups.push([row]);
      continue;
    }
    const key = JSON.stringify([binding.scope,binding.source]);
    const prior = index.get(key);
    if (prior) prior.push(row);
    else {
      const group = [row];
      index.set(key,group);
      groups.push(group);
    }
  }
  return groups;
}

export interface ReviewEvidenceKey {
  subject: string;
  field: string;
  /** Supplied only for a complete observation, including source and schema. */
  fingerprint?: string | null;
}

/** Compare bindings for a prior decision. Never assigns a review status. */
export function sameReviewEvidence(prior: ReviewEvidenceKey, current: ReviewEvidenceKey): boolean {
  return !!prior.subject.trim() && !!prior.field.trim() && !!prior.fingerprint?.trim() &&
    prior.subject === current.subject && prior.field === current.field &&
    prior.fingerprint === current.fingerprint;
}
