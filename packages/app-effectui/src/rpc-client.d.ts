// The one packages/app global app-effectui still has to feed: the editor and
// uploader reused from there read it (see rpc.ts). Nothing else of
// packages/app/src/rpc-client.ts is used here.
export function setCurrentWorkspaceId(id: string | null): void;
