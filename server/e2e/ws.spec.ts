import { test, expect } from './fixtures'
import { z } from 'zod'

test.describe("Websocket", () => {
    test("Ping server", async ({ responses, ws }) => {
        expect(responses.length).toBe(1)
        const [connectedResponse] = responses

        const connectedSchema = z.object({
            type: z.string("connected"),
            connectionId: z.string().trim().min(1)
        })

        const parse = connectedSchema.safeParse(connectedResponse)
        expect(parse.success).toBeTruthy()

        ws.on('pong', () => {
            responses.push('pong')
        })
        responses.length === 0
        ws.ping()

        await expect.poll(() => responses.pop() === 'pong', {
            message: 'Expected ws to invoke callback',
            timeout: 1000
        }).toBeTruthy()
    })

    test("Idle timeout", async ({ ws }) => {
        test.setTimeout(40_000)
        await expect.poll(() => ws.readyState === ws.CLOSED, {
            message: 'Expected ws to timeout on server',
            timeout: 35_000
        }).toBeTruthy()
    })
})