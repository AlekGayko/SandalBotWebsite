# Server and WebSocket API

## Transport

The application server exposes one WebSocket endpoint:

```text
Production: wss://<host>/ws/
Vite dev:   ws://localhost:3000/ws/
Direct TLS: wss://localhost/ws/
```

All application messages are JSON text frames. The server immediately sends:

```json
{
  "type": "connected",
  "connectionId": "6a48c8be-..."
}
```

There are two HTTP download routes:

```text
GET /SandalBotV2-windows-x86-64.exe
GET /SandalBotV2-linux-x86-64
```

nginx returns the corresponding binary downloaded from the latest `AlekGayko/SandalBotV2` GitHub release, or `404` if it is unavailable. Downloads are static files and do not use the WebSocket server.

## Message validation

The server validates every frame's top-level `type`. Supported values:

- `ping`
- `game`
- `analysis`

Invalid envelopes generally return:

```json
{
  "type": "error",
  "error": "unknown command"
}
```

Malformed JSON or schema/operation errors are returned as an `error` response. The serialized `error` field may be a string or an object depending on the thrown value, so clients should branch on `type` and treat `error` as diagnostic rather than a stable machine-readable error code.

## Ping

### Application ping

Request:

```json
{ "type": "ping" }
```

Response:

```json
{ "type": "pong" }
```

The server also uses WebSocket protocol ping/pong every 15 seconds. A connection that does not answer the heartbeat is terminated.

## Game commands

All game commands use `type: "game"`.

### Start a game

```json
{
  "type": "game",
  "cmd": "start",
  "gameInfo": {
    "userColor": "w",
    "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "times": {
      "sides": {
        "w": 300000,
        "b": 300000
      },
      "inc": {
        "w": 3000,
        "b": 3000
      }
    }
  }
}
```

Rules:

- `userColor` is `w` or `b`.
- `fen` must pass the server's FEN parser.
- times are milliseconds.
- each side time must be 500–600,000 ms.
- each increment must be 0–15,000 ms.
- `times` is optional at the schema level, but current `Game` construction expects a complete `GameTime`; clients should always send it.

Starting a new game on a connection ends the prior game session for that connection.

Typical response:

```json
{
  "type": "ack",
  "state": {
    "moves": [],
    "turn": "w",
    "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "engineColor": "b",
    "times": {
      "sides": {
        "w": 300000,
        "b": 300000
      },
      "inc": {
        "w": 3000,
        "b": 3000
      }
    },
    "result": {
      "isGameOver": false,
      "isCheckmate": false,
      "isDraw": false,
      "isDrawByFiftyMoves": false,
      "isInsufficientMaterial": false,
      "isStalemate": false,
      "isThreefoldRepetition": false
    }
  }
}
```

If the engine has the first turn, an `engine move` response follows the acknowledgement.

### Make a move

```json
{
  "type": "game",
  "cmd": "makeMove",
  "move": "e2e4"
}
```

The server accepts a move understood by chess.js. UCI and SAN inputs used by the existing client/tests include `e2e4` and `e4`.

Responses:

1. an `ack` containing state after the user's move;
2. after search, an `engine move` containing state after the engine's move.

The `moves` array contains SAN history. The final element is the most recently played move.

### Get state

```json
{
  "type": "game",
  "cmd": "get"
}
```

Response:

```json
{
  "type": "ack",
  "state": {
    "...": "full GameState object"
  }
}
```

If no session exists, the current implementation returns `{ "type": "ack", "state": null }`.

### End a game

```json
{
  "type": "game",
  "cmd": "end"
}
```

Response:

```json
{ "type": "ack" }
```

or `{ "type": "error" }` if no session/process could be ended successfully.

## Game response types

| Type | Meaning |
| --- | --- |
| `ack` | command/state accepted |
| `engine move` | engine completed and played a move |
| `error` | validation, state, engine, or command failure |

The frontend is responsible for applying engine moves to its local chess.js model and keeping its display clock synchronized from response state.

`timeout` and `engine timeout` are currently declared response enum values, but the server's timeout exceptions are `Error` objects and are compared directly with enum strings. Until that implementation is corrected, timeout paths should be expected to return the generic `error` type.

The frontend also supports premoves entirely on the client. Premove moves are queued while it is the engine's turn and are sent through the standard `makeMove` command only after the engine response makes it the user's turn. There is no premove-specific server command.

## Analysis commands

### Start or replace analysis

```json
{
  "type": "analysis",
  "cmd": "start",
  "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
}
```

The server acknowledges:

```json
{ "type": "ack" }
```

Then it streams:

```json
{
  "type": "info",
  "info": {
    "depth": 24,
    "score": {
      "type": "cp",
      "value": 16
    },
    "pv": [
      "e2e4",
      "e7e5",
      "g1f3"
    ]
  }
}
```

- `depth` is a non-negative integer.
- `score.type` is `cp` or `mate`.
- `score.value` is the engine's signed numeric value for the side being searched.
- `pv` contains UCI moves.
- Incomplete UCI records or records missing any required parsed field are ignored.

The server sends multiple `info` messages as depth increases. Clients should replace, not append, displayed principal-variation state with each new complete record.

### End analysis

```json
{
  "type": "analysis",
  "cmd": "end"
}
```

Response:

```json
{ "type": "ack" }
```

or `{ "type": "error" }` if no analysis session could be ended.

## Error and lifecycle examples

Invalid command shape:

```json
{
  "type": "game",
  "cmd": "makeMove"
}
```

Result:

```json
{
  "type": "error",
  "error": {
    "name": "ZodError",
    "...": "..."
  }
}
```

Sessions are cleaned up when:

- the client explicitly sends `end`;
- the connection closes;
- the heartbeat fails;
- the game is over;
- the user game clock expires; or
- an analysis session reaches 60 seconds without interaction.

Cleanup is checked every 15 seconds, so termination is not instantaneous.

## Minimal client

```ts
const socket = new WebSocket(`wss://${location.host}/ws/`)

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data)

  if (message.type === "connected") {
    socket.send(JSON.stringify({
      type: "analysis",
      cmd: "start",
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    }))
  }
})
```

For local Vite development, use `ws://localhost:3000/ws/`; on an HTTPS production page, use the `wss:` version.
