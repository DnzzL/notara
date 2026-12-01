// Types for the real client in packages/app (imported at runtime through
// "#rpc-client"). A declaration, not an import: type-checking that file here
// would apply Effect UI's stricter tsconfig to packages/app code.
import type { TypedApiClient } from "@notara/shared";

export const api: TypedApiClient;
export function setCurrentWorkspaceId(id: string | null): void;
