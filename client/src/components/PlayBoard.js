import React, { useEffect, useState } from "react"
import { Chessboard } from "react-chessboard"
import { Chess } from "chess.js"
import GameOverDialogue from "./GameOverDialogue"
import { useChessSocket } from "./ws"

const MoveList = ({ game, fen, setFen, quitGame, back }) => {
    const { moveIndex, setMoveIndex } = useState(0)
    const { visualGame, setVisualGame } = useState((new Chess()).loadPgn(game.pgn()))
    const movesRef = React.createRef()

    const scrollToBottom = () => {
        if (movesRef.current) {
            movesRef.current.scrollTop = movesRef.current.scrollHeight
        }
    }

    const moves = () => game.history()

    const goBack = () => {
        visualGame.undo()

        if (moveIndex === 0) {
            return false
        }

        setMoveIndex(Math.max(moveIndex - 1, 0))

        setFen(visualGame.fen())

        return true
    }

    const goForward = () => {
        const moves = moves()
        const maxIndex = moves.length
        if (moveIndex >= maxIndex) {
            return false
        }

        visualGame.move(moves[moveIndex])
        
        setMoveIndex(Math.min(moveIndex + 1, maxIndex))
        setFen(visualGame.fen())

        return true
    }

    const goToStart = () => {
        while (goBack());
    }

    const goToEnd = () => {
        while (goForward());
    }

    scrollToBottom()

    let fillerSquares = []
    if (moves().length < 12 * 2) {
        for (let i = 0; i < (12 * 2 - moves().length); i++) {
            fillerSquares.push(0)
        }
    } else if (moves().length % 2 === 1) {
        fillerSquares.push(0)
    }

    return (
        <>
            <button id="back" onClick={() => {quitGame(); back()}}>
                <i className="fa-solid fa-arrow-left"></i> Back
            </button>
            <div className="moves">
                <div className="moveList" ref={movesRef}>
                    {
                        moves().map((move, key) => {
                            let style = {}
                            if (key === moveIndex - 1) {
                                style = {backgroundColor: "rgb(136, 136, 136)"}
                            }
                            return <div key={key} className="move" style={style}>{move}</div>
                        })
                    }
                    {
                        fillerSquares.map((element, index) => (
                            <div key={index} className="move"></div>
                        ))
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

export const PlayBoard = ({ firstMove: userColor, time, increment, back }) => {
    const [game, setGame] = useState(new Chess())
    const [fen, setFen] = useState((new Chess()).fen())
    const [showPromotionDialog, setShowPromotionDialog] = useState(false)
    const [orientation, setOrientation] = useState(userColor)
    const [optionSquares, setOptionSquares] = useState(null)

    const [promotionToSquare, setPromotionToSquare] = useState(null)
    const [leftClickedSquare, setLeftClickedSquare] = useState(null)
    const [rightClickedSquares, setRightClickedSquares] = useState(null)
    const [times, setTimes] = useState({ w: time, b: time })

    const [gameOver, setGameOver] = useState(false)
    const [result, setResult] = useState(null)
    
    const socketUrl = `wss://localhost/ws/`
    const [socket, setSocket] = useState(createSocket())
    const [gameRunning, setGameRunning] = useState(false)

    const gameStartMsg = {
        type: 'game',
        cmd: 'start',
        gameInfo: {
            userColor: userColor,
            fen: game.fen(),
            times: {
                sides: { w: time * 1000, b: time * 1000 },
                inc: { w: increment * 1000, b: increment * 1000 }
            }
        }
    }

    const { isConnected, sendMessage } = useChessSocket(gameStartMsg, (event) => {
        try {
            const jsonMsg = JSON.parse(event.data)
            console.log('Message Received', jsonMsg)

            switch (jsonMsg.type) {
                case "ack":
                    if (!gameRunning) {
                        setGameRunning(true)
                    }
                    break
                case "engine move":
                    const { state } = jsonMsg
                    const newMove = state.moves.pop()

                    makeMove(newMove)
                    break
            }
        } catch (error) {
            console.error(error)
        }
    })


    useEffect(() => {
        if (socket.readyState === socket.CLOSED) {
            setGame(new Chess())
            setSocket(createSocket())
        }
    }, [socket.readyState])

    useEffect(() => {
        if (gameRunning) {
            return
        }
        const intervalId = setInterval(() => {
            if (gameOver) {
                return
            }

            const color = game.turn()
            const currSideTime = times[color]

            if (currSideTime <= 0) {
                if (!gameOver) {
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
                }

                clearInterval(intervalId)
                return
            }

            setTimes({
                ...times,
                [color]: Math.max(times[color] - 1, 0)
            })
        }, 1000)

        // Cleanup function stops the interval on unmount or before re-running
        return () => clearInterval(intervalId)
    }, [gameRunning])

    const isBotTurn = () => game.turn() !== userColor
    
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

    const createSocket = () => {
        const socket = new WebSocket(socketUrl)

        socket.onopen = () => {
            console.log('Socket Connected.')
            const initMsg = {
                type: 'game',
                cmd: 'start',
                gameInfo: {
                    userColor: userColor,
                    fen: game.fen(),
                    times: {
                        sides: { w: time * 1000, b: time * 1000 },
                        inc: { w: increment * 1000, b: increment * 1000 }
                    }
                }
            }
            socketSend(initMsg)
        }

        socket.onmessage = (event) => {
            try {
                const jsonMsg = JSON.parse(event.data)
                console.log('Message Received', jsonMsg)

                switch (jsonMsg.type) {
                    case "ack":
                        if (!gameRunning) {
                            setGameRunning(true)
                        }
                        break
                    case "engine move":
                        const { state } = jsonMsg
                        const newMove = state.moves.pop()

                        makeMove(newMove)
                        break
                }
            } catch (error) {
                console.error(error)
            }
        }

        socket.onerror = (error) => {
            console.error(error)
        }

        socket.onclose = () => {
            console.error('Socket Closed.')
        }

        return socket
    }

    const socketSend = (obj) => {
        if (socket.readyState !== socket.OPEN) {
            return
        }

        const str = JSON.stringify(obj)
        socket.send(str)
    }

    const quitGame = async () => {
        try {
            setGameOver(true)
            const msg = { type: "game", cmd: "quit" }
            socketSend(msg)
            socket.close()
        } catch (error) {
            console.error(error)
        }
    }
    
    const makeMove = (move) => {
        incrementTime()

        if (game.turn() === userColor) {
            socket.send(JSON.stringify({
                type: 'game',
                cmd: 'makeMove',
                move: move
            }))
        }

        game.move(move)
        setFen(game.fen())

        logResult()
        console.log(move)
    }

    const logResult = () => {
        if (!gameOver) {
            return
        }

        const winningSide = game.turn() === "b" ? "White" : "Black"
        const losingSide = winningSide === "White" ? "Black" : "White"
        const botWon = !isBotTurn()
        let result = null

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
        }

        if (result) {
            setGameOver(true)
            setResult(result)

            quitGame()
        }
    }

    const getMoveOptions = (square) => {
        const moves = game.moves({
            square,
            verbose: true
        })

        if (moves.length === 0) {
            setOptionSquares(null)
            return false
        }

        const newSquares = {}

        moves.forEach(move => {
            newSquares[move.to] = {
                background: game.get(move.to) && game.get(move.to).color !== game.get(square).color 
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

    const onSquareClick = (square) => {
        setRightClickedSquares(null)

        // If not users turn or game over
        if (gameOver || isBotTurn())
            return
        // If current board is not up to date
        if (fen !== game.fen())
            return

        // If square has legal moves
        const hasMoveOptions = getMoveOptions(square)

        // from square
        if (!leftClickedSquare) {
            if (hasMoveOptions) {
                setLeftClickedSquare(square)
            }
            return
        }

        // check if valid move before showing dialog
        const moves = game.moves({
            leftClickedSquare,
            verbose: true
        })
        const foundMove = moves.find(m => m.from === leftClickedSquare && m.to === square)
        // Not a valid move
        if (!foundMove) {
            // If new piece, setMoveFrom, otherwise clear moveFrom
            setLeftClickedSquare(hasMoveOptions ? square : null)

            return
        }

        // Valid move
        setLeftClickedSquare(null)
        setOptionSquares(null)

        // if promotion move
        if (foundMove.isPromotion()) {
            setPromotionToSquare(square)
            setShowPromotionDialog(true)
            return
        }

        try {
            makeMove(foundMove.san)
        } catch (error) {
            console.error(error)
        }
    }

    const onSquareRightClick = (square) => {
        const colour = "rgba(0, 0, 255, 0.4)"
        setRightClickedSquares({
            ...rightClickedSquares,
            [square]: rightClickedSquares[square] && rightClickedSquares[square].backgroundColor === colour ? undefined : {
                backgroundColor: colour
            }
        })
    }

    const onPromotionPieceSelect = (piece, promoteFromSquare, promoteToSquare) => {
        if (isBotTurn()) {
            return false
        }
        // if no piece passed then user has cancelled dialog, don't make move and reset
        if (piece) {  
            makeMove({
                from: promoteFromSquare,
                to: promoteToSquare,
                promotion: piece[1].toLowerCase()
            })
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
            ...rightClickedSquares
        }
    ) : (
        {}
    )

    const whiteTime = Math.floor(times.w / 60) + ":" + (times.w % 60 < 10 ? "0" + times.w % 60 : times.w % 60)
    const blackTime = Math.floor(times.b / 60) + ":" + (times.b % 60 < 10 ? "0" + times.b % 60 : times.b % 60)

    const whiteTimeStyle = { 
        backgroundColor: game.turn() === "w" && !gameOver ? "white" : "grey" 
    }

    const blackTimeStyle = { 
        backgroundColor: game.turn() === "b" && !gameOver ? "black" : "grey", 
        color: game.turn() === "b" && !gameOver ? "white" : "black"
    }
    return (
        <div className="playContainer">
            <div className="boardContainerPlay">
                <div className="timer" style={orientation === "w" ? blackTimeStyle : whiteTimeStyle}>{orientation === "w" ? blackTime : whiteTime}</div>
                <Chessboard id="ClickToMove" position={fen} boardOrientation={orientation} arePiecesDraggable={false} onSquareClick={onSquareClick} 
                    onSquareRightClick={onSquareRightClick} onPromotionPieceSelect={onPromotionPieceSelect} 
                    customSquareStyles={customSquareStyles} promotionToSquare={promotionToSquare} showPromotionDialog={showPromotionDialog} 
                />
                <div className="timer" style={orientation === "b" ? blackTimeStyle : whiteTimeStyle}>{orientation === "b" ? blackTime : whiteTime}</div>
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