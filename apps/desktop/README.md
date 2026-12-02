# @notara/desktop

Electron shell for macOS. It starts the Notara server as a child process (bun and the bundled server ship in the
app's resources) and opens the built front on it. It imports no other workspace at runtime: the server and the
front are copied in by the build.

```bash
bun run dev:desktop      # from the repo root; runs apps/server/src/index.ts with bun --watch
bun run build:desktop    # shared → server → web → packaged .dmg/.zip (macOS only, not run on CI Linux)
bun test apps/desktop/test
```

`build` (`electron-builder`) is configured in this `package.json`; `scripts/prepare-electron-resources.sh` and
`scripts/bundle-server.sh` fill `resources/` first.
