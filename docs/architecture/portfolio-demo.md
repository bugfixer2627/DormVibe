# Keyless portfolio demo

The normal Vite build provides the full-stack app and an Explore Demo entrance. The demo build has a separate entry and routes, with the same React editor, Three.js models, TypeScript reducer, and shopping list. Demo routes use the local workspace service. The backend workspace still uses FastAPI.

## Run or build the standalone demo

From the repository root, using the installed workspace dependencies:

```sh
pnpm -F web exec vite --mode demo
pnpm -F web exec vite build --mode demo
pnpm -F web exec vite preview --mode demo
```

The static output is `apps/web/dist-demo/`. Serve only that directory for a public demo. Relative asset paths support a site root or a subdirectory. Use a trailing slash for a subdirectory. Routes use a hash, for example `#/demo/cozy-dorm/editor` or `#/demo/cozy-dorm/shopping-list`. A basic static host serves the same index for direct navigation and refresh. The demo build needs no API origin, API credentials, Python process, or external database.

Use `pnpm -F web build` for the normal production application. It emits `apps/web/dist/` and connects to FastAPI. The standalone build replaces the application entry and the default workspace at build time. Its login URL displays a keyless entrance. [Static deployment plan](../../DEPLOY.md)

## Regenerate the examples

With the normal backend development dependencies installed:

```sh
cd apps/api
python scripts/build_demo_fixtures.py
```

The generator creates an in-memory SQLite catalogue, seeds the original products, ranks them with the real style vectors, runs the Python composer for the curated furniture set, makes a few explicit desk and seating adjustments, and validates every scene with the existing Pydantic schema and geometry rules. IDs are deterministic so regeneration is reviewable. The three example rooms and their complete recommendation rankings are stored as data in the frontend source. The sample Room DNA cards describe the examples. Live layout composition and the lifestyle quiz are available in the full-stack application.

Automatic placement omits desk lamps and pendant lights because it supports floor placement. These items remain in the catalogue for manual editing. A valid previously locked item remains in place at recomposition. The editor validates bounds and does not model supports or attachments.

## Browser storage

IndexedDB database `dormvibe-portfolio-v1` contains a `rooms` store keyed by example ID. Records have format `1`, a monotonic scene version, and an optional scene. Each mutation checks the expected version and stores the validated result in one read/write transaction. The same reducer and lock semantics apply locally. Stale writes recover from the latest stored version. Invalid and incompatible stored scenes fall back to their starter fixture. Undo and redo are available while editing and their history is in memory.

Reset Demo asks for confirmation and resets only the selected example. It discards edited furniture and lock changes, clears in-memory history, and keeps only a version marker for conflict detection. Other rooms and unrelated browser storage stay intact. This storage is local to the browser origin. Clearing site data removes the demo's changes. An explicit retail-search link is the only outbound navigation in the editing workflow.
