# SandalBot Website

SandalBot Website is a React application for presenting, playing, and analyzing with a C++ UCI chess engine. The application includes:

- a landing page with live Lichess ratings;
- a play mode against the server-side engine with client-side premoves;
- an analysis board with streaming depth, evaluation, and principal variation;
- a Lichess game viewer;
- a technical explanation of SandalBot; and
- downloadable Windows and Linux engine binaries.

## Documentation

- [Architecture](docs/architecture.md)
- [Development](docs/development.md)
- [Server and WebSocket API](docs/server-api.md)
- [Testing and CI](docs/testing-and-ci.md)
- [Production deployment](docs/production.md)

## Stack

- **Client:** React, TypeScript, Vite, React Router, chess.js, react-chessboard
- **Server:** Node.js, TypeScript, `ws`, chess.js, Zod, UCI child processes
- **Edge:** nginx
- **Engine/tooling:** SandalBot GitHub release binaries, UCI
- **Tests:** Playwright
- **Delivery:** Docker, Docker Compose, GitHub Actions

## Quick start

Requirements:

- Docker Desktop or Docker Engine with the Compose plugin
- Git

Create the development stack from the repository root:

```powershell
docker compose --env-file test.env -f docker-compose.yml -f docker-compose.local.yml up --build
```

Open:

- client: `http://localhost:3000`
- HTTPS/nginx: `https://localhost`

The development nginx certificate is self-signed. The Vite development server proxies `/ws`, `/SandalBotV2-windows-x86-64.exe`, and `/SandalBotV2-linux-x86-64` to nginx, so normal development use does not require bypassing the certificate in the browser.

To stop the stack:

```powershell
docker compose --env-file test.env -f docker-compose.yml -f docker-compose.local.yml down
```

## Repository layout

```text
.
|-- client/                 React/Vite application
|-- server/                 WebSocket server and Playwright suites
|   |-- src/                Runtime code and unit-level tests
|   `-- e2e/                nginx-to-WebSocket integration tests
|-- docs/                   Project documentation
|-- nginx/nginx.conf        Static site and WebSocket reverse proxy
|-- Dockerfile              Multi-stage client, server, nginx, and test images
|-- docker-compose.yml      Production service topology
|-- docker-compose.local.yml
|                           Development and test overrides
`-- .github/workflows/CI.yml
                            Backend CI workflow
```

## Common commands

Build and test the full Docker setup:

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

Build and lint the client without Docker:

```powershell
Set-Location client
npm ci
npm run build
npm run lint
```

## Security and operations

- Keep `secrets/ssl/` and all private certificates/keys out of commits.
- The WebSocket service is stateful and keeps one game and/or analysis session per connection in process memory.
- The current server has no authentication. Treat `/ws/` as a public, engine-CPU-consuming endpoint.
- The engine child process, WebSocket session, and timeout cleanup are tied to the server process; restarting the server ends active games and analyses.
- Docker downloads the latest published SandalBot release binaries from GitHub during image builds; it does not compile SandalBot or Stockfish.

See [Production deployment](docs/production.md) before exposing the service publicly.
