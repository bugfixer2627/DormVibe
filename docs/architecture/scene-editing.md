# Scene editing contract

## Versioning

Every scene write requires the project's last acknowledged `expectedVersion`.
This applies to `POST /scene/edits`, `POST /scene/recompose`, and `PUT /scene`.
One accepted request advances the stored version by one, including a batch of
edits. Pure reducer versions remain useful when applying fixture operations
sequentially. The server assigns the persisted version, including when `PUT`
restores a historical snapshot. Room dimensions come from the project.

A stale write returns HTTP 409 with `SCENE_VERSION_CONFLICT`, `expected`, and
`actual`. The update predicate checks the version inside the existing JSON
column in the same SQL statement that persists the scene. Existing project
rows with valid scene JSON use the same representation and need no migration.
SQLite must support JSON extraction and `UPDATE … RETURNING` (3.35 or later).

The standalone workspace checks the same expected version and stores an
accepted edit in one IndexedDB transaction. [Demo storage](portfolio-demo.md#browser-storage)

The editor acknowledges changes only after the server succeeds. Dragging
previews movement on the mesh and snaps back to the acknowledged location
while the request is pending. The store allows one pending write per project
and ignores obsolete responses after navigation. It reloads canonical state
and clears obsolete history on conflict. Failed undo and redo keep both stacks
and the displayed scene available for retry.

## Geometry and placement

- Dimensions and coordinates use metres. The floor is `y = 0`, `x` runs along
  room width, and `z` runs along depth. The room is centred at `x = z = 0`.
  An item's position is the bottom centre of its catalog box.
- Geometry uses the catalog width, depth, and height multiplied by a uniform
  scale in `(0.01, 10]`. Yaw accepts finite radians around `+Y`. The editor's
  rotation buttons turn by 90 degrees. Add and snapshot replacement accept
  supported scale values. The current editor has no scale control.
- The rotated floor bounds have width `scale × (width × |cos(yaw)| + depth ×
  |sin(yaw)|)` and depth `scale × (width × |sin(yaw)| + depth × |cos(yaw)|)`.
  The complete footprint must fit inside the walls. The bottom and top must
  fit between the floor and ceiling. Tests allow a `0.000001 m` tolerance
  for floating-point computations.
- Add, move, rotate, and replacement validate the resulting item. A snapshot
  validates new and changed furniture and rejects duplicate IDs. Unknown
  catalog references and non-finite geometry cannot be introduced by edits.
  Unchanged legacy values can remain while other work is saved. Recomposition
  preserves legacy locked furniture and surfaces a warning when it cannot
  determine or fit that item's geometry.
- Manual overlaps are allowed, including rugs under furniture and deliberate
  vertical placement. Automatic layout uses conservative axis-aligned floor
  rectangles, avoids occupied rectangles including locked rugs, and skips
  furniture that cannot fit. It keeps nominal wall clearance. It has no physics,
  structural support, walkway, or detailed mesh intersection model.

## Locks and history

A lock protects the item's identity, product, name, position, yaw, and scale.
Move, rotate, swap, and delete reject locked items. Recomposition preserves the
locked item verbatim. A client can unlock it using `LOCK_ITEM`. Undo and redo
may restore a snapshot containing the same item with a different lock flag.
Changing that protected item or omitting it in the same replacement is rejected.
This lets undo of a normal lock operation succeed while history cannot silently
overwrite or remove protected furniture.
