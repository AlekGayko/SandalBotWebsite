# Development

## Prerequisites

Recommended:

- Docker Desktop with Compose v2
- Git

For direct client/server work without Docker:

- Node.js 26.x
- npm
- a UCI engine available at `/engines/engine` for server execution

The Docker workflow is preferred because it downloads the published Linux SandalBot release and supplies the Linux runtime expected by the server. No C++ compilation or Stockfish source build is required.

## Start the local stack

From the repository root:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  up --build
```

This starts:

- `frontend_dev` at `http://localhost:3000`
- `nginx` at `https://localhost:443`
- `server` on the private Compose network
- `server_tests` when explicitly targeted or started by an all-services `up`

The `server_tests` service is an image that runs Playwright and exits. For interactive development, omit it:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  up --build frontend_dev nginx
```

## Local environment values

`test.env` supplies the development/test topology:

| Variable | Meaning | Current value |
| --- | --- | ---: |
| `WS_HTTP_PORT` | Server listen port and nginx upstream port | `80` |
| `NGINX_HTTPS_PORT` | nginx container HTTPS port | `443` |
| `NGINX_HOST_HTTPS_PORT` | published HTTPS host port | `443` |
| `NGINX_HTTP_PORT` | nginx internal HTTP port used by configuration/health checks | `80` |
| `NGINX_HOST_HTTP_PORT` | reserved host HTTP mapping value | `8080` |
| `DOMAIN_NAME` | nginx server name | `localhost` |

## Frontend development

`frontend_dev` mounts:

- `client/src`
- `client/public`
- package manifests
- Vite configuration
- `index.html`
- ESLint configuration

Vite watches these directories and refreshes the browser. Use the port 3000 client so WebSocket and download requests stay same-origin and pass through Vite's proxies.

For direct frontend development:

```powershell
Set-Location client
npm ci
npm run dev -- --host 0.0.0.0
```

When Vite runs outside Docker, the proxy target `https://nginx:443` is only resolvable if the hostname is made available (for example through a hosts/DNS configuration or by changing the local target). The containerized workflow is recommended.

Useful client commands:

```powershell
npm run build
npm run lint
npm run preview
```

## Backend development

Compile the server:

```powershell
Set-Location server
npm ci
npx tsc
```

The compiled entry point is `server/dist/ws.js`. Direct execution requires:

```powershell
$env:WS_HTTP_PORT = "8081"
node dist/ws.js
```

and an executable UCI binary at `/engines/engine`. This absolute Linux/container path means direct server execution on Windows requires either a compatible path arrangement or running the server in Docker.

## Rebuild behavior

Use `--build` after changing:

- root `Dockerfile`;
- package manifests/locks when node_modules are not being refreshed;
- nginx configuration;
- engine release URLs or binary names; or
- a production target.

Mounted client source generally hot-reloads without a rebuild. Dependency changes can require rebuilding or recreating the `frontend_node_modules` volume:

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  build frontend_dev
```

## View logs

```powershell
docker compose --env-file test.env `
  -f docker-compose.yml `
  -f docker-compose.local.yml `
  logs -f frontend_dev

docker compose ... logs -f server
docker compose ... logs -f nginx
```

PowerShell continuation can be used as shown in the other commands; do not omit the two `-f` arguments when substituting service log commands.

## Working with WebSockets

Use:

```text
ws://localhost:3000/ws/
```

for local browser/Vite development, or:

```text
wss://localhost/ws/
```

for direct nginx testing. Direct nginx development uses a self-signed certificate, so command-line clients must trust or explicitly permit it.

See [Server and WebSocket API](server-api.md) for complete request examples.

## Common development checks

1. Confirm `frontend_dev` and `nginx` report healthy/running.
2. Open the play page, start a game, and verify premoves can be queued while SandalBot is moving.
3. Open the analysis page and confirm depth/evaluation updates arrive.
4. Test both download routes:
   - `http://localhost:3000/SandalBotV2-windows-x86-64.exe`
   - `http://localhost:3000/SandalBotV2-linux-x86-64`
5. Check the browser console and the `server`/`nginx` logs for connection errors.
