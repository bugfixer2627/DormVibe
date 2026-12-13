# ADR 0001 — Minimal scene graph

**Status** Accepted


**Date** 2026-06-07

The editor stores room width, depth and height and a list of scene items. Each item has an identity, catalogue reference, display name, bottom-centre position, Y-axis yaw, uniform scale, and lock flag. The scene carries a schema version and a separate mutation version.

Scalar yaw is sufficient for floor-oriented furniture. The catalogue owns footprints and dimensions. The renderer derives the walls and floor from room dimensions. Undo and redo use client-side scene snapshots, and a restored snapshot is persisted as a new mutation version.

The format leaves out photo backgrounds, model asset URLs, and server-side history. The live scene contract defines compatibility and validation for persisted rows. [Scene editing contract](../architecture/scene-editing.md)
