import { GameResponseType, type GameState, type GameTime, 
    type GameResponse, AnalysisResponseType, AnalysisResponse } from "../src/game"
import { CMD_TYPE, ANALYSIS_CMD, GAME_CMD } from '../src/enums'
import { z } from 'zod'
import { expect } from "@playwright/test"
import { Chess } from "chess.js"
import WebSocket from "ws"

export const parseGameResponse = (res: any): GameResponse => {
    const gameSchema = z.object({
        type: z.enum(Object.values(GameResponseType)),
        state: z.object({
            moves: z.array(z.string().trim().min(1)),
            turn: z.enum(["w", "b"]),
            fen: z.string().trim().min(1),
            engineColor: z.enum(["w", "b"]),
            times: z.object({
                sides: z.object({ w: z.number().int(), b: z.number().int() }),
                inc: z.object({ w: z.number().int().min(0), b: z.number().int().min(0) })
            }),
            result: z.object({
                isGameOver: z.coerce.boolean(),
                isCheckmate: z.coerce.boolean(),
                isDraw: z.coerce.boolean(),
                isDrawByFiftyMoves: z.coerce.boolean(),
                isInsufficientMaterial: z.coerce.boolean(),
                isStalemate: z.coerce.boolean(),
                isThreefoldRepetition: z.coerce.boolean()
            })
        }).optional()
    })
    // If ACK, doesnt need state
    .refine(g => !!g.state || g.type === GameResponseType.ACK)

    const parse = gameSchema.safeParse(res)

    if (!parse.success) {
        console.dir(res, { depth: null })
        console.error(parse.error)
        throw Error("Parse error")
    }

    return parse.data
}

export const parseAnalysisResponse = (res: any): AnalysisResponse => {
    const zInt = z.coerce.number().int()
    const zPosInt = zInt.min(0)
    const analysisSchema = z.object({
        type: z.enum(Object.values(AnalysisResponseType)),
        info: z.object({
            depth: zPosInt,
            seldepth: zPosInt.nullable(),
            multipv: zPosInt.nullable(),
            score: zInt.or(z.string().trim().min(1)),
            nodes: zPosInt.nullable(),
            nps: zPosInt.nullable(),
            hashfull: zPosInt.nullable(),
            tbhits: zPosInt.nullable(),
            time: zPosInt.nullable(),
            pv: z.array(z.string().trim().min(1)).min(1)
        }).optional()
    })

    const parse = analysisSchema.safeParse(res)

    if (!parse.success) {
        console.dir(res, { depth: null })
        console.error(parse.error)
        throw Error("Parse error")
    }
    
    return parse.data
}

export const validEngineMove = (move: string) => {
    const chessClient = new Chess()
    try {
        chessClient.move(move)
    } catch (error) {
        expect(false).toBeTruthy()
    }
}


export const validateEngineMove = async (responses: any[]): Promise<GameResponse> => {
    await expect.poll(() => responses.find(r => r.type === GameResponseType.ENGINE_MOVE), {
        message: 'Expected ws to invoke callback',
        timeout: 20_000
    }).toBeTruthy()

    const engineMoveRes = responses.findLast(r => r.type === GameResponseType.ENGINE_MOVE)
    const engineMoveResponses = parseGameResponse(engineMoveRes)

    expect(engineMoveResponses.type).toBe(GameResponseType.ENGINE_MOVE)
    responses.length = 0
    return engineMoveResponses
}

export const startGame = async (responses: any[], ws: WebSocket,
    userColor: "w" | "b", times: GameTime, fen: string = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") => {
    responses.length = 0
    const startMsg = JSON.stringify({
        type: CMD_TYPE.GAME,
        cmd: GAME_CMD.START,
        gameInfo: {
            userColor,
            fen,
            times
        }
    })
    ws.send(startMsg)
    
    await expect.poll(() => responses.length, {
        message: 'Expected ws to invoke callback',
        timeout: 2000
    }).toBeGreaterThanOrEqual(1)
    
    const [ackResponse, moveResponse] = responses
    parseGameResponse(ackResponse)
    
    responses.length = 0
    if (moveResponse) {
        parseGameResponse(moveResponse)
        responses.push(moveResponse)
    }
}

export const makeMove = async (responses: any[], ws: WebSocket, move: string) => {
    const moveMsg = JSON.stringify({
        type: CMD_TYPE.GAME,
        cmd: GAME_CMD.MAKE_MOVE,
        move
    })
    ws.send(moveMsg)

    await expect.poll(() => responses.find(r => r.type === GameResponseType.ACK), {
        message: 'Expected ws to invoke callback',
        timeout: 5_000
    }).toBeTruthy()

    const moveRes = responses.findLast(r => r.type === GameResponseType.ACK)
    const moveResponse = parseGameResponse(moveRes)

    expect(moveResponse.type).toBe(GameResponseType.ACK)
    responses.length = 0
    return moveResponse
}

export const getState = async (responses: any[], ws: WebSocket, err: boolean = false): Promise<GameResponse> => {
    responses.length = 0
    const getMsg = JSON.stringify({
        type: CMD_TYPE.GAME, cmd: GAME_CMD.GET
    })

    ws.send(getMsg)

    await expect.poll(() => responses.length, {
        message: 'Expected ws to invoke callback',
        timeout: 1000
    }).toBe(1)

    const [stateAck] = responses
    const stateAckParse = parseGameResponse(stateAck)

    err ? expect(stateAckParse.type).toBe("error")
        : expect(stateAckParse.type).toBe(GameResponseType.ACK)
    if (!err)
        expect(stateAckParse?.state).toBeDefined()

    return stateAckParse
}

export const simulateMatch = async (responses: string[], ws: WebSocket, userColor: "w" | "b", turns: number) => {
    responses.length = 0
    if (turns <= 0) {
        throw Error("Cannot have non positive number of turns")
    }
    const sideTime = 1000 * 30; const incTime = 0
    const times = {
        sides: { w: sideTime, b: sideTime},
        inc: { w: incTime, b: incTime }
    }

    await startGame(responses, ws, userColor, times)
    const chessClient = new Chess()
    
    const userTurn = async () => {
        const move = chessClient.moves()[0]
        await makeMove(responses, ws, move)
        chessClient.move(move)
    }
    const engineTurn = async () => {
        const response = await validateEngineMove(responses)
        expect(response.state).toBeDefined()
        const engineMove = response.state!.moves.pop()
        expect(engineMove).toBeDefined()
        chessClient.move(engineMove!)
    }
    responses.length = 0
    for (let turn=0; turn < turns; turn++) {
        responses.length = 0
        if (userColor === "w") {
            await userTurn()
            await engineTurn()
        } else {
            await engineTurn()
            await userTurn()
        }
    }
}

export const sleep = async (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const startAnalysis = async (responses: any[], ws: WebSocket) => {
    const startMsg: string = JSON.stringify({
        type: CMD_TYPE.ANALYSIS,
        cmd: ANALYSIS_CMD.START,
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    })
    responses.length = 0 // Reset responses
    ws.send(startMsg)

    await expect.poll(() => responses.length, {
        message: 'Expected ws to invoke callback',
        timeout: 2000
    }).toBeGreaterThanOrEqual(1)

    const [ackres] = responses
    const ackResponse = parseAnalysisResponse(ackres)
    expect(ackResponse.type).toBe(AnalysisResponseType.ACK)
    expect(ackResponse.info).toBeUndefined()
}

export const stopAnalysis = async (responses: any[], ws: WebSocket) => {
    const stopMsg: string = JSON.stringify({
        type: CMD_TYPE.ANALYSIS,
        cmd: ANALYSIS_CMD.END
    })
    
    ws.send(stopMsg)

    await sleep(500)

    const endAck = responses.pop()
    const endAckParse = parseAnalysisResponse(endAck)
    expect(endAckParse.type).toBe(AnalysisResponseType.ACK)
    expect(endAckParse?.info).toBeUndefined()
}