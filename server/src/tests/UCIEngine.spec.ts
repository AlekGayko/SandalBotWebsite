import { test, expect } from './fixtures'
import { IncTimes, SideTimes, UCIEngine } from '../game'

test.describe("UCIEngine", () => {
    test("Start UCIEngine", () => {
        const engine = new UCIEngine()

        expect(engine.resetProcess()).toBeTruthy()
        expect(engine.killProcess()).toBeTruthy()
    })

    test.skip("Generate Move using side times", ({ times }) => {
        const getMove = (tokens: string[]) => {
            expect(tokens.length).toBeGreaterThanOrEqual(1)
        }

        const engine = new UCIEngine(getMove)

        const sideTimes = times.sides as SideTimes
        const incTimes = times.inc as IncTimes

        engine.generateMove(sideTimes, incTimes)
    })

    test.skip("Generate Move using movetime", ({}) => {
        const getMove = (tokens: string[]) => {
            expect(tokens.length).toBeGreaterThanOrEqual(1)
        }

        const engine = new UCIEngine(getMove)

        const movetime = 500

        engine.generateMovetime(movetime)
    })
})