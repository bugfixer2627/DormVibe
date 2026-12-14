# DormVibe

[**Open the live demo**](https://dormvibe-nine.vercel.app) · [![CI](https://github.com/bugfixer2627/DormVibe/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bugfixer2627/DormVibe/actions/workflows/ci.yml)

DormVibe is a collaborative AI room-personalisation project from the 2026 UNNC 30-Hour AI Hackathon. The team's vision was to help students imagine how a room could support their routines before settling into a new space.

- **Second Prize** at the 2026 UNNC 30-Hour AI Hackathon. [UNNC hackathon announcement](https://www.nottingham.edu.cn/en/Science-Engineering/News/Article.aspx?id=a80aaa0e-0d11-4298-9275-d8256b2778cc&language=en-GB)
- **Most Valuable Business Idea** at the 2026 UNNC 30-Hour AI Hackathon, confirmed by the project owner.

In the full-stack app, discover your Room DNA with an optional lifestyle quiz or choose your design preferences by hand. A locally configured MiniMax instance can turn those preferences into an inspiration image. Enter your room dimensions to open an editable 3D room, with an optional starter layout and personalised furniture recommendations. You can also start from dimensions and go straight to the designer.

## Visual showcase

![Desktop 3D editor showing Cozy Dorm with a selected teal sofa and its item inspector](docs/screenshots/editor-desktop.png)

*Desktop editor with furniture selection and placement controls.*

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/landing.png" width="100%" alt="DormVibe landing page with an Explore Demo button and an illustrated studio floor plan">
      <br><strong>Landing page</strong><br>Start the keyless demo.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/room-dna-profile.png" width="100%" alt="Room DNA results showing the Cozy Scholar profile and its mood, style, energy and function">
      <br><strong>Room DNA</strong><br>See a style profile from the full-stack quiz.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/editor-top-down.png" width="100%" alt="Top-down editor view showing the furniture arrangement in Cozy Dorm">
      <br><strong>Top-down editor</strong><br>Inspect furniture placement from above.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/shopping-list.png" width="100%" alt="Cozy Dorm shopping list with furniture dimensions, catalogue estimates and retailer search buttons">
      <br><strong>Shopping list</strong><br>Review furniture and estimated prices.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/editor-mobile.png" width="280" alt="Mobile Cozy Dorm editor with a 3D room canvas, camera presets and editing toolbar">
  <br><strong>Mobile editor</strong><br>Orbit the room and switch views on a touch screen.
</p>

### AI personalisation and Room DNA

![Start designing screen with options to take a quiz, set preferences manually or skip directly to room design](docs/screenshots/entry-choice-desktop.png)

*Choose an optional style quiz, enter preferences by hand, or start with room dimensions.*

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/edit-room-dna-desktop.png" width="100%" alt="Edit Room DNA form with room atmosphere, main activity, colour palette, furniture density, lighting and budget preferences">
      <br><strong>Editable Room DNA</strong><br>Choose the preferences that guide furniture recommendations and optional concept images.
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/detailed-room-dna.png" width="100%" alt="Detailed questionnaire result showing the Cozy Scholar Room DNA and an MBTI-inspired style prompt">
      <br><strong>Detailed questionnaire</strong><br>See a Room DNA result with an MBTI-inspired design prompt.
    </td>
  </tr>
</table>

## Interactive demo

Choose **Explore Demo** to open Cozy Dorm, Study Studio, or Creative Retreat. No account or credentials are required. Move, rotate, replace, add, remove, or lock furniture, then use undo and redo, camera presets, the shopping list, and PNG export. Edits survive a reload in the same browser. **Reset Demo** asks for confirmation and restores the selected example.

The demo ships sample Room DNA, layouts and recommendation rankings precomputed by the Python implementation. It runs in the browser without credentials, a backend or a generation service. The full-stack app runs live composition and saves signed-in projects to an account. [Demo fixtures and storage](docs/architecture/portfolio-demo.md)

## Key features

- **Room DNA and recommendations.** Choose a quick visual quiz, a detailed quiz with MBTI-inspired style prompts, or manual preferences. Edit and save your choices from Room DNA at any time. The catalogue ranks furniture by cosine similarity against handcrafted style vectors.
- **Automatic room composition.** A Python solver arranges catalogue furniture in a measured room, preserving locked items and skipping pieces it cannot place.
- **Interactive 3D editing.** Edit on desktop or mobile using pointer, touch, or keyboard controls. Bounds and lock checks constrain edits. The editor supports undo, redo, and recovery from concurrent changes.
- **Shopping list.** Read quantities and estimated prices from the current scene and catalogue.
- **Optional concept images.** MiniMax generates a text-to-image concept from selected room and style preferences. The full-stack app previews reference photos locally in the browser. The concept image is a visual reference. The 3D scene is composed separately from room measurements and preferences. Live generation is disabled by default and can be explicitly enabled for registered users in local development.

## Original product vision

The original pitch grew out of student accommodation and roommate decisions. The design prototype asked how a room could support the way a student studies, rests or spends time with friends. The proposal explored how a room photo might eventually help estimate dimensions and start an editable layout. Automated photo analysis and reconstruction remain research ideas. The current room planner uses dimensions the user enters, with a separate text-to-image concept for inspiration.

## Architecture

```mermaid
flowchart LR
  ui["React and TypeScript"]
  editor["3D editor<br/>React Three Fiber and Three.js"]
  scene["Zustand scene state<br/>TypeScript scene reducer"]
  workspace["Shared workspace service"]

  ui --> editor --> scene --> workspace

  subgraph stack["Full-stack mode"]
    api["FastAPI"]
    logic["Python ranking, composition<br/>and scene validation"]
    db["SQLAlchemy"]
    sqlite[("SQLite")]
    pg[("PostgreSQL")]
    api --> logic --> db
    db --> sqlite
    db --> pg
  end

  subgraph demo["Browser-local demo mode"]
    local["Local workspace"]
    fixtures["Starter-room and ranking fixtures"]
    idb[("IndexedDB")]
    local --> fixtures
    local --> idb
  end

  workspace --> api
  workspace --> local
```

[System overview](docs/architecture/system-overview.md) · [Frontend architecture](docs/architecture/frontend-architecture.md) · [Scene editing contract](docs/architecture/scene-editing.md)

## Engineering decisions

1. Handcrafted preference vectors and deterministic placement keep rankings and starter scenes reproducible.
2. Python and TypeScript scene operations share geometry and lock rules covered by a common fixture corpus.
3. An atomic compare-and-set checks the scene version in the same SQL write that persists the next version.
4. The editor tracks the acknowledged scene, allows one pending write per project, and reloads the canonical scene after a conflict.
5. Rendered models use catalogue dimensions. Geometry checks use catalogue dimensions, scale, and yaw to calculate room bounds.
6. IndexedDB checks the demo version and saves the next scene in one read/write transaction.
7. Route-level imports defer the 3D editor bundle until a visitor opens an editor.
8. Paid generation requires explicit local opt-in. Authenticated owner checks guard generated-image retrieval.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router, Zustand, and TanStack Query |
| 3D | Three.js, React Three Fiber, and Drei |
| Backend and storage | FastAPI, Python, SQLAlchemy, SQLite, PostgreSQL, and IndexedDB in the standalone demo |
| Verification | Vitest, pytest, Playwright Core, Ruff, and mypy |

GitHub Actions verifies PostgreSQL transactions and the Docker Compose stack.

## Repository structure

| Path | Purpose |
| --- | --- |
| `apps/web` | Web app, 3D editor, demo service and fixtures, Vitest tests, and Playwright workflows |
| `apps/api` | FastAPI service, Python catalogue and scene solver, fixture generator, and pytest suites |
| `packages/shared-types` | Reserved workspace package with a placeholder export. The shared scene contract is covered by the Python and TypeScript fixture corpus. |
| `infra` | Local Docker Compose configuration |
| `docs` | Architecture, engineering decisions, verification, attribution, and screenshots |

## Installation

Use Node.js 24 and pnpm 11.4.0 from the repository root. GitHub Actions verified the online frozen install and Python 3.12 constrained install. Local verification used Node 24.14.1 and a fresh cache-backed frozen install.

```sh
npm install --global pnpm@11.4.0
pnpm install --frozen-lockfile
```

### Standalone demo

```sh
pnpm -F web exec vite --mode demo
# Stop the dev server before building and previewing, or use a second terminal.
pnpm -F web exec vite build --mode demo
pnpm -F web exec vite preview --mode demo
```

Open the loopback URL printed by Vite and choose **Explore Demo**. The static output is `apps/web/dist-demo/`. [Static deployment plan](DEPLOY.md)

### Full-stack application

Create the environment from the repository root with Python 3.12. These commands use the virtual environment directly, so activation is optional.

**POSIX**

```sh
python3.12 -m venv apps/api/.venv
apps/api/.venv/bin/python -m pip install -c apps/api/constraints-py312.txt -e './apps/api[dev]'
```

**Windows PowerShell**

```powershell
py -3.12 -m venv apps/api/.venv
& ./apps/api/.venv/Scripts/python.exe -m pip install -c apps/api/constraints-py312.txt -e './apps/api[dev]'
```

Use the application defaults for local SQLite and image storage in `apps/api`. The default API origin is `http://localhost:8000/api/v1`. Optional API overrides go in `apps/api/.env` and web overrides go in `apps/web/.env`. Keep `APP_ENV=local` and `LIVE_GENERATION_ENABLED=false`, and leave provider keys blank. [API environment example](apps/api/.env.example)

To try live concept generation in a local full-stack setup, set `LIVE_GENERATION_ENABLED=true`, configure `MINIMAX_API_KEY`, and use a private, randomly generated `JWT_SECRET` as described in the environment example. Restart the API, sign in with a registered account, then use **Generate from preferences** in room setup.

Run `pnpm dev:api` and `pnpm dev:web` in separate terminals. Open [the local frontend](http://localhost:5173/) and use a guest session or create a local account. [Local API health](http://localhost:8000/api/v1/health)

## Testing

GitHub Actions runs the Vitest and pytest suites, PostgreSQL integration tests, and both Chromium browser workflows. It also verifies full and production dependency audits, redacted Gitleaks scans, and Docker Compose startup and project persistence. Run the web checks from the repository root.

```sh
pnpm -F web typecheck
pnpm -F web test
pnpm -F web build
pnpm -F web exec vite build --mode demo
node apps/web/e2e/check-artifact.mjs
```

With the Python virtual environment active, run `python -m ruff check app tests scripts`, `python -m mypy app`, and `python -m pytest -q` from `apps/api`. The QA guide gives the exact browser, advisory, PostgreSQL, and Compose commands. [Quality assurance](docs/architecture/quality-assurance.md)

## Team contributions

DormVibe began as a collaborative university hackathon project.

| Contributor | Original hackathon work |
| --- | --- |
| Aditya Agrawal | UI/UX design, Figma, frontend development, user journeys, repository management and user testing |
| Anson Hwong Lee | Backend development, API integration and recommendation algorithms |
| Miao Chuni | Product ideation, business model and pitch development |
| All team members | Market research and financial modelling |

Subsequent portfolio engineering built on the team's work through editor and persistence improvements, the browser-local demo, and reproducible verification. [Contribution record](docs/Contribution-breakdown.md)

## Limitations

- Demo layouts and rankings are fixed fixtures. Demo edits live in browser storage for the current origin. Undo and redo history lives in the active editor session.
- Furniture geometry is approximate. The editor does not validate physical attachment, structural support, or installation safety.
- Catalogue prices are estimates. Retailer search is an optional external action.
- Live concept generation is disabled by default. The static demo has no live generation or account synchronisation.
- Browser verification covers Chromium on desktop and emulated mobile input. Physical mobile devices, Firefox, and WebKit remain unverified.

## Licence

DormVibe is available under the [MIT licence](LICENSE). The standalone demo includes the DormVibe licence and copyright notice.

The web build includes [third-party notices](apps/web/public/THIRD_PARTY_NOTICES.txt) for bundled libraries and the vendored icon paths.
