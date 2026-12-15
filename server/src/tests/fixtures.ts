import { test as base, expect } from "@playwright/test"
import { GameTime, UCIEngine } from '../game'

type WorkerFixtures = {

}

type TestFixtures = {
    times: GameTime
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
    times: (async ({}, use) => {
        const defaultGameTime: GameTime = {
            sides: { w: 1000 * 60 * 5, b: 1000 * 60 * 5 },
            inc: { w: 1000 * 1,  b: 1000 * 1 }
        }   
        
        await use(defaultGameTime)
    })
})

export { expect }