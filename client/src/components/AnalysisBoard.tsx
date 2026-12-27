import { useEffect, useState } from "react"
import { Chessboard } from "react-chessboard"
import { Chess, Move, type Color, type PieceSymbol, type Square } from "chess.js"
import FenParser from "@chess-fu/fen-parser"
import { useChessSocket } from "./ws.ts"

type Evaluation = {
    type: "mate" | "cp",
    value: string
}

const EvalBar = ({ game, evaluation }: { game: Chess, evaluation: Evaluation | null }) => {
    type EvalBarStyle = {
        color: string,
        top: string
    }
    const [evalBarStyle, setEvalBarStyle] = useState<EvalBarStyle | null>(null)
    const [evalHeight, setEvalHeight] = useState<number>(50)
    const [score, setScore] = useState<number | string>("-")
    
    useEffect(() => {
        if (evaluation === null) {
            return
        }

        const { type, value: score } = evaluation
        const numEval: number = parseFloat(score)

        if (type === "mate") {
            const numMateMoves: number = parseInt(score)
            setScore(`M${Math.abs(numMateMoves)}`)
            setEvalBarStyle({ color: numEval >= 0 ? "black" : "white", top: numEval >= 0 ? "97.5%" : "2.5%" })
            setEvalHeight(numEval >= 0 ? 0 : 100)
        } else if (type === "cp") {
            setScore(score)
            setEvalHeight(50 - Math.min(45, Math.abs(0.2 * numEval ** 3)) 
            * Math.sign(numEval))
            setEvalBarStyle({ 
                color: numEval >= 0 ? "black" : "white", 
                top: numEval >= 0 ? "97.5%" : "2.5%" 
            })
        }
    }, [evaluation, game])

    return (
        <div className="evalBar">
            <div style={{ height: `${ evalHeight }%` }}></div>
            <p style={evalBarStyle ?? {}}>{score ?? "-"}</p>                
        </div>
    )
}

type SidePieceSelect = {
    type: string, color: Color, str: string
}

const PieceSelect = ({ select, selectedSidePiece }: 
    { select: (event: React.MouseEvent<HTMLButtonElement>) => void, selectedSidePiece: SidePieceSelect | null }) => {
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

type UCIInfo = {
    depth: number,
    score: {
        type: "mate" | "cp",
        value: number
    },
    pv: string[]
}

export const AnalysisBoard = () => {
    const [game, setGame] = useState<Chess>(new Chess())
    const [info, setInfo] = useState<UCIInfo | null>(null)
    const [fenInput, setFenInput] = useState<string>('')
    const [pv, setPv] = useState<string | null>(null)
    const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
    const [bestMove, setBestMove] = useState<Move | null>(null)
    const [selectedSidePiece, setSelectedSidePiece] = useState<SidePieceSelect | null>(null)

    const { isConnected, sendMessage, reconnect } = useChessSocket(
        { type: "analysis", cmd: "start", fen: game.fen() }, 
        (event) => {
        try {
            const jsonMsg = JSON.parse(event.data)

            if (jsonMsg.type === "info") {
                const { info } = jsonMsg
                const badInfo = !info.depth || !info.score || !info.pv

                if (badInfo)
                    return

                const tempBoard = new Chess(game.fen())
                const tempMove = tempBoard.move(info.pv[0])

                setInfo(null)

                setBestMove(tempMove ?? null)
                calculateEval(info.score)
                transformPv(info?.pv)
                setInfo(info)
            }
        } catch (error) {
            console.error(error)
        }
    })

    useEffect(() => {
        updateAnalysis()
    }, [game])

    const calculateEval = (score: { type: "mate" | "cp", value: number }) => {
        const { type, value } = score

        const whiteScore = value * (game.turn() === "w" ? 1 : -1)

        if (type === "mate") {
            setEvaluation({
                type,
                value: `${whiteScore}`
            })
        } else if (type === "cp") {
            const sign = whiteScore >= 0 ? "+" : ""
            setEvaluation({
                type,
                value: sign + (whiteScore / 100)
            })
        }
    }

    const transformPv = (pv: string[]) => {
        if (!pv || !pv?.length) {
            setPv(null)
        }

        const chess = new Chess(game.fen())
        let transformedPV: string = ""
        pv.forEach((pvMove: string, idx) => {
            const move = chess.move(pvMove)

            if (idx % 2 === 0)
                transformedPV += `${idx + 1}. `
            transformedPV += move.san + " "
        })

        setPv(transformedPV)
    }

    const updateAnalysis = async () => {
        if (!isConnected) {
            reconnect()
        }
        try {
            const startMsg = { type: "analysis", cmd: "start", fen: game.fen() }
            const endMsg = { type: "analysis", cmd: "end" }
            console.log(startMsg)
            sendMessage(endMsg)
            sendMessage(startMsg)
        } catch (error) {
            console.error(error)
        }
    }

    const changeTurn = (side: Color) => {
        const tempGame = new Chess(game.fen())
        tempGame.setTurn(side)
        setGame(tempGame)
    }

    const onDrop = (sourceSquare: Square, targetSquare: Square, piece: string) => {
        try {
            const [color, type] = piece

            if (!color || !type) 
                return false

            const tempGame = new Chess(game.fen())
            tempGame.remove(sourceSquare)
            tempGame.put({ 
                type: type.toLowerCase() as PieceSymbol, 
                color: color as Color 
            }, targetSquare)

            setGame(tempGame)

            return true
        } catch (error) {
            console.error(error)
            return false
        }
    }

    const onSquareClick = (square: Square) => {
        try {
            if (!selectedSidePiece) {
                return
            }
            const { type, color } = selectedSidePiece

            const tempGame = new Chess(game.fen())
            tempGame.put({ type: type.toLowerCase() as PieceSymbol, color: color }, square)
            setGame(tempGame)

            setSelectedSidePiece(null)
        } catch (error) {
            console.error(error)
            return
        }
    }

    const selectSidePiece = (event: React.MouseEvent<HTMLButtonElement>) => {
        if (!(event.target instanceof HTMLImageElement))
            return

        const { alt } = event.target
        const color = alt[1] === "l" ? "w" : "b"
        const piece = alt[0].toUpperCase()

        // If clicking on same side piece
        if (alt === selectedSidePiece?.str) {
            setSelectedSidePiece(null)
        } 
        // If clicking on new side piece
        else {
            setSelectedSidePiece({
                type: piece, color: color, str: alt
            })
        }
        
    }

    const switchSides = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const newSide = event.target.value

        if (newSide !== "w" && newSide !== "b")
            return

        changeTurn(newSide)
    }

    const changeFEN = () => {
        const fen = new FenParser(fenInput) 

        if (!fen.isValid) {
            setFenInput('')
            return
        }
        
        setGame(new Chess(fenInput))
        setFenInput('')
    }

    const reset = () => {
        setGame(new Chess())
    }

    const boardStyle = {
        borderRadius: "4px", boxShadow: "0 2px 10px rgba(0, 0, 0, 0.5)"
    }

    return (
        <div className="analysisContainer">
            <div className="board-eval">
                <EvalBar game={game} evaluation={evaluation} />
                <div className="boardContainerAnalysis">
                    
                    <Chessboard id="defaultBoard" position={game.fen()} onPieceDrop={onDrop} 
                        onSquareClick={onSquareClick} customBoardStyle={boardStyle} 
                        customArrows={bestMove ? [[(bestMove.from), (bestMove.to), "rgb(0, 128, 0)"]] : undefined} 
                    />
            </div>
            </div>
            <div className="sideMenuAnalysis">
                <div className="depth-pv">
                    <div>
                        {info ? (evaluation?.type === "mate" ? " " : `Depth=${info.depth}` ): " - "}
                    </div>
                    <div className="eval-pv-container">
                        <div className="eval" style={{ 
                            backgroundColor: evaluation && parseFloat(evaluation?.value) >= 0 ? "white" : "black", 
                            color:  evaluation && parseFloat(evaluation?.value) >= 0 ? "black" : "white" 
                        }}>{ 
                            evaluation ? (
                                evaluation?.type === "mate" ? `M${Math.abs(parseInt(evaluation?.value))}` : evaluation.value
                            ) : "-"
                        }</div>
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
                <button id="reset" onClick={() => { reset() }}>Reset</button>
                <PieceSelect select={selectSidePiece} selectedSidePiece={selectedSidePiece} />
            </div>
        </div>
    )
}