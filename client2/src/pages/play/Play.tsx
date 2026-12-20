import { useState } from 'react'
import Nav from '../../components/Nav'
import Footer from '../../components/Footer'
import "./Play.css"
import { TimeControls } from '../../components/TimeControls'
import { PlayBoard } from '../../components/PlayBoard'

export const Play = ({}) => {
    const [settingsConfirmed, setSettingsConfirmed] = useState<boolean>(false)
    const [firstMove, setFirstMove] = useState<"w" | "b">("w")
    const [time, setTime] = useState<number | null>(null)
    const [increment, setIncrement] = useState<number | null>(null)

    const submit = (side: "w" | "b" | "w-b", time: number, increment: number) => {
        if (side === "w-b") {
            setFirstMove(Math.random() < 0.5 ? "w" : "b")
        } else {
            setFirstMove(side)
        }

        setSettingsConfirmed(true)
        setTime(time)
        setIncrement(increment)
    }

    const back = () => {
        setSettingsConfirmed(true)
    }

    return (
        <div className="pageWrapper">
            <Nav />
            <main id="play">
                <h1>Play SandalBot</h1>
                <div className="horizontalLine"></div>
                {
                    settingsConfirmed ? (
                        <PlayBoard firstMove={firstMove} back={back} time={time} increment={increment} />
                    ) : (
                        <TimeControls submit={submit} />
                    )
                }
                
            </main>
            <Footer />
        </div>
    )
}

export default Play