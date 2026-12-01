// Types for packages/app's upload helper (see rpc-client.d.ts for the why).
export function uploadFile(
	pageId: string,
	file: File,
): Promise<{ blockId: string }>;
