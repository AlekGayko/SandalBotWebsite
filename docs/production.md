# Production deployment

## Production shape

The production Compose topology is:

```text
Internet
  |
  | HTTPS host port
  v
nginx container
  |-- serves client/dist
  |-- serves SandalBotV2-windows-x86-64.exe
  |-- serves SandalBotV2-linux-x86-64
  `-- proxies WSS /ws/ to server:${WS_HTTP_PORT}
                         |
                         `-- UCI engine child process
```

The `nginx` image builds the client at image-build time and serves the Windows/Linux SandalBot release assets. The server receives the Linux asset as `/engines/engine`. The server is not directly published; it is reachable only on the Compose network.

All engine binaries are downloaded from the latest GitHub release of `AlekGayko/SandalBotV2` during the Docker build. The project does not compile SandalBot or Stockfish in the image pipeline.

## Required configuration

Create an environment file outside source control with:

```dotenv
WS_HTTP_PORT=80

NGINX_HTTPS_PORT=443
NGINX_HOST_HTTPS_PORT=443
NGINX_HTTP_PORT=80
NGINX_HOST_HTTP_PORT=80

DOMAIN_NAME=sandalbot.example
```

The values must match:

- the nginx internal TLS listen port;
- the externally published host port;
- the server's WebSocket port; and
- certificate/DNS names.

`NGINX_HOST_HTTP_PORT` is included in the environment but is not currently used to publish an HTTP port in the base Compose file. Add an explicit HTTP mapping if production HTTP redirects are required outside an upstream load balancer.

## TLS files

The production `nginx` service mounts:

```text
./secrets/ssl -> /etc/ssl
```

The nginx template expects:

- `/etc/ssl/sandalbot_app_chain.crt`
- `/etc/ssl/sandalbot_app.key`

Requirements:

- the certificate must cover `DOMAIN_NAME` and any aliases in use;
- the chain file must be in an order accepted by nginx;
- file permissions must allow the container to read the files;
- private keys must never be committed or copied into built public image layers.

The development override generates a self-signed localhost certificate at image build time and removes the production secrets volume. Do not use the `nginx_dev` image for production.

## Build and start

From the repository root:

```powershell
docker compose --env-file production.env build
docker compose --env-file production.env up -d
```

Inspect state:

```powershell
docker compose --env-file production.env ps
docker compose --env-file production.env logs -f nginx server
```

Stop:

```powershell
docker compose --env-file production.env down
```

## Pre-deployment checks

1. Confirm the expected GitHub release assets exist for the Windows and Linux names used by the Dockerfile.
2. Build all production images without cache when a new latest engine release should be captured or base dependencies changed.
3. Confirm the certificate/key match and is valid for the hostname.
4. Verify `https://<host>/` serves the SPA.
5. Verify an unknown SPA route falls back to `index.html`.
6. Verify both binary routes return `application/octet-stream` with acceptable content lengths.
7. Connect to `wss://<host>/ws/` and confirm the `connected` greeting.
8. Start analysis and confirm `info` frames arrive.
9. Start and end a game, including an engine reply and client-side premove execution.
10. Confirm nginx and server container health checks are passing.
11. Run the backend CI/e2e workflow against the same image definitions.

## Updating

Build and recreate changed services:

```powershell
docker compose --env-file production.env build nginx server
docker compose --env-file production.env up -d nginx server
```

Because sessions are in memory, replacing `server` ends every active game and analysis. Perform updates during a low-traffic window or introduce a reconnect/resume mechanism before zero-downtime expectations.

## Engine release pinning

The root `Dockerfile` currently downloads:

```text
https://github.com/AlekGayko/SandalBotV2/releases/latest/download/SandalBotV2-linux-x86-64
https://github.com/AlekGayko/SandalBotV2/releases/latest/download/SandalBotV2-windows-x86-64.exe
```

`latest` makes an image rebuild capable of changing the engine version without a repository commit. Pin a specific release tag in both URLs when reproducible deployments are required. Rebuild without relying on stale Docker cache after publishing or selecting a different engine release.

## Resource and availability considerations

- Each game/analysis starts an engine process.
- Search is CPU-heavy and can consume a full worker thread or more.
- Sessions are not shared or resumable.
- nginx rate limiting is request-based, not an engine CPU quota.
- There is no WebSocket authentication.
- Logs can contain incoming command frames, FENs, and connection addresses.
- The server currently depends on a single UCI process path.
- Engine availability and image builds depend on GitHub release availability.

For a public deployment, apply:

- container CPU and memory limits;
- reverse-proxy/load-balancer connection limits;
- abuse monitoring and alerting;
- log retention/redaction;
- TLS renewal automation;
- regular image/source dependency updates; and
- a documented maximum concurrent analysis/game count.

## Backups and persistence

The application has no database and active state is not persistent. The items that require backup are deployment-specific:

- certificate/private-key material;
- production environment values;
- the selected GitHub release/tag metadata; and
- any external observability configuration.

Store secrets in an appropriate secret manager or encrypted deployment system rather than the repository.

## Rollback

Prefer immutable image tags or recorded image digests. A safe rollback requires:

1. stop/redeploy the previous `nginx` and `server` images together if the protocol changed;
2. retain the matching client/server and release-binary image set;
3. expect active WebSocket sessions to end during restart; and
4. rerun the smoke checks above.
