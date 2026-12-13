# Standalone demo deployment

The public portfolio deployment serves the keyless, browser-local demo from `main`. [Open the live demo](https://dormvibe-nine.vercel.app)

## Vercel project configuration

Use the repository root as the project **Root Directory**. It contains the pnpm workspace manifests, lockfile, Node engine requirement, and [Vercel configuration](vercel.json).

| Setting | Value |
| --- | --- |
| Framework preset | Other |
| Node.js | 24.x, selected by the root [package manifest](package.json) |
| Package manager | pnpm 11.4.0, explicitly selected by both build commands |
| Dependency installation | `npm exec --yes --package=pnpm@11.4.0 -- pnpm install --frozen-lockfile` |
| Standalone build | `pnpm -F web exec vite build --mode demo`, followed by the static artifact check |
| Published output | `apps/web/dist-demo/` |
| Runtime services and build-time environment variables | None required |

The normal production build emits `apps/web/dist/` for use with FastAPI. Keep the portfolio project on the standalone output path. Hash routes such as `#/demo/cozy-dorm/editor` work with static serving. The Vite build emits relative asset paths for root and trailing-slash subdirectory hosting. Vercel project rewrites and serverless functions are unnecessary. [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

## Verify the static output

Use the [local installation instructions](README.md#installation), then run the standalone build, artifact checker, and demo Chromium workflow described in the [QA guide](docs/architecture/quality-assurance.md#browser-workflows). Serve only `apps/web/dist-demo/`. Verify the hash route and a refresh. The offline flow uses browser storage and bundled fixtures. The API, generated-image routes, account services, provider credentials, and a public database are unnecessary for deployment.

Production verification covered the online frozen install, the static artifact inventory, and anonymous browser interactions on the public domain. Preview deployments retain Vercel Authentication.
