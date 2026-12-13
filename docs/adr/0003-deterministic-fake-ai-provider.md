# ADR 0003 — Deterministic local providers and ranking

**Status** Accepted for the original AI adapter. The live concept endpoint uses the separate policy below.


**Date** 2026-06-08

The generic AI adapter has a deterministic fake provider for local development. It can produce repeatable outputs without network access. The recommendation and composition paths operate independently. They use handcrafted vectors, Python cosine similarity, and a deterministic layout solver.

The current concept image route calls MiniMax only when live generation is explicitly enabled in local development and the caller is eligible. By default the UI shows that generation is unavailable and offers continued room setup. The public standalone build uses bundled starter-room fixtures and carries no concept route. [System overview](../architecture/system-overview.md) · [Demo fixture generation](../architecture/portfolio-demo.md#regenerate-the-examples)
