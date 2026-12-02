// Types for packages/app's upload helper (declared, not imported: see app-editor.d.ts for the why).
export function uploadFile(
	pageId: string,
	file: File,
): Promise<{ blockId: string }>;
