import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process"
import { WebSocketServer, type Server } from "ws"
import { Chess, type Color } from "chess.js"
import { z } from "zod"

const EXE_PATH = '/engine/SandalBotV2'
const TIMEOUT_DURATION = 600000 // 10 minutes

const games = new Map<string, Game>()

export const createGameSession = (id: string, wss: WebSocketServer) => {
    const defaultGameTime: GameTime = {
        wtime: 1000 * 60 * 5, btime: 1000 * 60 * 5,
        winc: 1000 * 1,  binc: 1000 * 1
    }
    games.set(id, new Game(defaultGameTime))
}

export const getGameMove = (id: string) => {
    const game = games.get(id)

    if (!game) {
        return null
    }

    return game.
}

export const makeGameMove = (id: string, times: any): boolean => {
    const game = games.get(id)

    if (!game) {
        return false
    }

    game.generateMove(times)
    return true
}

export const generateGameMove = (id: string, times: ) => {
    const game = games.get(id)

    if (!game) {
        return false
    }

    game.generateMove()
}

export const deleteGameSession = (id: string) => {
    games.get(id)?.killProcess()
    games.delete(id)
}

export const getGameState = (id: string): EngineState | null => {
    const game = games.get(id)

    return game ? game.state : null
}

type Move = {
    to: string
    from: string
    promotion: string
}

class Game {
    engine: Engine
    sideTimes: SideTimes
    incTimes: IncTimes
    lastMoveTime: number = 0
    chessClient = new Chess()
    engineColor: Color
    sendMessage: (msg: any) => void

    constructor(times: GameTime, engineColor: Color, sendMessage: (msg: any) => void) {
        if (!this.validGameTime(times)) {
            throw Error("Invalid game times")
        }

        this.sideTimes = times as SideTimes
        this.incTimes = times as IncTimes
        this.engineColor = engineColor
        this.engine = new Engine(this.engineReport)
        this.sendMessage = sendMessage

        if (this.engineColor === "w") {
            this.engine.generateMove({ })
        }
    }

    private validGameTime = (times: GameTime): boolean => {
        const timeSchema = z.coerce.number().int().min(500).max(1000 * 60 * 10) 
        const incSchema = z.coerce.number().int().min(0).max(1000 * 30)
        const gameTimeSchema = z.object({
            wtime: timeSchema, btime: timeSchema,
            winc: incSchema, binc: incSchema
        })

        const parse = gameTimeSchema.safeParse(times)

        return parse.success
    }

    private generateMove = () => {
        if (this.chessClient.turn() !== this.engineColor) {
            return
        }

        this.engine.generateMove({ ...this.sideTimes, ...this.incTimes })
    }

    private decrementTime = () => {
        const timeNow = Date.now()
        const timeDiff = timeNow - this.lastMoveTime

        if (this.chessClient.turn() === "w") {
            this.sideTimes.wtime -= timeDiff
        } else {
            this.sideTimes.btime -= timeDiff
        }

        const timeLeft = this.chessClient.turn() === "w" ? this.sideTimes.wtime 
                        : this.sideTimes.btime

        if (timeLeft <= 0) {
            // End game
            return
        }

        if (this.chessClient.turn() === "w") {
            this.sideTimes.wtime += this.incTimes.winc
        } else {
            this.sideTimes.btime += this.incTimes.binc
        }
    }

    inputMove = (move: Move) => {
        if (this.chessClient.turn() === this.engineColor) {
            return
        }

        this.chessClient.move(move)

        this.decrementTime()

        this.engine.inputMove(move)
    }

    private engineReport = (type: any): void => {
        this.decrementTime()
    }
}

enum EngineState {
    IDLE = 0,
    GENERATING_MOVE = 1,
    ANALYSING = 2
}

enum ResponseType {
    INFO = "info",
    BESTMOVE = "bestmove"
}

type SideTimes = {
    wtime: number
    btime: number
}

type IncTimes = {
    winc: number
    binc: number
}
type GameTime = SideTimes & IncTimes

class Engine {
    childProcess: ChildProcessWithoutNullStreams = spawn(EXE_PATH)
    prevInfo = {}
    prevBestMove: string = ""
    moveList: string = ""
    currInfo = {}
    state: EngineState = EngineState.IDLE
    gameClient = new Chess()
    report: (msg: any) => void

    constructor(report: (msg: any) => void) {
        this.report = report

        this.startProcess()
    }

    // Start chess engine process
    private startProcess() {
        const isCastle = (moveStr: string) => moveStr === "O-O" || moveStr === "O-O-O"

        this.childProcess.stdin.write('setoption name Hash value 64\r\n')
        this.childProcess.stdout.on('data', (data) => {
            const res: string[] = data.toString().trim().split(" ")
            const [resType] = res
            if (res.length === 0) {
                return
            } else if (resType === ResponseType.INFO) {
                const info = this.processInfo(res)
                this.currInfo = info
                if (this.state === EngineState.ANALYSING) {
                    const msg = { type: "analysis", info: this.currInfo }
                    this.sendMessage(msg)
                }
            } else if (resType === ResponseType.BESTMOVE) {
                this.prevInfo = this.currInfo
                this.currInfo = {}
                this.prevBestMove = res[1] ?? ""
                this.moveList += this.prevBestMove + " "

                if (isCastle(this.prevBestMove)) {
                    this.gameClient.move(this.prevBestMove)
                } else {
                    const promotion: string = this.prevBestMove.length === 5 ? this.prevBestMove[4] : "q"
                    this.gameClient.move({
                        from: this.prevBestMove.slice(0, 2),
                        to: this.prevBestMove.slice(2, 4),
                        promotion
                    })
                }

                if (this.state === EngineState.GENERATING_MOVE) {
                    this.state = EngineState.IDLE
                    const msg = { type: "move", move: this.prevBestMove }
                    this.report(msg)
                }
            }
        })

        this.childProcess.on('close', (code) => {
            console.log(`Child process exited with code ${code}`)
            this.childProcess = null
        })

        this.childProcess.on('error', (error) => {
            console.log('Child process has encountered an error')
            console.log(error.toString())
        })
    }

    // Kill the chess engine process
    killProcess() {
        if (this.childProcess) {
            this.childProcess.kill('SIGTERM')
        }
    }

    private processInfo(info) {
        let infoObj = {}
        // Remove 'info' tag at start
        info.shift()
        let pvSeen = false
        info.forEach((element, index) => {
            switch (element) {
                case "score":
                    if (info[index + 1] === "cp") {
                        if (this.gameClient.turn() === "w") {
                            infoObj[element] = info[index + 2]
                        } else {
                            infoObj[element] = String(parseInt(info[index + 2]) * -1)
                        }
                    } else if (info[index + 1] === "mate") {
                        infoObj[element] = info[index + 1] + info[index + 2]
                    }
                    break
                case "pv":
                    infoObj[element] = ""
                    if (index === info.length - 1) {
                        break
                    }
                    let pvMoves = ""
                    for (let i = index + 1 i < info.length i++) {
                        pvMoves += info[i]
                        if (i !== info.length - 1) {
                            pvMoves += " "
                        }
                    }
                    infoObj[element] = pvMoves
                    pvSeen = true
                    break
                default:
                    const num = parseFloat(element)
                    if (!Number.isNaN(num)) {
                        break
                    }
                    if (pvSeen) {
                        break
                    }
                    if (element === "cp" || element === "mate") {
                        break
                    }

                    infoObj[element] = info[index + 1]

                    break
            }
        })

        return infoObj
    }

    // Receive move and make move on game client and the chess engine
    inputMove(moveObj: Move) {
        if (this.state !== EngineState.IDLE) {
            return null
        }
        this.resetInfo()

        const move = this.gameClient.move(moveObj) 

        this.moveList += moveObj.from + moveObj.to + moveObj.promotion + " "
    }

    async generateMove(times) {
        this.stopAnalysis()
        if (this.state !== EngineState.IDLE) {
            this.resetProcess()
        }

        this.state = EngineState.GENERATING_MOVE

        const positionCommand = `position startpos moves ${this.moveList}\r\n`
        this.childProcess.stdin.write(positionCommand)

        let moveCommand = `go wtime ${times.wtime} btime ${times.btime} winc ${times.winc} binc ${times.binc}\r\n`

        this.childProcess.stdin.write(moveCommand)
    }

    stopAnalysis() {
        if (this.state !== EngineState.ANALYSING) {
            return
        }
        this.childProcess.stdin.write("stop\r\n")
        this.state = EngineState.IDLE
    }

    private resetInfo() {
        this.currInfo = {}
        this.prevInfo = {}
        this.prevBestMove = ""
    }

    private resetProcess() {
        console.log("Resetting Process.")
        this.childProcess.kill()
        this.childProcess = this.createProcess()
    }

    startAnalysis(fen: string) {
        this.stopAnalysis()
        if (this.state !== EngineState.IDLE) {
            this.resetProcess()
        }
        this.state = EngineState.ANALYSING
        this.childProcess.stdin.write(`position fen ${fen}\r\n`)
        this.childProcess.stdin.write(`go\r\n`)
    }
}