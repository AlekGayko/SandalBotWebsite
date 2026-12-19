import React, { Component, useEffect, useState } from "react"
import { Chessboard } from "react-chessboard"
import { Chess } from "chess.js"
import axios from "axios"
import FenParser from "@chess-fu/fen-parser"

const EvalBar = ({ game, evaluation }) => {
    const isMate = evaluation instanceof String && evaluation[0] === "M"
    let evalBarStyle = { 
        color: evaluation >= 0 ^ game.turn() === "b" ? "black" : "white", 
        top: evaluation >= 0 ^ game.turn() === "b" ? "2.5%" : "97.5%" 
    }

    let evalHeight = 50 + evaluation ? Math.min(45, Math.abs(0.2 * evaluation ** 3)) * Math.sign(evaluation) : 0
    
    if (isMate) {
        const whiteWinning = parseInt(evaluation.slice(1)) >= 0 ^ game.turn() === "b"
        evalBarStyle = { color: whiteWinning ? "black" : "white", top: whiteWinning ? "2.5%" : "97.5%" }
        evalHeight = whiteWinning ? 100 : 0
    }

    return (
        <div className="evalBar">
            <div style={{ height: `${ evalHeight }%` }}></div>
            <p style={evalBarStyle}>{evaluation}</p>                
        </div>
    )
}

const PieceSelect = ({ select, selectedSidePiece }) => {
    const colorChars = ["l", "d"]
    const pieceChars = ["p", "b", "n", "r", "q", "k"]

    return (
        <div className="pieceSelect">
            <div>
                {
                    colorChars.map(color => (
                        pieceChars.map(piece => {
                            const pieceStr = `${piece}${color}`
                            return (
                                <button key={pieceStr} value={pieceStr} onClick={select} style={{backgroundColor: selectedSidePiece?.str === pieceStr ? "var(--opposite-color)" : ""}}>
                                    <img src={`pieces/Chess_${pieceStr}t60.png`} alt={pieceStr} />
                                </button>
                            )
                        })
                    ))
                }
            </div>
        </div>
    )
}

export const AnalysisBoard = ({}) => {
    const { game, setGame } = useState(new Chess())
    const { info, setInfo } = useState(null)
    const { fenInput, setFenInput } = useState('')
    const { pv, setPv } = useState(null)
    const { evaluation, setEvaluation } = useState(null)
    const { bestMove, setBestMove } = null
    const { selectedSidePiece, setSelectedSidePiece } = useState(null)

    const socketUrl = `wss://localhost/ws/`
    const { socket, setSocket } = useState(createSocket)

    useEffect(() => {
        if (socket.readyState === socket.CLOSED) {
            setGame(new Chess())
            setSocket(createSocket())
        }
    }, [socket.readyState])

    const createSocket = () => {
        const socket = new WebSocket(socketUrl)

        socket.onopen = () => {
            console.log('Socket Connected.')

            updateAnalysis()
        }

        socket.onmessage = (event) => {
            try {
                const jsonMsg = JSON.parse(event.data)

                console.log('Message Received', jsonMsg)

                if (jsonMsg.type === "info") {
                    const { info } = jsonMsg
                    const badInfo = !info.depth || !info.score || !info.pv

                    if (badInfo)
                        return

                    setBestMove(info.pv[0] ?? null)
                    calculateEval(info.score)
                    transformPv(info?.pv)
                    setInfo({
                        info
                    })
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

    const calculateEval = (score) => {
        let newEval = null
        if (score instanceof String && score.slice(0, 4) === "mate") {
            newEval = "M" + Math.abs(parseInt(info.score?.slice(4)))
        } else if (score instanceof Number) {
            const sign = info.score >= 0 ? "+" : ""
            newEval = sign + (info.score / 100)
        }

        setEvaluation(newEval)

        let evalBarStyle = {}
        let evalHeight = 50 + Math.min(45, Math.abs(0.2 * evaluation ** 3)) * Math.sign(evaluation)
        let evalStyle = { 
            backgroundColor: evaluation >= 0 ^ game.turn() === "b" ? "white" : "black", 
            color:  evaluation >= 0 ^ game.turn() === "b" ? "black" : "white" 
        }
        if (evaluation[0] === "M") {
            const whiteWinning = parseInt(info.score.slice(4)) >= 0 ^ game.turn() === "b"
            evalBarStyle = { color: whiteWinning ? "black" : "white", top: whiteWinning ? "2.5%" : "97.5%" }
            evalHeight = whiteWinning ? 100 : 0
            evalStyle = { backgroundColor: whiteWinning ? "white" : "black", color:  whiteWinning ? "black" : "white" }
        } else {
            evalBarStyle = { 
                color: evaluation >= 0 ^ game.turn() === "b" ? "black" : "white", 
                top: evaluation >= 0 ^ game.turn() === "b" ? "2.5%" : "97.5%" 
            }
        }
    }

    const transformPv = (pv) => {
        if (!pv || !pv?.length) {
            setPv(null)
        }

        const chess = new Chess(game.fen())
        let transformedPV = ""
        pv.forEach((pvMove, idx) => {
            const move = chess.move(pvMove)

            if (idx % 2 === 0)
                transformedPV += `${idx + 1}. `
            transformedPV += move.san + " "
        })

        setPv(transformedPV)
    }

    const updateAnalysis = async () => {
        if (socket.readyState !== socket.OPEN) {
            return
        }
        try {
            setInfo(null)
            const endMsg = JSON.stringify({ type: "analysis", cmd: "end" })
            socket.send(endMsg)
            const startMsg = JSON.stringify({ type: "analysis", cmd: "start", fen: game.fen() })
            socket.send(startMsg)
        } catch (error) {
            console.error(error)
        }
    }

    const changeTurn = (side) => {
        game.setTurn(side)
    }

    const onDrop = (sourceSquare, targetSquare, piece) => {
        try {
            game.remove(sourceSquare)
            game.put({ type: piece[1], color: piece[0]}, targetSquare)

            updateAnalysis()

            return true
        } catch (error) {
            console.error(error)
            return false
        }
    }

    const onSquareClick = (square) => {
        try {
            if (!selectedSidePiece) {
                return
            }

            game.put({ type: selectedSidePiece.type, color: selectedSidePiece.color }, square)

            setSelectedSidePiece(null)

            updateAnalysis()
        } catch (error) {
            console.error(error)
            return
        }
    }

    const selectSidePiece = (event) => {
        const alt = event.target.alt
        const color = alt[1] === "l" ? "w" : "b"
        const piece = alt[0].toUpperCase()

        // If clicking on same side piece
        if (alt === selectedSidePiece.str) {
            setSelectedSidePiece(null)
        } 
        // If clicking on new side piece
        else {
            setSelectedSidePiece({
                type: piece, color: color, str: alt
            })
        }
        
    }

    const switchSides = (event) => {
        const newSide = event.target.value

        changeTurn(newSide)

        updateAnalysis()
    }

    const changeFEN = () => {
        const fen = new FenParser(fenInput) 

        if (!fen.isValid) {
            setFenInput('')
            return
        }
        
        game.load(fenInput)
        setFenInput('')

        updateAnalysis()
    }

    const isMate = evaluation instanceof String && evaluation[0] === "M"
    let evalStyle = { 
        backgroundColor: evaluation >= 0 ^ game.turn() === "b" ? "white" : "black", 
        color:  evaluation >= 0 ^ game.turn() === "b" ? "black" : "white" 
    }
    if (isMate) {
        const whiteWinning = parseInt(evaluation.slice(1)) >= 0 ^ game.turn() === "b"
        evalStyle = { backgroundColor: whiteWinning ? "white" : "black", color:  whiteWinning ? "black" : "white" }
    }
    return (
        <div className="analysisContainer">
            <div className="board-eval">
                <div className="boardContainerAnalysis">
                    <EvalBar game={game} evaluation={evaluation} />
                    <Chessboard id="defaultBoard" position={game.fen()} onPieceDrop={onDrop} onSquareClick={onSquareClick} customBoardStyle={{
                    borderRadius: "4px",
                    boxShadow: "0 2px 10px rgba(0, 0, 0, 0.5)"
                    }} customArrows={bestMove ? [[(bestMove.substring(0, 2)), (bestMove.substring(2, 4)), "rgb(0, 128, 0)"]] : undefined} />
            </div>
            </div>
            <div className="sideMenuAnalysis">
                <div className="depth-pv">
                    <div>
                        Depth={info?.depth ?? " - "}
                    </div>
                    <div className="eval-pv-container">
                        <div className="eval" style={evalStyle}>{ evaluation ?? "-" }</div>
                        <div className="pv">{pv ?? " - "}</div>
                    </div>
                </div>
                <div className="fenDisplay">
                    <input type="text" value={game.fen()} readOnly/>
                </div>
                <div className="fenChanger">
                    <input type="text" placeholder="FEN" value={fenInput} 
                    onChange={(event) => {setFenInput(event.target.value)}} />
                    <button onClick={changeFEN}>Load</button>
                </div>
                <select className="sideSwitcher" value={game.turn()} onChange={switchSides}>
                    <option value="w">White to move</option>
                    <option value="b">Black to move</option>
                </select>
                <button id="reset" onClick={() => { game.reset(); updateAnalysis() }}>Reset</button>
                <PieceSelect select={selectSidePiece} selectedSidePiece={selectedSidePiece} />
            </div>
        </div>
    )
}