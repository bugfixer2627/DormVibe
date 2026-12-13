# DormVibe system overview

DormVibe turns lifestyle preferences and room dimensions into furniture recommendations and editable 3D scenes. The frontend supports two workspace implementations with common editor and shopping routes.

| Mode | Journey | Data and compute |
| --- | --- | --- |
| Full-stack | Guest or registered session, lifestyle quiz, Room DNA, measured room, editor, and shopping list | FastAPI serves profiles, projects and catalogue operations. Python derives preference vectors, ranks furniture and composes layouts. SQLAlchemy persists accounts and project scenes. |
| Standalone demo | Anonymous entry, three furnished examples, editor, and shopping list | A local workspace reads deterministic Python-generated fixtures. IndexedDB stores versioned room edits per example. Vite bundles the client without the full-stack workspace. |

## Backend boundaries

- FastAPI starts a local SQLite database by default and seeds the catalogue. A PostgreSQL profile uses the same SQLAlchemy models and JSON scene representation. The PostgreSQL startup path enables pgvector for vector-typed columns. Catalogue ranking currently computes cosine similarity in Python for both databases.
- A scene mutation validates operations and writes through a version predicate in a single statement. A stale write returns HTTP 409. Undo and redo restore a previous scene as a new version.
- The optional MiniMax endpoint builds a text prompt from preferences. Live generation is off by default and requires explicit local configuration plus a registered account. The app serves saved generated images through an owner-checked route. Reference photos are kept in browser memory and are excluded from the generation payload.
- Container and PostgreSQL runtime gates are defined in CI and await hosted execution.

[Frontend architecture](frontend-architecture.md) · [Scene editing contract](scene-editing.md) · [Demo fixtures and persistence](portfolio-demo.md) · [Quality assurance](quality-assurance.md)
