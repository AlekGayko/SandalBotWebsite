import { test, expect } from './fixtures'
import { ANALYSIS_CMD, CMD_TYPE, GAME_CMD } from '../src/ws'
import { AnalysisResponse, AnalysisResponseType, GameResponseType } from '../src/game'
import { parseAnalysisResponse, parseGameResponse } from './ws'

test.describe("Websocket Analysis", () => {
    test("Start and end analysis", async ({ ws, responses }) => {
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

        const [ackres, ...infoResponses] = responses
        const ackResponse = parseAnalysisResponse(ackres)
        expect(ackResponse.type).toBe(AnalysisResponseType.ACK)
        expect(ackResponse.info).toBeUndefined()

        for (const res of infoResponses) {
            const aRes: AnalysisResponse = parseAnalysisResponse(res)

            expect(aRes.type).toBe(AnalysisResponseType.INFO)
            expect(aRes.info).toBeDefined()
        }

        const stopMsg: string = JSON.stringify({
            type: CMD_TYPE.ANALYSIS,
            cmd: ANALYSIS_CMD.END
        })
        
        ws.send(stopMsg)
        responses.length = 0

        await expect.poll(() => responses.length, {
            message: 'Expected ws to invoke callback',
            timeout: 1000
        }).toBeGreaterThanOrEqual(1)

        const [endAck] = responses
        const endAckParse = parseAnalysisResponse(endAck)
        expect(endAckParse.type).toBe(AnalysisResponseType.ACK)
        expect(endAckParse?.info).toBeUndefined()
    })
})

test.describe("Websocket Games", () => {
    test("Start and end game", async ({ ws, responses, times }) => {
        responses.length = 0
        const startMsg = JSON.stringify({
            type: CMD_TYPE.GAME,
            cmd: GAME_CMD.START,
            gameInfo: {
                userColor: "w",
                times
            }
        })
        ws.send(startMsg)

        await expect.poll(() => responses.length, {
            message: 'Expected ws to invoke callback',
            timeout: 1000
        }).toBeGreaterThanOrEqual(1)

        const [ackResponse] = responses
        const gameRes = parseGameResponse(ackResponse)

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
})