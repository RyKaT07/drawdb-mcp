# Vendored upstream code

Everything under `src/vendor/` except the three files marked `SHIM (not upstream code)`
is copied from **[drawdb-io/drawdb](https://github.com/drawdb-io/drawdb)**, licensed
**AGPL-3.0**. That license is why this package is AGPL-3.0 too.

- Upstream commit: `a72a92dfa6bf6d0a732d05a3d70eeb83fb19b7ef`
- Copied on: 2026-12-20
- Source path mapping: `src/<path>` upstream -> `src/vendor/<path>` here.

## What was changed

1. `.js` extensions added to every relative import (upstream is bundled by Vite,
   which resolves extension-less specifiers; Node ESM does not).
2. A `// @ts-nocheck` header, so `allowJs` compilation does not type-check
   someone else's code.
3. `@drawdb/node-sql-parser` imports point at the `node-sql-parser.js` shim
   (the package is CommonJS; Node ESM cannot take its named export, Vite can).

**No logic was modified.** All three edits are applied by `scripts/sync-vendor.mjs`.

## Shims (written here, not upstream)

- `i18n/i18n.js` — upstream boots i18next with a browser language detector.
  The exporters only call `i18n.t()` on `Cardinality` constants and compare the
  result against `i18n.t()` of the same constants, so an identity `t` is correct
  for a headless server.
- `data/databases.js` — upstream ships React icon components in the same object
  as the capability flags. This keeps the flags and `name`, drops the icons.
  Re-check the flags by hand on every bump.
- `node-sql-parser.js` — re-exports `Parser` from the CommonJS default export.

## The browser canvas

`scripts/build-gui.mjs` clones the **same commit** and builds drawDB's React app; none of it is
checked in here. On top of the clone it copies `gui/overlay/` (our code, not upstream's) and
inserts three lines into `src/components/Workspace.jsx`:

| Anchor | Inserted |
| --- | --- |
| the `react-i18next` import | `import useMcpSync, { isMcpSync } from "../mcp/useMcpSync";` |
| `const loadedIdRef = useRef(null);` | `useMcpSync({ title, setTitle });` |
| `const load = useCallback(async () => {` | `if (isMcpSync()) return;` |

The third one matters: without it the editor restores its own IndexedDB copy on mount and races
the first snapshot from the server. The build throws if an anchor is missing or matches twice, so
a moved anchor is a failed build rather than a canvas that quietly never syncs.

Two more go into `src/components/EditorCanvas/Canvas.jsx` for right-click panning (drop them
once upstream ships the same fix):

| Anchor | Inserted |
| --- | --- |
| `onContextMenu={(e) => {` on the canvas | `if (panning.isPanning) e.preventDefault();`, because macOS and Linux open the menu on press and it eats the pointerup |
| `if (panning.isPanning) {` in `handlePointerMove` | stop panning when `e.buttons === 0`, so a lost pointerup cannot leave the canvas stuck in pan mode |

And `src/components/EditorSidePanel/TablesTab/SearchBar.jsx` gets three inserts (imports, hooks, and
`setTransform({ pan: getTableCenter(...) })` after `const { tableId, id, children } = node;`) so
picking a table or field in the search pans the canvas to that table.

`src/components/EditorHeader/ControlPanel.jsx` gets the import of our `gui/overlay/src/mcp/ToolbarSearch.jsx`
(after the `react-dom` import) and `<ToolbarSearch />` after `<LayoutDropdown />`: a table/column search
in the bottom toolbar that centers and selects the picked table.

## Re-syncing

```bash
echo <new upstream sha> > src/vendor/.upstream-sha
node scripts/sync-vendor.mjs [new/upstream/file.js ...]   # re-downloads + re-applies the edits
npm test && npm run build:gui
```

Then diff upstream's `src/data/schemas.js` and `Workspace.jsx` save payload for new document keys:
`gui/overlay/src/mcp/useMcpSync.js` must carry every slice the editor saves (it now carries
`views` and `sqlHeader` too), or a browser edit drops it. Re-check the `databases.js` shim flags,
and that every vendored file's imports still resolve (`test/vendor-node.test.ts` loads them all
under plain Node).
