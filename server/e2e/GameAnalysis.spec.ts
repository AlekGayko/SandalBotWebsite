import { test, expect } from './fixtures'
import { AnalysisResponse, AnalysisResponseType, GameResponseType } from '../src/game'
import { getState, makeMove, parseAnalysisResponse, parseGameResponse, simulateMatch, sleep, startAnalysis, startGame, stopAnalysis, validateEngineMove, validEngineMove } from './ws'
import { CMD_TYPE, ANALYSIS_CMD, GAME_CMD } from '../src/enums'
import { Chess } from 'chess.js'
import { GameTime } from '../src/game'

test.describe("Websocket Analysis", () => {
    test("Start and end analysis", async ({ ws, responses }) => {
        await startAnalysis(responses, ws)

        await sleep(500)

        const [_, ...infoResponses] = responses
        responses.length = 0

        for (const res of infoResponses) {
            const aRes: AnalysisResponse = parseAnalysisResponse(res)

            expect(aRes.type).toBe(AnalysisResponseType.INFO)
            expect(aRes.info).toBeDefined()
        }

        await stopAnalysis(responses, ws)
    })
    
    test("Timeout", async ({ ws, responses}) => {
        test.setTimeout(80_000)
        await startAnalysis(responses, ws)

        await expect.poll(() => ws.readyState === ws.CLOSED, {
            message: 'Expected ws to invoke callback',
            timeout: 75_000
        }).toBeTruthy()

        expect(ws.readyState).toBe(ws.CLOSED)
    })
})

test.describe("Websocket Games", () => {
    test("Start and end game", async ({ ws, responses, times }) => {
        await startGame(responses, ws, "w", times)

        const endMsg = JSON.stringify({
            type: CMD_TYPE.GAME,
            cmd: GAME_CMD.END
        })

        ws.send(endMsg)
        responses.length = 0

        await expect.poll(() => responses.length, {
            message: 'Expected ws to invoke callback',
            timeout: 1000
        }).toBeGreaterThanOrEqual(1)

        const [endAck] = responses
        const endAckParse = parseGameResponse(endAck)
        expect(endAckParse.type).toBe(GameResponseType.ACK)
        expect(endAckParse?.state).toBeUndefined()
    })

    test("Timeout", async ({ ws, responses }) => {
        const times: GameTime = {
            sides: { w: 1000 * 3, b: 1000 * 3 },
            inc: { w: 1000 * 1,  b: 1000 * 1 }
        }  

        await startGame(responses, ws, "w", times)

        await expect.poll(() => ws.readyState === ws.CLOSED, {
            message: 'Expected ws to invoke callback',
            timeout: 20_000
        }).toBeTruthy()
    })

    test("Get state", async ({ ws, responses, times }) => {
        await startGame(responses, ws, "w", times)

        await getState(responses, ws)
    })

    test("Input move", async ({ ws, responses, times }) => {
        await startGame(responses, ws, "w", times)

        const moveResponse = await makeMove(responses, ws, 'e2e4')

        const { moves, fen } = moveResponse.state!
        expect(moves.length).toBe(1)

        const expectedFen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
        expect(fen).toBe(expectedFen)

        expect(moves[0]).toBe('e4')

        responses.length = 0

        const engineMoveResponse = await validateEngineMove(responses)

        const { moves: engineMoves, fen: engineFen } = engineMoveResponse.state!
        expect(engineMoves.length).toBe(2)

        const startingFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        expect(engineFen === startingFen).toBeFalsy()

        const chessClient = new Chess()
        chessClient.move(engineMoves[0])
        chessClient.move(engineMoves[1])

        expect(engineFen).toBe(chessClient.fen())
    })

    test("Let engine start", async ({ ws, responses, times }) => {
        await startGame(responses, ws, "b", times)

        const engineMoveResponse = await validateEngineMove(responses)

        const { moves, fen } = engineMoveResponse.state!

        const startingFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        expect(fen === startingFen).toBeFalsy()

        const chessClient = new Chess()
        chessClient.move(moves[0])

        expect(fen).toBe(chessClient.fen())

        const moveResponse = await makeMove(responses, ws, 'a7a6')
        expect(moveResponse.state).toBeDefined()
        const { moves: newMoves } = moveResponse.state!
        expect(newMoves.pop()).toBe('a6')
    })

    test("Simulate 5 moves each as white", async ({ ws, responses }) => {
        await simulateMatch(responses, ws, "w", 5)
    })

    test("Simulate 5 moves each as black", async ({ ws, responses }) => {
        await simulateMatch(responses, ws, "b", 5)
    })

    test("Get checkmated", async ({ ws, responses }) => {
        const times: GameTime = {
            sides: { w: 1000 * 5, b: 1000 * 5 },
            inc: { w: 1000 * 1,  b: 1000 * 1 }
        }  

        const startFen = "rnbqkbnr/1p1p1ppp/p1p5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1"
        await startGame(responses, ws, "b", times, startFen)

        const engineMoveResponse = await validateEngineMove(responses)
        expect(engineMoveResponse.state).toBeDefined()
        const { moves, result } = engineMoveResponse.state!

        expect(moves.length).toBe(1)
        // Game over
        expect(result.isGameOver).toBeTruthy()
        expect(result.isCheckmate).toBeTruthy()

        expect(result.isDraw).toBeFalsy()
        expect(result.isDrawByFiftyMoves).toBeFalsy()
        expect(result.isInsufficientMaterial).toBeFalsy()
        expect(result.isStalemate).toBeFalsy()
        expect(result.isThreefoldRepetition).toBeFalsy()

        // After 20 seconds, the game should not exist as game 
        // is over and sever cleans it up
        await expect.poll(() => ws.readyState === ws.CLOSED, {
            message: 'Expected ws to invoke callback',
            timeout: 20_000
        }).toBeTruthy()
    })

    test("Checkmate engine", async ({ ws, responses }) => {
        const times: GameTime = {
            sides: { w: 1000 * 3, b: 1000 * 3 },
            inc: { w: 1000 * 1,  b: 1000 * 1 }
        }  

        const startFen = "rnbqkbnr/1p1p1ppp/p1p5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1"
        await startGame(responses, ws, "w", times, startFen)

        const response = await makeMove(responses, ws, "f3f7")
        expect(response.state).toBeDefined()
        const { moves, result } = response.state!

        expect(moves.length).toBe(1)
        // Game over
        expect(result.isGameOver).toBeTruthy()
        expect(result.isCheckmate).toBeTruthy()

        expect(result.isDraw).toBeFalsy()
        expect(result.isDrawByFiftyMoves).toBeFalsy()
        expect(result.isInsufficientMaterial).toBeFalsy()
        expect(result.isStalemate).toBeFalsy()
        expect(result.isThreefoldRepetition).toBeFalsy()

        // After 20 seconds, the game should not exist as game 
        // is over and sever cleans it up
        await expect.poll(() => ws.readyState === ws.CLOSED, {
            message: 'Expected ws to invoke callback',
            timeout: 30_000
        }).toBeTruthy()
    })
})