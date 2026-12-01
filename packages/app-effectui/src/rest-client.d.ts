// Types for packages/app's REST helper (see rpc-client.d.ts for the why).
export class RestError extends Error {
	readonly status: number;
	constructor(status: number, message: string);
}
export function restCall<T = unknown>(
	path: string,
	init?: RequestInit,
): Promise<T>;
