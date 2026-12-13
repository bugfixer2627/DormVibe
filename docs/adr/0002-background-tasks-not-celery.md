# ADR 0002 — Synchronous composition

**Status** Accepted


**Date** 2026-06-07

Keep deterministic room composition inside the FastAPI request. Recomposition returns the new versioned scene directly, with a conflict response when the caller's version is stale. The application has no Celery, Redis, polling job API, or WebSocket job lifecycle.

FastAPI background tasks were considered for future time-consuming work. Any move to asynchronous jobs needs a separate decision about retries, idempotency, and progress reporting. The optional concept image endpoint remains a request-response workflow with a provider timeout. [Scene editing contract](../architecture/scene-editing.md)
