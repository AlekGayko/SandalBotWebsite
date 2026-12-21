const GameOverDialogue = ({ result }:
    { result: { type: string, winningSide: string, losingSide: string, botWon: boolean } | null }
) => {    
    if (!result) {
        return null
    }

    const { type, winningSide, losingSide, botWon } = result
    const style = { color: botWon ? "red" : "green"}

    switch (type) {
        case "Checkmate":
            return <div className="endDialogue" style={style}>Checkmate &bull; {winningSide} is victorious</div>
        case "TimeOut":
            return <div className="endDialogue" style={style}>{losingSide} time out &bull; {winningSide} is victorious</div>
        case "Resignation":
            return <div className="endDialogue" style={style}>{losingSide} resigned &bull; {winningSide} is victorious</div>
        case "Threefold":
            return <div className="endDialogue" style={style}>Stalemate</div>
        case "Stalemate":
            return <div className="endDialogue" style={style}>{losingSide} time out &bull; {winningSide} is victorious</div>
        case "InsufficientMaterial":
            return <div className="endDialogue" style={style}>Insufficient Material &bull; Draw</div>
        case "FiftyMoveRule":
            return <div className="endDialogue" style={style}>Fifty moves without progress &bull; Draw</div>
        default:
            return null
    }
}

export default GameOverDialogue