# Frontend architecture

The React and TypeScript app runs on Vite. React Router owns navigation, TanStack Query handles catalogue and project data, and Zustand tracks editor state, language, and the full-stack session.

## Workspace boundary

`shared/workspace.ts` defines the workspace service used by the editor and shopping list. The full-stack workspace delegates to the FastAPI client. The demo workspace reads bundled example rooms and recommendation rankings, applies the TypeScript edit reducer, and stores a versioned record in IndexedDB. Vite's demo-mode aliases select the standalone entry and local workspace. The standalone entry uses hash routes and relative asset URLs.

## Editor rendering and state

The editor and shopping routes load lazily. React Three Fiber renders the Three.js scene with procedural furniture models scaled to catalogue dimensions. The scene store keeps the last acknowledged scene and in-memory undo and redo snapshots. A pending mutation serialises writes for that project. A version conflict reloads the current scene and discards obsolete history.

| User flow | Screens |
| --- | --- |
| Full-stack | Landing, guest or account entry, quiz, Room DNA, room setup, projects, editor, and shopping list |
| Demo | Landing, example selection, editor, and shopping list |

[System overview](system-overview.md) · [Scene editing contract](scene-editing.md) · [Demo routes and storage](portfolio-demo.md)
