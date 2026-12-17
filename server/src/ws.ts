import http from "http"
import { WebSocketServer, WebSocket } from "ws"
import { v4 as UUID } from 'uuid'
import { z } from 'zod'
import { createGameSession, getGameState, makeGameMove, deleteGameSession,
    createAnalysisSession, startAnalysis, deleteAnalysisSession,
    hasGameSession, hasAnalysisSession, 
    type GameTime,
    gameTimeout,
    analysisTimeout,
    GameResponseType,
    AnalysisResponseType} from "./game.js"

type IdentifiedSocket = WebSocket & {
    connectionId: string
    isAlive: boolean
}

export enum CMD_TYPE {
    GAME = "game",
    ANALYSIS = "analysis",
    PING = "ping"
}

const envSchema = z.object({
    WS_HTTP_PORT: z.coerce.number().int().min(1)
})

const { WS_HTTP_PORT } = envSchema.parse(process.env)

const port = WS_HTTP_PORT
const gameServer = http.createServer()
const wss = new WebSocketServer({ server: gameServer })
const socketsByConnectionId = new Map<string, IdentifiedSocket>()

gameServer.listen(port)

const PING_INTERVAL_MS = 1000 * 30 // 30 seconds
const IDLE_INTERVAL_MS = 1000 * 30 // 30 seconds

const idleTimeout = setInterval(() => {
  wss.clients.forEach((client: WebSocket) => {
    const ws = client as IdentifiedSocket
    const { connectionId: id } = ws

    if (gameTimeout(id)) {
        deleteGameSession(id)
    }
    if (analysisTimeout(id)) {
        deleteAnalysisSession(id)
    }

    if (!hasGameSession(id) && !hasAnalysisSession(id)) {
        ws.terminate()
    }
  })
}, IDLE_INTERVAL_MS)

const heartbeatTimeout = setInterval(() => {
  wss.clients.forEach((client: WebSocket) => {
    const ws = client as IdentifiedSocket

    if (ws.isAlive === false) 
        return ws.terminate()

    ws.isAlive = false
    ws.ping()
  })
}, PING_INTERVAL_MS)

wss.on('connection', (rawWs: WebSocket, req: http.IncomingMessage) => {
    console.log("Client connected from:", req.socket.remoteAddress)

    const ws = rawWs as IdentifiedSocket

    ws.connectionId = UUID()
    ws.isAlive = true

    const { connectionId: id } = ws

    socketsByConnectionId.set(ws.connectionId, ws)

    console.log(`Socket Opened | id: ${id}`)

    ws.send(JSON.stringify({ type: "connected", connectionId: ws.connectionId }))

    const deleteSessions = () => {
        if (hasGameSession(id)) {
            deleteGameSession(id)
        }
        if (hasAnalysisSession(id)) {
            deleteAnalysisSession(id)
        }
    }

    ws.on('pong', () => {
        ws.isAlive = true
    })

    ws.on('message', (data: WebSocket.RawData, isBinary: boolean) => {
        const sendMessage = (s: any) => { ws.send(JSON.stringify(s)) }
        const sendUnknownCmd = () => sendMessage({ error: "unknown command" })
        const sendError = (err: any) => sendMessage({ error: err })

        if (ws.readyState !== WebSocket.OPEN) {
            return
        }

        console.log(data.toString())

        const okMsg = { type: "OK" }

        try {
            console.log(JSON.parse(data.toString()))
            const msgSchema = z.object({
                type: z.enum(Object.values(CMD_TYPE))
            })
            
            const parse = msgSchema.safeParse(JSON.parse(data.toString()))

            if (!parse.success) {
                return sendUnknownCmd()
            }

            const { type: cmdType } = parse.data
            switch (cmdType) {
                case CMD_TYPE.PING:
                    ws.isAlive = true
                    sendMessage({ type: "pong" })
                    break
                case CMD_TYPE.GAME:
                    executeGameCmd(id, parse.data, sendMessage)
                    sendMessage(okMsg)
                    break
                case CMD_TYPE.ANALYSIS:
                    executeAnalysisCmd(id, parse.data, sendMessage)
                    sendMessage(okMsg)
                    break
                default:
                    sendUnknownCmd()
                    break
            }
        } catch (error) {
            console.error(error)
            sendError(error)
        }
    })

    ws.on('close', (code: number, reason: Buffer) => {
        console.log(`Client disconnected: ${code} | ${reason.toString()} | id: ${id}`)

        socketsByConnectionId.delete(ws.connectionId)
        deleteSessions()
    })

    ws.on('error', (error: Error) => {
        console.error(`WebSocket Error: ${error} | id: ${id}`)
        socketsByConnectionId.delete(ws.connectionId)
        deleteSessions()
    })
})     

wss.on('close', () => {
    clearInterval(idleTimeout)
    clearInterval(heartbeatTimeout)
})

export enum GAME_CMD {
    START = "start",
    END = "end",
    GET = "get",
    MAKE_MOVE = "makeMove"
}

const gameSchema = z.object({
    type: CMD_TYPE.GAME,
    cmd: z.enum(Object.values(GAME_CMD)),
    move: z.string().trim().min(1).optional(),
    gameInfo: z.object({
        userColor: z.enum(['w', 'b']),
        times: z.object({
            sides: z.object({
                w: z.coerce.number().int().min(0),
                b: z.coerce.number().int().min(0)
            }).strict(),
            inc: z.object({
                w: z.coerce.number().int().min(0),
                b: z.coerce.number().int().min(0)
            }).strict()
        }).strict().optional()
    }).strict().optional()
})
.refine(g => !!g.move === (g.cmd === GAME_CMD.MAKE_MOVE))
.refine(g => !!g.gameInfo === (g.cmd === GAME_CMD.START))
.strict()

const executeGameCmd = (id: string, cmd: any, send: (msg: any) => void) => {
    const gameCmd = gameSchema.parse(cmd)

    switch (gameCmd.cmd) {
        case GAME_CMD.START:
            const { gameInfo } = gameCmd
            if (!gameInfo) {
                throw Error("No game info in start command")
            }
            const { userColor, times } = gameInfo
            createGameSession(id, userColor, times as GameTime, send)
            break
        case GAME_CMD.END:
            const success = deleteGameSession(id)
            send(JSON.stringify({
                type: success ? GameResponseType.ACK    
                    : GameResponseType.ERROR
            }))
            break
        case GAME_CMD.GET:
            getGameState(id)
            break
        case GAME_CMD.MAKE_MOVE:
            const { move } = gameCmd
            if (!move) {
                throw Error("No move in makeMove command")
            }
            makeGameMove(id, move)
            break
        default:
            throw Error("Invalid type game command")
            break
    }
}

export enum ANALYSIS_CMD {
    START = "start",
    END = "end"
}

const analysisSchema = z.object({
    type: CMD_TYPE.ANALYSIS,
    cmd: z.enum(Object.values(ANALYSIS_CMD)),
    fen: z.string().trim().min(1).optional()
})
.refine(a => !!a.fen === (a.cmd === ANALYSIS_CMD.START))
.strict()

const executeAnalysisCmd = (id: string, cmd: any, send: (msg: any) => void) => {
    const analysisCmd = analysisSchema.parse(cmd)

    switch (analysisCmd.cmd) {
        case ANALYSIS_CMD.START:
            const { fen } = analysisCmd
            if (!fen) {
                throw Error("No fen in start command")
            }
            createAnalysisSession(id, send)
            startAnalysis(id, fen)
            break
        case ANALYSIS_CMD.END:
            const success = deleteAnalysisSession(id)
            send(JSON.stringify({
                type: success ? AnalysisResponseType.ACK 
                    : AnalysisResponseType.ERROR
            }))
            break
    }
}