import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process"
import { Chess, type Color, type Move } from "chess.js"
import { z } from "zod"
import { waitUntil } from "async-wait-until"
import readline from "node:readline"

const EXE_PATH = '/engines/engine'
const MIN_SIDE_TIME_MS = 500 // 500 ms
const MAX_SIDE_TIME_MS = 1000 * 60 * 10 // 10 minutes
const MIN_INC_TIME_MS = 0 // 0 ms
const MAX_INC_TIME_MS = 1000 * 15 // 15 sec

const games = new Map<string, Game>()
const analyses = new Map<string, AnalysisEngine>()

const defaultGameTime: GameTime = {
    sides: { w: 1000 * 60 * 5, b: 1000 * 60 * 5 },
    inc: { w: 1000 * 1,  b: 1000 * 1 }
}

export const createGameSession = (id: string, userColor: Color, times: GameTime, 
    send: (msg: any) => void) => {
    if (hasGameSession(id)) {
        games.get(id)?.end()
    }
    
    const engineColor: Color = userColor === "w" ? "w" : "b"
    games.set(id, new Game(times, engineColor, send))
}

export const createAnalysisSession = (id: string, send: (msg: any) => void) => {
    if (hasAnalysisSession(id)) {
        return
    }

    analyses.set(id, new AnalysisEngine(send))
}

export const startAnalysis = (id: string, fen: string) => {
    const engine = analyses.get(id)

    if (!engine) {
        throw Error("No analysis engine exists")
    }
    
    engine.analyse(fen)
}

export const getGameState = (id: string): GameState => {
    const game = games.get(id)

    if (!game) {
        throw Error("No game exists")
    }

    return game.state()
}

export const hasGameSession = (id: string): boolean => games.has(id)
export const hasAnalysisSession = (id: string): boolean => analyses.has(id)

export const makeGameMove = (id: string, move: string) => {
    const game = games.get(id)

    if (!game) {
        throw Error("No game exists")
    }

    game.inputMove(move)
}

export const deleteGameSession = (id: string): boolean => {
    const game = games.get(id)

    const success = game?.end()
    games.delete(id)
    
    return !!success
}

export const deleteAnalysisSession = (id: string): boolean => {
    const engine = analyses.get(id)

    const success = engine?.end()
    analyses.delete(id)

    return !!success
}

export const analysisTimeout = (id: string): boolean => {
    return !!analyses.get(id)?.timeout()
}

export const gameTimeout = (id: string): boolean => {
    return !!games.get(id)?.timeout()
}

type UCIInfo = {
    depth: number | null
    seldepth: number | null
    multipv: number | null
    score: number | null
    nodes: number | bigint | null
    nps: number | bigint | null
    hashfull: number | null
    tbhits: number | null
    time: number | null
    pv: string[] | null
}

const zInt = z.coerce.number().int()
const zPosInt = zInt.min(0)
const infoTypes = {
    depth: zPosInt,
    seldepth: zPosInt,
    multipv: zPosInt,
    score: zInt,
    nodes: zPosInt,
    nps: zPosInt,
    hashfull: zPosInt,
    tbhits: zPosInt,
    time: zPosInt,
    pv: z.array(z.string().trim().min(1))
}

export class AnalysisEngine {
    private engine: UCIEngine
    private infos: UCIInfo[] = []
    private sendMessage: (msg: any) => void
    private lastTimeInteraction: number = Date.now()
    private readonly timeoutLimit: number = 1000 * 60 // 60 seconds

    constructor(sendMessage: (msg: any) => void) {
        this.engine = new UCIEngine(this.parseInfo)
        this.sendMessage = sendMessage
    }

    analyse = (fen: string) => {
        this.lastTimeInteraction = Date.now()
        this.engine.setPosition(fen)
        this.engine.startAnalysis()
    }

    getInfo = (): UCIInfo | undefined => {
        return this.infos[this.infos.length - 1]
    }

    private parseInfo = (tokens: string[]) => {
        const infoIdx = tokens.indexOf('info')
        
        if (infoIdx === -1) {
            return
        }

        const infoTokens: string[] = tokens.splice(infoIdx)

        if (infoTokens.length <= 1) {
            return
        }

        type InfoResult = {
            [K in keyof typeof infoTypes]: z.infer<(typeof infoTypes)[K]> | null
        }
        const info = Object.fromEntries(
            (Object.keys(infoTypes) as Array<keyof typeof infoTypes>).map(infoType => {
                const idx = infoTokens.indexOf(infoType)

                if (idx === -1) {
                    return [infoType, null]
                }

                let value = null

                if (infoType === "score") {
                    const cp = infoTokens[idx + 1] === "cp"
                    if (!cp) {
                        return [infoType, null]
                    }
                    value = infoTokens[idx + 2]
                } else if (infoType === "pv") {
                    const after = infoTokens.splice(idx + 1)
                    const typeIdx = after.findIndex(tk => (tk in infoTypes))
                    const endIdx = typeIdx === -1 ? infoTokens.length - 1 : typeIdx
                    value = infoTokens.splice(idx + 1, endIdx)
                } else {
                    value = infoTokens[idx + 1]
                }

                const parse = infoTypes[infoType].safeParse(value)

                return [infoType, parse.success ? parse.data : null]
            })
        ) as InfoResult as UCIInfo

        this.infos.push(info)

        const msg = { type: 'Analysis', info }
        this.sendMessage(msg)
    }

    end = (): boolean => {
        return this.engine.killProcess()
    }

    timeout = (): boolean => {
        return (Date.now() - this.lastTimeInteraction) >= this.timeoutLimit
    }
}

type GameState = {
    moves: string[],
    turn: Color,
    fen: string,
    engineColor: Color,
    times: {
        sides: SideTimes,
        inc: IncTimes
    },
    result: {
        isGameOver: boolean,
        isCheckmate: boolean,
        isDraw: boolean,
        isDrawByFiftyMoves: boolean,
        isInsufficientMaterial: boolean,
        isStalemate: boolean,
        isThreefoldRepetition: boolean
    }
}

export class Game {
    private engine: UCIEngine
    private readonly sideTimes: SideTimes
    private readonly incTimes: IncTimes
    private lastMoveTime: number = Date.now()
    private chessClient = new Chess()
    private engineColor: Color
    private sendMessage: (msg: any) => void

    constructor(times: GameTime, engineColor: Color, sendMessage: (msg: any) => void) {
        if (!this.validGameTime(times)) {
            throw Error("Invalid game times")
        }

        this.sideTimes = times.sides as SideTimes
        this.incTimes = times.inc as IncTimes
        this.engineColor = engineColor
        this.engine = new UCIEngine(this.parseBestMove)
        this.sendMessage = sendMessage

        // If engines turn, begin generating a move
        if (this.engineColor === this.chessClient.turn()) {
            this.generateMove()
        }
    }

    // Ensure game times are valid for playing
    private validGameTime = (times: GameTime): boolean => {
        const timeSchema = z.coerce.number().int().min(MIN_SIDE_TIME_MS).max(MAX_SIDE_TIME_MS) 
        const incSchema = z.coerce.number().int().min(MIN_INC_TIME_MS).max(MAX_INC_TIME_MS)
        const gameTimeSchema = z.object({
            wtime: timeSchema, btime: timeSchema,
            winc: incSchema, binc: incSchema
        })

        const parse = gameTimeSchema.safeParse(times)

        return parse.success
    }

    private generateMove = async () => {
        if (this.chessClient.turn() !== this.engineColor) {
            return
        }
        // Ensure engine is ready for correct start time
        await waitUntil(
            () => this.engine.hasStarted(),
            { timeout: 5000, intervalBetweenAttempts: 100 }
        )

        this.lastMoveTime = Date.now()

        this.engine.generateMove(this.sideTimes, this.incTimes)
    }

    private parseBestMove = (tokens: string[]) => {
        const bestMoveIdx = tokens.indexOf(ResponseType.BESTMOVE)
        const bestmove = tokens[bestMoveIdx]

        if (!bestmove) {
            return
        }

        try {
            const move = this.chessClient.move(bestmove)
            this.chessClient.undo()

            const msg = { type: 'move', move }
            this.sendMessage(msg)

            this.moveTurn(move as Move)
        } catch (error) {
            this.sendMessage({ error })
            console.error(error)
        }
    }

    private decrementTime = () => {
        const timeNow = Date.now()
        const timeDiff = timeNow - this.lastMoveTime
        const turn = this.chessClient.turn()

        this.sideTimes[turn] -= timeDiff

        const timeLeft = this.sideTimes[turn]

        if (timeLeft <= 0) {
            // End game
            return false
        }

        this.sideTimes[turn] += this.incTimes[turn]
        return true
    }

    private moveTurn = (move: Move) => {
        this.decrementTime()
        this.chessClient.move(move)
        this.lastMoveTime = Date.now()
    }

    inputMove = (move: string) => {
        if (this.chessClient.turn() === this.engineColor) {
            throw Error("It is not the user's turn")
        }
        
        const moveObj = this.chessClient.move(move)
        this.chessClient.undo()
        this.moveTurn(moveObj)   

        if (this.chessClient.isGameOver()) {
            return
        }

        const fen = this.chessClient.fen()

        this.engine.setPosition(fen)
        this.generateMove()
    }

    end = (): boolean => {
        return this.engine.killProcess()
    }

    state = (): GameState => {
        // Calculate current time
        const sideTimes = Object.fromEntries(Object.entries(this.sideTimes).map(([c, t]) => {
            if (c === this.chessClient.turn()) {
                return [c, t - (Date.now() - this.lastMoveTime)]
            } else {
                return [c, t]
            }
        })) as SideTimes

        const result = {
            isGameOver: this.chessClient.isGameOver(),
            isCheckmate: this.chessClient.isCheckmate(),
            isDraw: this.chessClient.isDraw(),
            isDrawByFiftyMoves: this.chessClient.isDrawByFiftyMoves(),
            isInsufficientMaterial: this.chessClient.isInsufficientMaterial(),
            isStalemate: this.chessClient.isStalemate(),
            isThreefoldRepetition: this.chessClient.isThreefoldRepetition()
        }

        return {
            moves: this.chessClient.moves(), 
            turn: this.chessClient.turn(), 
            fen: this.chessClient.fen(),
            engineColor: this.engineColor,
            times: {
                sides: sideTimes,
                inc: this.incTimes
            },
            result
        }
    }

    timeout = (): boolean => {
        const userColor = this.engineColor === "w" ? "b" : "w"
        if (this.chessClient.turn() === userColor) {
            return (Date.now() - this.lastMoveTime) <= 0
        } else {
            return this.sideTimes[userColor] <= 0
        }
    }
}

enum ResponseType {
    INFO = "info",
    BESTMOVE = "bestmove"
}

export type SideTimes = {
    w: number
    b: number
}

export type IncTimes = {
    w: number
    b: number
}
export type GameTime = {
    sides: SideTimes,
    inc: IncTimes
}

export class UCIEngine {
    private started: boolean = false
    private childProcess: ChildProcessWithoutNullStreams = spawn(EXE_PATH)
    private rl: readline.Interface
    private lineParser: (tokens: string[]) => void

    constructor(cb: (tokens: string[]) => void = (tokens: string[]) => {}) {
        this.lineParser = cb
        this.rl = readline.createInterface({ 
            input: this.childProcess.stdout, 
            output: this.childProcess.stdin 
        })

        this.startProcess()
    }

    dispose = () => {
        this.killProcess()
    }

    private engineWrite = async (cmd: string) => {
        await waitUntil(
            () => this.isAlive() && this.started,
            { timeout: 5000, intervalBetweenAttempts: 100 }
        )
        this.childProcess.stdin.write(`${cmd} \r\n`)
    }

    // Start chess engine process
    private startProcess() {
        this.started = false

        this.rl = readline.createInterface({ 
            input: this.childProcess.stdout
        })

        const engineReady = (token: string) =>
            token === 'readyok' || token === 'uciok'

        this.rl.on('line', (data: string) => {
            const res: string[] = data.trim().split(/\s+/)

            if (res.length === 0) {
                return
            }

            if (!this.started && res.find(r => engineReady(r))) {
                this.started = true
            }

            this.lineParser(res)
        })

        this.childProcess.on('close', (code) => {
            console.log(`Child process exited with code ${code}`)
        })

        this.childProcess.on('error', (error) => {
            console.log('Child process has encountered an error')
            console.log(error.toString())
        })
        
        this.childProcess.stdin.write('isready\r\n')

        this.engineWrite('setoption name Hash value 64')
    }

    setPosition = (fen: string) => {
        this.engineWrite(`position fen ${fen}`)
    }

    generateMove = (sideTimes: SideTimes, incTimes: IncTimes) => {
        const moveCommand = `go wtime ${sideTimes.w} btime ${sideTimes.b} winc ${incTimes.w} binc ${incTimes.b}`

        this.engineWrite(moveCommand)
    }

    generateMovetime = (movetime: number) => {
        const moveCommand = `go movetime ${movetime}`
        this.engineWrite(moveCommand)
    }

    startAnalysis() {
        this.stopAnalysis()
        this.engineWrite("go")
    }

    stopAnalysis() {
        this.engineWrite("stop")
    }

    resetProcess(): boolean {
        console.log("Resetting Process.")
        const success = this.killProcess()
        if (!success) 
            return false

        this.childProcess = spawn(EXE_PATH)
        this.startProcess()

        return true
    }

    // Kill the chess engine process
    killProcess(): boolean {
        return this.childProcess.kill('SIGTERM')
    }

    isAlive = (): boolean => {
        return !!this.childProcess.pid
    }

    hasStarted = (): boolean => this.started
}