// Types for packages/app's analytics.ts (PostHog, a no-op until consent).
export function capture(
	event: string,
	properties?: Record<string, unknown>,
): void;
export function identify(
	userId: string,
	traits?: Record<string, unknown>,
): void;
export function resetAnalytics(): void;
