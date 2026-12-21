import { useState } from "react"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChessKing } from '@fortawesome/free-solid-svg-icons'

type Side = "w" | "b" | "w-b"
type Time = number

const KingIcon = ({ side }: { side: Side }) => {
    const name = side === "w" ? "whiteKing" : "blackKing"
    return (
        <i className={`fa-solid fa-chess-king ${name}`} />
    )
}

export const TimeControls = ({ submit }: { submit: (side: Side, time: Time, increment: Time) => void }) => {
    const times: Time[] = Array.from({length : 10}, (v, i) => i + 1)
    const increments: Time[] = [0].concat(Array.from({length : 10}, (v, i) => i + 1))
    
    const [timeIdx, setTimeIdx] = useState<Time>(4)
    const [incIdx, setIncIdx] = useState<Time>(3)
    const [side, setSide] = useState<Side>("w")

    const submitVals = (event: React.SubmitEvent<HTMLFormElement>) => {
        event.preventDefault()
        const time = times[timeIdx]
        const increment = increments[incIdx]

        submit(side, time, increment)
    }

    return (
        <form onSubmit={submitVals}>
            <div>
                <label htmlFor="time">Minutes per side: {times[timeIdx]}</label>
                <input type="range" name="time" value={timeIdx} min={0} max={times.length - 1} 
                    onChange={(event) => setTimeIdx(Number(event?.target.value))} />
            </div>
            <div>
                <label htmlFor="increment">Increment in seconds: {increments[incIdx]}</label>
                <input type="range" name="increment" value={incIdx} min={0} 
                    max={increments.length - 1} onChange={(event) => setIncIdx(Number(event.target.value))} />
            </div>
            <div className="sideSelect">
                <button type="submit" onClick={() => setSide("b")}>
                    <KingIcon side={"b"} />
                </button>
                <button type="submit" onClick={() => setSide("w-b")}>
                    <KingIcon side={"b"} />
                    /
                    <KingIcon side={"w"} />
                </button>
                <button type="submit" onClick={() => setSide("w")}>
                    <KingIcon side={"w"} />
                </button>
            </div>
        </form>
    )
}