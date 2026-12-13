# DormVibe quality assurance

Use Node 24, pnpm 11.4.0, and the constrained Python 3.12 development environment from the [installation instructions](../../README.md#installation). Run frontend commands from the repository root and Python commands from an active API virtual environment.

## Core checks

```sh
pnpm -F web typecheck
pnpm -F web test
pnpm -F web build
pnpm -F web exec vite build --mode demo
node apps/web/e2e/check-artifact.mjs

cd apps/api
python -m pip check
python -m ruff check app tests scripts
python -m mypy app
python -m pytest -q
python scripts/build_demo_fixtures.py
```

The fixture regeneration should reproduce `apps/web/src/features/demo/fixtures.json` byte for byte. The local baseline is 117 frontend tests and 86 backend tests.

## Browser workflows

From the repository root:

```sh
pnpm -F web exec playwright-core install chromium
pnpm -F web exec vite build --mode demo
node apps/web/e2e/check-artifact.mjs
pnpm -F web test:e2e:demo

VITE_API_BASE_URL=http://127.0.0.1:18730/api/v1 pnpm -F web build
pnpm -F web test:e2e:stack
```

On Windows PowerShell, set `$env:VITE_API_BASE_URL = 'http://127.0.0.1:18730/api/v1'` before the normal build and clear it with `Remove-Item Env:VITE_API_BASE_URL` afterward. On a Linux runner that needs browser system libraries, use `pnpm -F web exec playwright-core install --with-deps chromium`.

The demo workflow serves only the standalone output and checks that the API is stopped. Leave port 18730 free for the full-stack suite. It starts and stops a loopback FastAPI process with scratch SQLite storage and a generated test JWT key. Set `DORMVIBE_TEST_PYTHON` if the Python environment is outside PATH, or `DORMVIBE_BROWSER_CHANNEL=chrome` to test with an installed Chrome channel. An absolute private path in `DORMVIBE_QA_ARTIFACTS` retains screenshots and the network trace outside the repository.

For optional compatibility smoke tests, run `pnpm -F web exec playwright-core install firefox webkit` and `pnpm -F web test:e2e:compatibility`. WebKit automation is separate from Safari testing on Apple hardware.

## Dependency advisories

From the repository root:

```sh
pnpm audit --json
pnpm audit --prod --json
python apps/api/scripts/audit_npm_osv.py

python -m venv /tmp/dormvibe-audit
/tmp/dormvibe-audit/bin/python -m pip install 'pip-audit==2.10.0'
/tmp/dormvibe-audit/bin/python -m pip_audit --no-deps --disable-pip --strict -r apps/api/constraints-py312.txt
```

On Windows, create the audit environment in an isolated path and call its `Scripts/python.exe` for the last two commands. The official registry audits await hosted execution. The independent npm OSV and PyPI advisory checks have local results. The [CI workflow](../../.github/workflows/ci.yml) also runs a mandatory checksum-verified, redacted Gitleaks scan of the source and reachable history.

## PostgreSQL integration

Use the dedicated disposable PostgreSQL 16 service with pgvector described in the [CI workflow](../../.github/workflows/ci.yml). The test runner accepts only a loopback URL for the `dormvibe_qa` database and creates an isolated schema per test. With the service started and its test URL in `DORMVIBE_QA_POSTGRES_URL`, run from `apps/api`:

```sh
python -m pytest -q tests/postgres_integration.py tests/test_scene_persistence.py \
  tests/test_recompose_endpoint.py tests/test_auth_refresh.py
```

The job checks startup, catalogue, guest and registered accounts, existing database representation, refresh rollback, and exactly one accepted write for each of three controlled scene races. Local PostgreSQL runtime verification remains pending.

## Docker smoke

On a host with Docker Compose, use a dedicated test project with the loopback development ports free:

```sh
docker compose -p dormvibe-qa -f infra/docker-compose.yml up --build --wait --wait-timeout 120
curl -fsS http://127.0.0.1:5173/
curl -fsS http://127.0.0.1:8000/api/v1/health
docker compose -p dormvibe-qa -f infra/docker-compose.yml exec -T api sh -ec 'test "$(id -u)" != 0 && test -w /data/storage'
docker compose -p dormvibe-qa -f infra/docker-compose.yml down --volumes --remove-orphans
```

The [hosted smoke job](../../.github/workflows/ci.yml) also creates and retrieves a synthetic guest project. The teardown removes the disposable test project's resources. Docker build and runtime verification await that job.
