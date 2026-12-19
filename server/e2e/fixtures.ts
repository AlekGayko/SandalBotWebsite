import { test as base, expect } from "@playwright/test"
import { WebSocket } from "ws"
import { GameTime } from '../src/game'
import { z } from 'zod'
import { waitUntil } from "async-wait-until"

const envSchema = z.object({
    NGINX_HTTPS_PORT: z.coerce.number().int().positive()
})

const { NGINX_HTTPS_PORT } = envSchema.parse(process.env)

type WorkerFixtures = {
    
}

type TestFixtures = {
    responses: any[]
    cb: (msg: string) => void
    ws: WebSocket
    times: GameTime
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
    responses: (async ({}, use) => {
        const responses: any[] = []
        await use(responses)
    }),
    cb: (async ({ responses }, use) => {
        const cb = (msg: string) => {
            const json = JSON.parse(msg)
            responses.push(json)
        }

        await use(cb)
    }),
    ws: (async ({ cb }, use) => {
        const ws = new WebSocket(`wss://nginx:${NGINX_HTTPS_PORT}/ws/`, {
            rejectUnauthorized: false
        })

        ws.on('message', (data: WebSocket.RawData) => {
            if (ws.readyState !== WebSocket.OPEN) {
                return
            }
            cb(data.toString())
        })

        await waitUntil(
            () => ws.readyState === WebSocket.OPEN,
            { timeout: 5000, intervalBetweenAttempts: 100 }
        )

        await use(ws)

        ws.close()
    }),
    times: (async ({}, use) => {
        const defaultGameTime: GameTime = {
            sides: { w: 1000 * 30, b: 1000 * 30 },
            inc: { w: 1000 * 1,  b: 1000 * 1 }
        }   
        
        await use(defaultGameTime)
    })
})

export { expect }