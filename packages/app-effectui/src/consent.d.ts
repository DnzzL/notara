// Types for packages/app's consent.ts (the opt-in rule lives there, once).
export type ConsentDecision = "accepted" | "rejected";
export function getConsent(): ConsentDecision | null;
export function setConsent(decision: ConsentDecision): void;
export function enableAnalyticsIfConsented(): void;
