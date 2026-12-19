import http from "http"
import { WebSocketServer, WebSocket } from "ws"
import { v4 as UUID } from 'uuid'
import { z } from 'zod'
import { CMD_TYPE, GAME_CMD, ANALYSIS_CMD } from "./enums.js"
import { createGameSession, getGameState, makeGameMove, deleteGameSession,
    createAnalysisSession, startAnalysis, deleteAnalysisSession,
    hasGameSession, hasAnalysisSession, 
    type GameTime,
    gameTimeout,
    analysisTimeout,
    GameResponseType,
    AnalysisResponseType} from "./game.js"
import { FenParser } from "@chess-fu/fen-parser"

type IdentifiedSocket = WebSocket & {
    connectionId: string
    isAlive: boolean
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

const PING_INTERVAL_MS = 1000 * 15 // 30 seconds
const IDLE_INTERVAL_MS = 1000 * 15 // 30 seconds

const idleTimeout = setInterval(() => {
  wss.clients.forEach((client: WebSocket) => {
    try {
        const ws = client as IdentifiedSocket
        const { connectionId: id } = ws

        if (gameTimeout(id) || !getGameState(id)) {
            console.log('Closing game: ', id)
            if (gameTimeout(id)) {
                console.log('timeout: ', id)
            }
            deleteGameSession(id)
        }
        if (analysisTimeout(id)) {
            console.log('Closing analysis: ', id)
            deleteAnalysisSession(id)
        }

        if (!hasGameSession(id) && !hasAnalysisSession(id)) {
            console.log('Closing socket: ', id)
            ws.terminate()
        }
    } catch (error) {
        console.error(error)
    }
  })
}, IDLE_INTERVAL_MS)

const heartbeatTimeout = setInterval(() => {
  wss.clients.forEach((client: WebSocket) => {
    try {
        const ws = client as IdentifiedSocket

        if (ws.isAlive === false) 
            return ws.terminate()

        ws.isAlive = false
        ws.ping()
    } catch (error) {
        console.error(error)
    }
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
        const sendMessage = (s: any) => { 
            //console.log('returning: ', s)
            ws.send(JSON.stringify(s)) 
        }
        const sendUnknownCmd = () => sendMessage({ type: "error", error: "unknown command" })
        const sendError = (err: any) => sendMessage({ type: "error", error: err })

        if (ws.readyState !== WebSocket.OPEN) {
            return
        }

        console.log(data.toString())

        try {
            const msgJSON = JSON.parse(data.toString())
            console.dir(msgJSON, { depth: null })
            const msgSchema = z.object({
                type: z.enum(Object.values(CMD_TYPE))
            })
            
            const parse = msgSchema.safeParse(msgJSON)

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
                    executeGameCmd(id, msgJSON, sendMessage)
                    break
                case CMD_TYPE.ANALYSIS:
                    executeAnalysisCmd(id, msgJSON, sendMessage)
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

const gameSchema = z.object({
    type: z.string(CMD_TYPE.GAME),
    cmd: z.enum(Object.values(GAME_CMD)),
    move: z.string().trim().min(1).optional(),
    gameInfo: z.object({
        userColor: z.enum(['w', 'b']),
        fen: z.string().trim().min(1).refine(f => {
            const parse = new FenParser(f)
            return parse.isValid
        }),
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
            const { userColor, times, fen } = gameInfo
            createGameSession(id, userColor, times as GameTime, fen, send)
            break
        case GAME_CMD.END:
            const success = deleteGameSession(id)
            send({
                type: success ? GameResponseType.ACK    
                    : GameResponseType.ERROR
            })
            break
        case GAME_CMD.GET:
            const state = getGameState(id)

            send({
                type: GameResponseType.ACK,
                state
            })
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

const analysisSchema = z.object({
    type: z.string(CMD_TYPE.GAME),
    cmd: z.enum(Object.values(ANALYSIS_CMD)),
    fen: z.string().trim().min(1).refine(f => {
        const parse = new FenParser(f)
        return parse.isValid
    }).optional()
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
            send({
                type: success ? AnalysisResponseType.ACK 
                    : AnalysisResponseType.ERROR
            })
            break
    }
}