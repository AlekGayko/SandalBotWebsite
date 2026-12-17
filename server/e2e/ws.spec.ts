import { test, expect } from './fixtures'
import { z } from 'zod'
import { waitUntil } from "async-wait-until"

test.describe.only("Websocket", () => {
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

        ws.ping()

        await expect.poll(() => responses.length, {
            message: 'Expected ws to invoke callback',
            timeout: 1000
        }).toBeGreaterThan(1)

        const pingResponse = responses.pop()

        expect(pingResponse).toBe('pong')
    })
})