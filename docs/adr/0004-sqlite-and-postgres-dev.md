# ADR 0004 — SQLite for native development and PostgreSQL for Compose

**Status** Accepted


**Date** 2026-06-08

SQLite is the native development and local test default. Its JSON and `UPDATE … RETURNING` support is used for the atomic scene version predicate. PostgreSQL 16 with pgvector is the Compose and integration target. The startup path enables the vector extension on PostgreSQL. Projects use a JSON scene column on both databases.

Catalogue embeddings are stored as JSON text and ranked by cosine similarity in Python. The vector extension supports vector-typed style profile data on PostgreSQL. Development startup uses SQLAlchemy `create_all` and a small compatibility patch for older catalogue columns.

SQLite behaviour has local runtime evidence. Hosted CI verifies PostgreSQL transactions and compatibility against a disposable PostgreSQL 16 service. [Quality assurance](../architecture/quality-assurance.md#postgresql-integration)
