# Architecture

## System overview

```text
Browser
  |
  | HTTPS static requests
  | WSS /ws/
  v
nginx
  |-- /                  -> built React SPA and public files
  |-- /SandalBotV2-windows-x86-64.exe
  |-- /SandalBotV2-linux-x86-64
  `-- /ws/               -> Node WebSocket server
                              |
                              | stdin/stdout, UCI protocol
                              v
                        Engine child process
```

During local development, the browser connects to Vite on port 3000. Vite proxies `/ws` and both SandalBot binary paths to the development nginx service. Production nginx serves the compiled SPA directly and proxies WebSockets to the server.

## Components

### React client

The client is a BrowserRouter SPA with routes for:

- `/` — product overview, Lichess ratings, engine download and external links
- `/play` — side/time selection, an interactive engine game, and client-side premoves
- `/analysis` — arbitrary FEN analysis and piece placement
- `/watch` — current and recent Lichess game embeds
- `/about` — engine implementation notes

The client maintains presentation state with React and chess state with `chess.js`. `react-chessboard` renders the play and analysis boards. The shared `useChessSocket` hook:

- derives `ws:` or `wss:` from the page protocol;
- connects to the same host at `/ws/`;
- sends the route's initial command on open;
- passes responses to the current component callback; and
- exposes send/reconnect helpers.

The play board can queue premoves locally while SandalBot is moving. Premoves are displayed on the board, validated against a separate premove position, and attempted in order after each engine move. Invalid queued moves are discarded, and a right click clears the queue.

### nginx

nginx has three responsibilities:

1. serve the production SPA and provide fallback routing to `index.html`;
2. serve Windows and Linux SandalBot binaries downloaded from GitHub releases; and
3. upgrade and proxy `/ws/` to the Node server.

The WebSocket proxy enables long-lived connections with:

- HTTP/1.1 upgrade headers;
- one-hour read/send timeouts;
- forwarded host and client address headers; and
- a request limit of 10 requests/second with a burst of 20.

### Node WebSocket server

`server/src/ws.ts`:

- validates `WS_HTTP_PORT` at startup;
- creates an HTTP server and attaches `ws`;
- assigns each connection a UUID;
- sends a `{ type: "connected", connectionId }` greeting;
- validates incoming JSON with Zod;
- dispatches game, analysis, and ping commands;
- runs heartbeat checks every 15 seconds; and
- removes inactive sessions every 15 seconds.

Session maps are keyed by WebSocket connection ID. A connection can currently hold a game session and an analysis session, although the client uses them on separate routes and connections.

### Game and analysis services

`server/src/game.ts` contains the core domain behavior:

- `Game` owns a chess position, clocks, move history, and engine turn.
- `AnalysisEngine` owns a UCI process and streams parsed `info` lines.
- `UCIEngine` starts the binary at `/engines/engine`, exchanges newline-delimited UCI commands, and parses stdout line by line.

The process is initialized with:

```text
isready
setoption name Hash value 64
```

Game move generation uses `go wtime ... btime ... winc ... binc ...`. Analysis uses `go` until stopped or the session ends.

## Request flow

### Engine game

1. The client sends `game/start` with a valid FEN, user color, side times, and increments.
2. The server validates the message and time ranges.
3. The server starts a `Game` and UCI engine process.
4. Once the engine reports ready, the server acknowledges the start with the game state.
5. If the engine's side moves first, it emits `engine move`.
6. The client may queue legal premoves while the engine is moving; these remain client-side until the server returns to the user's turn.
7. Each user move receives an `ack` state, followed later by an `engine move` state.
8. `game/end`, disconnect, game-over cleanup, or timeout terminates the engine process and session.

### Analysis

1. The client sends `analysis/start` with a FEN.
2. The server replaces any prior analysis process for the connection.
3. The server acknowledges and starts unrestricted UCI search.
4. Each complete parsed UCI `info` record is emitted as `info`.
5. The client converts the UCI move list to SAN and normalizes the evaluation to White's perspective.
6. A position update sends `analysis/end` followed by a new `analysis/start`.

## State and failure behavior

- Sessions are in-memory, not durable or shared between server replicas.
- A server restart discards all active games and analyses.
- A socket without a game or analysis session is terminated during cleanup.
- Game and analysis idle checks run separately:
  - analysis inactivity limit: 60 seconds;
  - game timeout follows the user's remaining server-tracked clock.
- WebSocket heartbeat failures terminate stale connections.
- Closing a socket ends its game and analysis processes.
- Client and server both perform chess/FEN validation, but the server remains authoritative for engine moves and game state.

## Docker image stages

The root `Dockerfile` builds:

- `repo_binaries` — downloads the latest Linux and Windows SandalBot release assets
- `server` — Node runtime plus compiled TypeScript and `/engines/engine`
- `static_build` — Vite production assets
- `nginx` — production static site, certificate mount target, and both engine downloads
- `nginx_dev` — same role with a generated localhost self-signed certificate
- `server_tests` — Playwright test environment with engine binaries

The Linux release asset is copied to `/engines/engine` with executable permissions for the server and test images. Both release assets are copied into nginx's static root for browser downloads. Docker builds no longer compile SandalBot or Stockfish.

Because the download URLs use `releases/latest`, rebuilding can fetch a newer engine without a repository change. Pin a release tag instead when reproducible production images are required.

## Scaling constraints

Horizontal scaling is limited by:

- process-local game/analysis maps;
- one engine child process per session;
- CPU-intensive searches; and
- no shared state or reconnection resume token.