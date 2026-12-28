# Testing and CI

## Test stack

The backend uses Playwright as the runner for:

- `server/src/tests` — engine and game-domain tests
- `server/e2e` — real WebSocket tests through nginx and the Docker server

`server/playwright.config.ts` defines two projects:

- `backend unit tests`
- `backend e2e`

Despite the project name, the first suite directly tests real `UCIEngine`, `Game`, and `AnalysisEngine` classes rather than mocked units.

## What is covered

### Engine/domain suite

- UCI child process readiness
- engine shutdown
- timed and clock-based move generation
- infinite analysis start/stop
- FEN set/get behavior
- game creation and user moves
- engine replies and engine-first games
- streaming analysis acknowledgement/info

### WebSocket end-to-end suite

- connection greeting and connection UUID
- protocol ping/pong
- idle socket cleanup
- game start/end
- state retrieval
- user and engine moves
- engine-first play
- multi-turn game simulation
- checkmate cleanup
- analysis start/end and streaming
- analysis inactivity timeout

## Run backend tests

The supported workflow uses Docker so the engine, server, nginx, TLS, and Playwright use the same network:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  build nginx server server_tests

docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  up --exit-code-from server_tests server_tests
```

The `server_tests` container:

- targets nginx at `wss://nginx:443/ws/`;
- accepts the generated development certificate with `rejectUnauthorized: false`;
- runs the configured Playwright projects;
- writes the HTML report to `server/playwright-report` through a bind mount.

The test engine is the Linux SandalBot binary downloaded from the latest GitHub release during the Docker image build. It is not compiled as part of the test job.

Afterward, tear down the environment:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  down --remove-orphans
```

## Run client checks

```powershell
Set-Location client
npm ci
npm run build
npm run lint
```

Current repository CI does not run the client build or client lint. Run them locally or add a frontend job before relying on them as merge requirements.

Premove behavior is frontend-only and currently is not covered by automated browser tests. CI's Docker build verifies that the release download URLs return successfully because the Dockerfile uses `curl -fL`, but it does not verify checksums or executable behavior beyond the backend test suite.

## Run Playwright directly

Direct Playwright execution is possible from `server`, but requires:

- the engine at `/engines/engine`;
- a running nginx/server stack;
- `NGINX_HTTPS_PORT` in the process environment; and
- the nginx test hostname resolving from the process.

Example inside the prepared container environment:

```sh
npx playwright test
```

Run one project:

```sh
npx playwright test --project="backend e2e"
npx playwright test --project="backend unit tests"
```

## Reports and diagnostics

The reporter is configured as `html`.

CI uploads `server/playwright-report/` as an artifact named `playwright-report` for 30 days. The upload runs even if an earlier step failed, unless the workflow is canceled.

For a failed local run:

```sh
npx playwright show-report
```

Inspect server output as well:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  logs server nginx
```

## CI workflow

`.github/workflows/CI.yml` runs on:

- pull requests targeting `main` or `master`; and
- manual dispatch.

Pushes directly to `main` or `master` do not currently trigger this workflow.

The `backend-tests` job:

1. checks out the repository;
2. builds `nginx`, `server`, and `server_tests`;
3. starts the stack and waits for `server_tests` to exit;
4. fails if the test process exits non-zero;
5. uploads the Playwright report; and
6. always runs Compose shutdown.

CI settings:

- Ubuntu latest runner
- 60-minute job timeout
- Playwright workers: 1 (`CI` environment variable)
- retries: 2
- `test.only` forbidden
- trace on first retry

## Reproducing CI

The closest local equivalent is:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  build nginx server server_tests

docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  up --exit-code-from server_tests server_tests
```

Set `CI=1` if testing CI retry/worker behavior specifically.

## Test timing and reliability

Some suites intentionally wait for engine work and lifecycle cleanup:

- WebSocket idle timeout test: up to about 35 seconds
- analysis idle timeout: about 60–75 seconds
- game timeout/cleanup tests: up to about 30 seconds
- engine move checks: up to 20 seconds

Avoid shortening these timeouts without also understanding the 15-second cleanup interval. Engine depth and move selection may vary, so tests validate legal moves, state transitions, and response types rather than a fixed move.

Because the test image uses the latest published engine release, test results can change after a new SandalBot release even when this repository has not changed.