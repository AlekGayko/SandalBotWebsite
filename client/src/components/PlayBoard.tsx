import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"
import { Chessboard } from "react-chessboard"
import { Chess, KING, Move, type Color, type Square } from "chess.js"
import GameOverDialogue from "./GameOverDialogue"
import { useChessSocket } from "./ws"
import type { PromotionPieceOption } from "react-chessboard/dist/chessboard/types"
import TimeSound from "../assets/TimeLow.mp3"

const MoveList = ({ game, setFen, quitGame, back }: {
    game: Chess, fen: string, setFen: (str: string) => void, 
    quitGame: () => void, back: () => void
}) => {
    const [moves, setMoves] = useState<string[]>([])
    const [moveIdx, setMoveIdx] = useState<number>(0)
    const [visualGame] = useState<Chess>(new Chess())
    const movesRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        setMoveIdx(game.history().length - 1)
        visualGame.loadPgn(game.pgn())
        setMoves(game.history())
    }, [game])

    useLayoutEffect(() => {
        const moveList = movesRef.current

        if (moveList) {
            const rowHeight = moveList.firstElementChild?.getBoundingClientRect().height ?? 0
            const maxScroll = moveList.scrollHeight - moveList.clientHeight
            moveList.scrollTop = rowHeight ? Math.round(maxScroll / rowHeight) * rowHeight : maxScroll
        }
    }, [moves])

    const goBack = () => {
        const moveIndex = visualGame.history().length - 1

        if (moveIndex === -1)
            return
        
        const tempChess = new Chess(visualGame.fen())
        tempChess.undo()
        
        visualGame.undo()
        setFen(visualGame.fen())
        setMoveIdx((prev) => prev - 1)
    }

    const goForward = () => {
        const moveIndex = visualGame.history().length

        if (visualGame.history().length === moves.length)
            return

        visualGame.move(moves[moveIndex])
        setFen(visualGame.fen())
        setMoveIdx((prev) => prev + 1)
    }

    const goToStart = () => {
        while (visualGame.history().length)
            goBack()
    }

    const goToEnd = () => {
        while (visualGame.history().length !== moves.length)
            goForward()
    }

    return (
        <>
            <button id="back" onClick={() => {quitGame(); back()}}>
                <i className="fa-solid fa-arrow-left"></i> Back
            </button>
            <div className="moves">
                <div className="moveList" ref={movesRef}>
                    {
                        moves.map((move, key) => {
                            let style = {}
                            if (key === moveIdx) {
                                style = {backgroundColor: "rgb(136, 136, 136)"}
                            }
                            return <div key={key} className="move" style={style}>{move}</div>
                        })
                    }
                </div>
                <div className="navButtons">
                    <button onClick={goToStart}><i className="fa-solid fa-less-than-equal"></i></button>
                    <button onClick={goBack}><i className="fa-solid fa-arrow-left"></i></button>
                    <button onClick={goForward}><i className="fa-solid fa-arrow-right"></i></button>
                    <button onClick={goToEnd}><i className="fa-solid fa-greater-than-equal"></i></button>
                </div>
            </div>
        </>
    )
}

const LOW_TIME_SEC = 10

const Time = ({ time, side, turn, gameOver }:
        { time: number, side: Color, turn: Color, gameOver: boolean }
    ) => {
    const timeSeconds = Math.floor(Math.max(time, 0) / 1000)
    const timeLow = timeSeconds <= LOW_TIME_SEC && turn === side
    const formattedTime = Math.floor(timeSeconds / 60) + ":" 
        + (timeSeconds % 60 < 10 ? "0" + timeSeconds % 60 : timeSeconds % 60)
    const cssColor = side === "w" ? "white": "black"
    const cssOppColor = side === "b" ? "white": "black"
    const timeStyle: CSSProperties & { "--timer-text-color": string } = {
        backgroundColor: turn === side && !gameOver ? cssColor : "grey",
        "--timer-text-color": turn === side && !gameOver ? cssOppColor : cssColor
    }
    
    return (
        <div className={`timer ${timeLow ? 'time-low' : ''}`} style={timeStyle}>
            {formattedTime}
        </div>
    )
}

type Result = {
    type: string,
    winningSide: "White" | "Black",
    losingSide: "White" | "Black",
    botWon: boolean
}

type OptionSquares = { 
    [moveTo: string]: { 
        background: string, 
        borderRadius?: string 
    } 
}

type RightClickedSquares = {
    [square: string]: {
        backgroundColor: string
    } | undefined
}

type KingSquare = {
    [square: string]: {
        backgroundColor: string
    }
}

export const PlayBoard = ({ firstMove: userColor, time, increment, back }:
        { firstMove: Color, time: number, increment: number, back: () => void }
    ) => {
    const timeMs = time * 60 * 1000
    const [game, setGame] = useState(new Chess())
    const [fen, setFen] = useState((new Chess()).fen())
    const [showPromotionDialog, setShowPromotionDialog] = useState(false)
    const [orientation, setOrientation] = useState(userColor)
    const [optionSquares, setOptionSquares] = useState<OptionSquares | null>(null)
    const [kingCheckSquare, setKingCheckSquare] = useState<KingSquare | null>(null)

    const [promotionToSquare, setPromotionToSquare] = useState<Square | null>(null)
    const [leftClickedSquare, setLeftClickedSquare] = useState<Square | null>(null)
    const [rightClickedSquares, setRightClickedSquares] = useState<RightClickedSquares>({})

    const [premoveGame, setPremoveGame] = useState(new Chess())
    const [premoves, setPremoves] = useState<string[]>([])

    const [times, setTimes] = useState({ w: timeMs, b: timeMs })

    const [gameOver, setGameOver] = useState(false)
    const [result, setResult] = useState<Result | null>(null)

    const gameStartMsg = {
        type: 'game',
        cmd: 'start',
        gameInfo: {
            userColor: userColor,
            fen: game.fen(),
            times: {
                sides: { w: timeMs, b: timeMs },
                inc: { w: increment * 1000, b: increment * 1000 }
            }
        }
    }

    const { isConnected, sendMessage } = useChessSocket(gameStartMsg, (event) => {
        try {
            const jsonMsg = JSON.parse(event.data)
            
            switch (jsonMsg.type) {
                case "ack":
                    const { state: ackState } = jsonMsg
                    if (!ackState)
                        break
                    
                    const { times: ackTimes } = ackState

                    setTimes(ackTimes.sides)
                    break
                case "engine move":
                    const { state: engineState } = jsonMsg
                    const { times, moves } = engineState
                    const newMove = moves.pop()

                    setTimes(times.sides)
                    makeMove(newMove)
                    break
            }
        } catch (error) {
            console.error(error)
        }
    })

    useEffect(() => {
        setFen(game.fen())
        handlePremoves()
        handleCheck()
    }, [game])

    useEffect(() => {
        setGameOver(!isConnected)
    }, [isConnected])

    const gameRef = useRef(game)
    gameRef.current = game
    const gameOverRef = useRef(gameOver)
    gameOverRef.current = gameOver

    useEffect(() => {
        const intervalId = setInterval(() => {
            if (gameOverRef.current) {
                clearInterval(intervalId)
                return
            }

            const color = gameRef.current.turn()

            setTimes((prevTimes) => {
                const currSideTime = prevTimes[color]

                if (currSideTime <= 0) {
                    const winningSide = color === "b" ? "White" : "Black"
                    const losingSide = winningSide === "White" ? "Black" : "White"
                    const botWon = !isBotTurn()

                    quitGame()

                    setGameOver(true)
                    setResult({
                        type: "TimeOut",
                        winningSide: winningSide,
                        losingSide: losingSide,
                        botWon: botWon
                    })

                    clearInterval(intervalId)
                    return prevTimes
                }

                const newTime = currSideTime - 1000

                if (newTime <= LOW_TIME_SEC * 1000 && color === userColor) {
                    triggerLowTimeAudio()
                }

                return {
                    ...prevTimes,
                    [color]: newTime
                }
            })
        }, 1000)

        // Cleanup function stops the interval on unmount or before re-running
        return () => clearInterval(intervalId)
    }, [])

    useEffect(() => {
        logResult()
    }, [game])

    const audioRef = useRef<HTMLAudioElement | null>(null)
    const audioPlayedRef = useRef<boolean>(false)

    const triggerLowTimeAudio = () => {
        if (audioPlayedRef.current)
            return
        console.log(audioPlayedRef.current)
        if (!audioRef.current) {
            audioRef.current = new Audio(TimeSound)
            audioPlayedRef.current = true
        }

        audioRef.current.currentTime = 0
        audioRef.current.play().catch((err) => {
            console.error('Audio could not play: ', err)
        })
    }

    const handlePremoves = () => {
        const tempgame = new Chess()
        tempgame.loadPgn(game.pgn())
        try {
            const [premove, ...futureMoves] = premoves

            tempgame.move(premove)
            
            makeMove(premove)

            setPremoves((prev) => prev.slice(1))

            for (const move of futureMoves) {
                tempgame.setTurn(userColor)
                tempgame.move(move)
            }
        } catch (error) {
            clearPremoves()
        }
        tempgame.setTurn(userColor)
        console.log('tempgame color: ', tempgame.turn())
        setPremoveGame(new Chess(tempgame.fen())) 
    }

    const handleCheck = () => {
        if (!game.isCheck())
            return

        const [square]: Square[] = game.findPiece({ type: KING, color: game.turn() })
        const colour = "rgba(255, 0, 0, 0.62)"

        if (!square)
            return

        setKingCheckSquare({
            [square]: {
                backgroundColor: colour
            }
        })
    }

    const clearPremoves = () => {
        setPremoveGame(new Chess(game.fen()))
        setPremoves([])
    }

    const isBotTurn = () => gameRef.current.turn() !== userColor
    
    const incrementTime = () => {
        if (gameOver) {
            return
        }

        if (increment <= 0) {
            return
        }

        const color = game.turn()
        setTimes({
            ...times,
            [color]: times[color] + increment
        })
    }

    const quitGame = async () => {
        try {
            setGameOver(true)
            const msg = { type: "game", cmd: "end" }
            sendMessage(msg)
        } catch (error) {
            console.error(error)
        }
    }
    
    const makeMove = (move: string) => {
        incrementTime()

        if (game.turn() === userColor) {
            sendMessage({
                type: 'game',
                cmd: 'makeMove',
                move: move
            })
        }

        const tempGame = new Chess()
        tempGame.loadPgn(game.pgn())
        tempGame.move(move)
        setGame(tempGame)
    }

    const makePremove = (move: string) => {
        if (!isBotTurn())
            return

        const tempGame = new Chess(premoveGame.fen())
        tempGame.move(move)
        tempGame.setTurn(userColor)
        setFen(tempGame.fen())
        setPremoveGame(tempGame)
        setPremoves((prev) => [...prev, move])
    }

    const logResult = () => {
        if (!game.isGameOver()) {
            return
        }

        const winningSide = game.turn() === "b" ? "White" : "Black"
        const losingSide = winningSide === "White" ? "Black" : "White"
        const botWon = !isBotTurn()
        let result: Result

        if (game.isCheckmate()) {
            result = { type: "Checkmate", winningSide: winningSide, losingSide: losingSide, botWon: botWon }
        } else if (game.isThreefoldRepetition()) {
            result = { type: "Threefold", winningSide: winningSide, losingSide: losingSide, botWon: botWon }
        } else if (game.isStalemate()) {
            result = { type: "Stalemate", winningSide: winningSide, losingSide: losingSide, botWon: botWon }
        } else if (game.isInsufficientMaterial()) {
            result = { type: "InsufficientMaterial", winningSide: winningSide, losingSide: losingSide, botWon: botWon }
        } else if (game.isDraw()) {
            result = { type: "FiftyMoveRule", winningSide: winningSide, losingSide: losingSide, botWon: botWon }
        } else {
            return
        }

        setGameOver(true)
        setResult(result)

        quitGame()
    }

    const getMoveOptions = (chess: Chess, square: Square) => {
        const moves = chess.moves({
            square,
            verbose: true
        })

        if (moves.length === 0) {
            setOptionSquares(null)
            return false
        }

        const newSquares: OptionSquares = {}

        moves.forEach(move => {
            newSquares[move.to] = {
                background: chess.get(move.to) && chess.get(move.to)?.color !== chess.get(square)?.color 
                ? "radial-gradient(circle, rgba(0,0,0,.1) 85%, transparent 85%)" 
                : "radial-gradient(circle, rgba(0,0,0,.1) 25%, transparent 25%)",
                borderRadius: "50%"
            }
        })

        newSquares[square] = {
            background: "rgba(255, 255, 0, 0.4)"
        }

        setOptionSquares(newSquares)

        return true
    }

    const onSquareClick = (square: Square): boolean => {
        setRightClickedSquares({})
        console.log(premoveGame.turn())
        // If not users turn or game over
        if (gameOver)
            return false

        const chess = isBotTurn() ? premoveGame : game

        // If current board is not up to date
        if (!isBotTurn() && fen !== game.fen())
            return false

        // If square has legal moves
        const hasMoveOptions = getMoveOptions(chess, square)
        console.log('hasMoveOptions: ', hasMoveOptions)
        // from square
        if (!leftClickedSquare) {
            if (hasMoveOptions) {
                setLeftClickedSquare(square)
            }
            return false
        }

        // Check if valid move before showing dialog
        const moves: Move[] = chess.moves({
            square: leftClickedSquare,
            verbose: true
        })
        console.log('moves: ', moves)
        const foundMove = moves.find(m => m.from === leftClickedSquare && m.to === square)
        // Not a valid move
        if (!foundMove) {
            // If new piece, setMoveFrom, otherwise clear moveFrom
            setLeftClickedSquare(hasMoveOptions ? square : null)

            return hasMoveOptions
        }

        // Valid move
        setLeftClickedSquare(null)
        setOptionSquares(null)

        // if promotion move
        if (foundMove.isPromotion()) {
            setPromotionToSquare(square)
            setShowPromotionDialog(true)
            return true
        }

        try {
            if (isBotTurn()) {
                makePremove(foundMove.san)
            } else {
                makeMove(foundMove.san)
            }
            return true
        } catch (error) {
            console.error(error)
            return false
        }
    }

    const dragBegin = (_piece: string, sourceSquare: Square): any => {
        onSquareClick(sourceSquare)
    }

    const pieceDrop = (_sourceSquare: Square, targetSquare: Square, _piece: string) => {
        return onSquareClick(targetSquare)
    }

    const onSquareRightClick = (square: Square) => {
        clearPremoves()
        const colour = "rgba(255, 73, 73, 0.62)"

        setRightClickedSquares({
            ...rightClickedSquares,
            [square]: rightClickedSquares[square] && rightClickedSquares[square]?.backgroundColor === colour ? undefined : {
                backgroundColor: colour
            }
        })
    }

    const onPromotionPieceSelect = (piece: PromotionPieceOption | undefined, promoteFromSquare?: Square, promoteToSquare?: Square) => {
        if (!piece || !promoteFromSquare || promoteToSquare) {
            return false
        }

        if (isBotTurn()) {
            return false
        }

        // if no piece passed then user has cancelled dialog, don't make move and reset
        if (piece) {  
            makeMove(`${promoteFromSquare}${promoteToSquare}${piece.toLowerCase()}`)
        }

        setLeftClickedSquare(null)
        setShowPromotionDialog(false)
        setPromotionToSquare(null)
        setOptionSquares(null)

        return true
    }

    const resign = () => {
        quitGame()
        const winningSide = userColor === "b" ? "White" : "Black"
        const losingSide = winningSide === "White" ? "Black" : "White"
        const botWon = true

        setGameOver(true)
        setResult({ 
            type: "Resignation", 
            winningSide,
            losingSide,
            botWon
        })
    }

    const customSquareStyles = fen === game.fen() ? (
        {
            ...optionSquares,
            ...rightClickedSquares,
            ...kingCheckSquare
        }
    ) : (
        {}
    )

    return (
        <div className="playContainer">
            <div className="boardContainerPlay">
                <Time time={times[orientation === "w" ? "b" : "w"]} side={orientation === "w" ? "b" : "w"} gameOver={gameOver} turn={game.turn()} />
                <Chessboard id="ClickToMove" position={fen} boardOrientation={orientation === "w" ? "white" : "black"} 
                    arePiecesDraggable={!gameOver} onPieceDragBegin={dragBegin} onPieceDrop={pieceDrop}
                    onSquareClick={onSquareClick} onSquareRightClick={onSquareRightClick} 
                    onPromotionPieceSelect={onPromotionPieceSelect} customSquareStyles={customSquareStyles} 
                    promotionToSquare={promotionToSquare} showPromotionDialog={showPromotionDialog} 
                />
                <Time time={times[orientation]} side={orientation} gameOver={gameOver} turn={game.turn()} />
                <div id="flipContainer">
                    <button id="flip" onClick={() => {setOrientation(orientation === "w" ? "b" : "w")}}><i className="fa-solid fa-retweet"></i></button>
                </div>
            </div>
            <div className="sideMenuPlay">
                <MoveList game={game} fen={fen} setFen={setFen} quitGame={quitGame} back={back} />
                {
                    !result ? (
                        <button id="resign" onClick={resign}><i className="fa-regular fa-flag"></i> Resign</button>
                    ) : (
                        ''
                    )
                }
                <GameOverDialogue result={result} />
            </div>
        </div>
    )
}