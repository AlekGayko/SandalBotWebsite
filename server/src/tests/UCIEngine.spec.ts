import { test, expect } from './fixtures'
import { IncTimes, SideTimes, UCIEngine } from '../game'
import { isDeepStrictEqual } from 'node:util'
import { waitUntil } from "async-wait-until"
import { FenParser } from "@chess-fu/fen-parser"

const sleep = async (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const waitForGreeting = async (engine: UCIEngine) => {
    await waitUntil(
        () => engine.hasStarted(),
        { timeout: 5000, intervalBetweenAttempts: 100 }
    )
}

const tokenize = (str: string) => {
    return str.trim().split(/\s+/)
}

test.describe("UCIEngine", () => {
    test("Start UCIEngine", async () => {
        const receivedTokens: string[][] = []
        const getTokens = (str: string) => {
            const tokens = tokenize(str)
            receivedTokens.push(tokens)
        }

        const engine = new UCIEngine(getTokens)
        await waitForGreeting(engine)

        await expect.poll(() => receivedTokens.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 1000
        }).toBeGreaterThanOrEqual(1)

        const readyOK = ['readyok']
        const engineReady = receivedTokens.find(ts => ts[0] === 'readyok')
        expect(isDeepStrictEqual(engineReady, readyOK), 
        `${engineReady} | ${readyOK}`).toBeTruthy()

        expect(engine.killProcess()).toBeTruthy()

        expect.poll(() => engine.isAlive(), {
            message: 'Expected engine to not be alive'
        }).toBeFalsy()
    })

    test("Generate Move using side times", async ({ times }) => {
        const receivedTokens: string[][] = []
        const getMove = (str: string) => {
            const tokens = tokenize(str)
            if (!tokens.find(t => t === 'bestmove')) {
                return
            }
            receivedTokens.push(tokens)
        }

        const engine = new UCIEngine(getMove)
        await waitForGreeting(engine)

        const sideTimes = times.sides as SideTimes
        const incTimes = times.inc as IncTimes

        engine.generateMove(sideTimes, incTimes)

        await expect.poll(() => receivedTokens.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 10_000
        }).toBe(1)
    })

    test("Generate Move using movetime", async ({}) => {
        const receivedTokens: string[][] = []
        const getMove = (str: string) => {
            const tokens = tokenize(str)
            if (!tokens.find(t => t === 'bestmove')) {
                return
            }

            receivedTokens.push(tokens)
        }

        const engine = new UCIEngine(getMove)
        await waitForGreeting(engine)

        const movetime = 5000

        engine.generateMovetime(movetime)
        
        await expect.poll(() => receivedTokens.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: movetime + 1_000
        }).toBe(1)      
    })

    test("Analyse", async ({}) => {
        const receivedTokens: string[][] = []
        const getMove = (str: string) => {
            const tokens = tokenize(str)
            if (!tokens.find(t => t === 'info')) {
                return
            }

            receivedTokens.push(tokens)
        }

        const engine = new UCIEngine(getMove)
        await waitForGreeting(engine)

        const sleepTimeMs = 2_000

        engine.startAnalysis()

        await sleep(sleepTimeMs)

        engine.stopAnalysis()        

        await expect.poll(() => receivedTokens.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: sleepTimeMs + 1_000
        }).toBeGreaterThanOrEqual(1)     
    })

    test("Set and get position", async ({}) => {
        const receivedTokens: string[][] = []
        const getMove = (str: string) => {
            const tokens = tokenize(str)
            const idx = tokens.findIndex(t => t === 'Fen:')
            if (idx === -1) {
                return
            }

            const fen = tokens.slice(idx + 1).join(' ')
            receivedTokens.push([fen])
        }

        const engine = new UCIEngine(getMove)
        await waitForGreeting(engine)

        const newFen = "r3r1k1/5ppp/p2bp2q/1p1b4/1PP2P2/P3QN2/4N1PP/2RR3K b - c3 0 21"
        const fenParse = new FenParser(newFen)
        
        expect(fenParse.isValid).toBeTruthy()

        engine.setPosition(newFen)
        engine.getPosition()

        await expect.poll(() => receivedTokens.length, {
            message: 'Expected UCIEngine to invoke callback',
            timeout: 1000
        }).toBe(1)

        const [[receivedFen]] = receivedTokens

        const resParse = new FenParser(receivedFen)

        expect(resParse.isValid).toBeTruthy()
        expect(resParse.positions).toBe(fenParse.positions)
        expect(resParse.turn).toBe(fenParse.turn)
        expect(resParse.castles).toBe(fenParse.castles)
        expect(resParse.halfmoveClock).toBe(fenParse.halfmoveClock)
        expect(resParse.moveNumber).toBe(fenParse.moveNumber)
    })
})