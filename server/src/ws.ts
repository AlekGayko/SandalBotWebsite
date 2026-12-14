import http from "http"
import { WebSocketServer } from "ws"
import { FenParser } from "@chess-fu/fen-parser"
import { v4 as UUID } from 'uuid'
import { z } from 'zod'
import { createGameSession, Engine, getGameMove, getGameState, makeGameMove } from "./game.js"

const envSchema = z.object({
    WS_HTTP_PORT: z.coerce.number().int().min(1)
})

const { WS_HTTP_PORT } = envSchema.parse(process.env)

const port = WS_HTTP_PORT
const gameServer = http.createServer()
const wss = new WebSocketServer({ server: gameServer })
const socketsByConnectionId = new Map<string, IdentifiedSocket>()

gameServer.listen(port)

const inactive = false

wss.on('connection', (rawWs: WebSocket, req: http.IncomingMessage) => {
    console.log("Client connected from:", req.socket.remoteAddress)
    console.log("Socket Opened")

    const ws = rawWs as IdentifiedSocket

    ws.connectionId = UUID()
    socketsByConnectionId.set(ws.connectionId, ws)

    ws.send(JSON.stringify({ type: "connected", connectionId: ws.connectionId }))

    createGameSession(ws.connectionId, wss)

    let timeoutId: NodeJS.Timeout | undefined

    const resetTimer = () => {
        clearTimeout(timeoutId)
        timeoutId = setTimeout(() => {
            ws.close()
            engine.killProcess()
            inactive = true
        }, TIMEOUT_DURATION)
    }

    resetTimer()

    ws.onmessage =(ev: MessageEvent) => {
        const sendMessage = (s: any) => ws.send(JSON.stringify(s))
        const sendError = (err: any) => sendMessage(err)
        const { data } = ev
        const { connectionId: id } = ws

        if (ws.readyState !== WebSocket.OPEN) {
            return
        }

        const okMsg = { type: "OK" }

        inactive = false
        try {
            resetTimer()

            const msgSchema = z.object({
                type: z.enum(Object.values(MessageType))
            })
            
            const parse = msgSchema.safeParse(JSON.parse(data.toString()))

            if (!parse.success) {
                return sendError(parse.error)
            }

            const { data: msg } = parse

            switch (msg.type) {
                case MessageType.PING:
                    const state = getGameState(id)
                    const response = { type: "pong", state }
                    sendMessage(response)
                    break
                case MessageType.MOVE:
                    const moveSchema = z.object({ move: z.string().trim().min(1) })
                    const moveParse = moveSchema.safeParse(msg)
                    if (!moveParse.success) {
                        return sendError(moveParse.error)
                    }
                    getGameMove(id)
                    engine.inputMove(moveParse.data.move)
                    sendMessage(okMsg)
                    break
                case MessageType.MAKE_MOVE:
                    const makeMoveSchema = z.object({ times: z.string().trim().min(1) })
                    const makeMoveParse = makeMoveSchema.safeParse(msg)
                    if (!makeMoveParse.success) {
                        return sendError(makeMoveParse.error)
                    }

                    engine.generateMove(makeMoveParse.data.times)
                    sendMessage(okMsg)
                    break
                case MessageType.ANALYSIS:
                    const analysisSchema = z.object({ 
                        fen: z.string().trim().min(1) 
                            .refine(fen => (new FenParser(fen)).isValid)
                    })
                    const analysisParse = analysisSchema.safeParse(msg)
                    if (!analysisParse.success) {
                        return sendError(analysisParse.error)
                    }

                    engine.startAnalysis(analysisParse.data.fen)
                    sendMessage(okMsg)
                    break
                case MessageType.QUIT:
                    ws.close()
                    break
            }
        } catch (error) {
            console.error(error)
            sendError(error)
        }
    }

    ws.onclose = (ev: CloseEvent) => {
        const { code, reason } = ev

        console.log(`Client disconnected: ${code} | ${reason}`)

        socketsByConnectionId.delete(ws.connectionId)
        clearTimeout(timeoutId)
        engine.killProcess()
    }

    ws.onerror = (ev: Event) => {
        console.error()
        socketsByConnectionId.delete(ws.connectionId)
        clearTimeout(timeoutId)
        engine.killProcess()
    }
})        