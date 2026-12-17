import { z } from "zod";

export const FAMILY_RELATIONSHIPS = ["parent","child","spouse","sibling","grandparent","grandchild","other"] as const;
export const familyRelationshipSchema = z.enum(FAMILY_RELATIONSHIPS);
export const familyRequestSchema = z.object({
  targetSlug: z.string().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  relationship: familyRelationshipSchema
}).strict();
export const familyConsentSchema = z.object({ action: z.literal("consent"), enabled: z.boolean() }).strict();
export const familyApproveSchema = z.object({ action: z.literal("approve"), linkId: z.string().uuid() }).strict();
export const familyRevokeSchema = z.object({ linkId: z.string().uuid() }).strict();

export type FamilyRelationship = z.infer<typeof familyRelationshipSchema>;
export type FamilyLinkPublic = { slug: string; full_name: string; category: "person" | "pet" | "historical"; relationship: FamilyRelationship };

const inverse: Record<FamilyRelationship, FamilyRelationship> = {
  parent: "child", child: "parent", spouse: "spouse", sibling: "sibling",
  grandparent: "grandchild", grandchild: "grandparent", other: "other"
};
export function inverseFamilyRelationship(value: FamilyRelationship): FamilyRelationship { return inverse[value]; }

export function canExposeFamilyLink(input: {
  linkApproved: boolean; currentPublished: boolean; otherPublished: boolean;
  currentConsent: boolean; otherConsent: boolean; currentRevoked: boolean; otherRevoked: boolean;
}): boolean {
  return input.linkApproved && input.currentPublished && input.otherPublished &&
    input.currentConsent && input.otherConsent && !input.currentRevoked && !input.otherRevoked;
}

export type AncestryEdge = { parent: string; child: string };
export function ancestryWouldCycle(edges: AncestryEdge[], parent: string, child: string): boolean {
  if (parent === child) return true;
  const childrenByParent = new Map<string, string[]>();
  for (const edge of edges) {
    const list = childrenByParent.get(edge.parent) ?? [];
    list.push(edge.child);
    childrenByParent.set(edge.parent, list);
  }
  const pending = [child];
  const visited = new Set<string>();
  while (pending.length) {
    const current = pending.pop() as string;
    if (current === parent) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of childrenByParent.get(current) ?? []) pending.push(next);
  }
  return false;
}
