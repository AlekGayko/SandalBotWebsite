import { AnalysisEngine, AnalysisResponse, AnalysisResponseType, Game, GameResponse, GameResponseType, GameState } from '../game'
import { z } from 'zod'
import { test, expect } from './fixtures'
import { Chess } from 'chess.js'

test.describe("Game", () => {
    const validEngineMove = (move: string) => {
        const chessClient = new Chess()
        try {
            chessClient.move(move)
        } catch (error) {
            expect(false).toBeTruthy()
        }
    }

    test("Create game", ({ times }) => {
        const cb = (res: GameResponse) => {

        }
        
        const game = new Game(times, "b", cb)
    })

    test("Make a move", async ({ times }) => {
        const responses: GameResponse[] = []
        const cb = (res: GameResponse) => {
            responses.push(res)
        }
        
        const game = new Game(times, "b", cb)

        game.inputMove("e2e4")

        await expect.poll(() => responses.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 500
        }).toBe(1)

        const [ackResponse] = responses
        expect(ackResponse?.type).toBe(GameResponseType.ACK)
    })

    test("Make a move and receive move", async ({ times }) => {
        const responses: GameResponse[] = []
        const cb = (res: GameResponse) => {
            responses.push(res)
        }
        console.time('test')
        const game = new Game(times, "b", cb)

        game.inputMove("e2e4")

        await expect.poll(() => responses.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 10_000
        }).toBe(2)

        const [_, bestMoveResponse] = responses

        expect(bestMoveResponse?.type).toBe(GameResponseType.ENGINE_MOVE)

        const [move] = bestMoveResponse.state.moves
        validEngineMove(move)
    })

    test("Let engine start first", async ({ times }) => {
        const responses: GameResponse[] = []
        const cb = (res: GameResponse) => {
            if (res.type === GameResponseType.ENGINE_MOVE) {
                responses.push(res)
            }
        }
        
        const game = new Game(times, "w", cb)

        await expect.poll(() => responses.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 10_000
        }).toBe(1)

        const [bestMoveResponse] = responses

        expect(bestMoveResponse?.type).toBe(GameResponseType.ENGINE_MOVE)

        const [move] = bestMoveResponse.state.moves
        validEngineMove(move)
    })
})

test.describe("Analysis", () => {
    test("Start Analysis Engine", async () => {
        const responses: AnalysisResponse[] = []
        const cb = (res: AnalysisResponse) => {
            if (res.type === AnalysisResponseType.ACK) {
                responses.push(res)
            }
        }
        const engine = new AnalysisEngine(cb)

        expect(engine.getInfo()).toBeNull()
    })

    test("Get Analysis Info", async () => {
        const responses: AnalysisResponse[] = []
        const cb = (res: AnalysisResponse) => {
            responses.push(res)
        }
        const engine = new AnalysisEngine(cb)

        engine.analyse("r2q1rk1/1b3ppp/1p3N2/p1bp4/P1Bn4/2NPB2P/1PP2PP1/R2QK2R b KQ - 0 13")

        await expect.poll(() => responses.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 1_000
        }).toBe(1)

        const [ackResponse] = responses

        expect(ackResponse.type).toBe(AnalysisResponseType.ACK)
        expect(ackResponse.info).toBeUndefined()

        await expect.poll(() => responses.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 10_000
        }).toBeGreaterThan(1)

        const [_, infoResponse] = responses
        expect(infoResponse.type).toBe(AnalysisResponseType.INFO)

        engine.stop()
    })
})