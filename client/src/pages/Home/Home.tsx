import { useEffect, useState } from 'react'
import Nav from '../../components/Nav'
import './Home.css'
import Footer from '../../components/Footer'
import axios from 'axios'

type Ratings = {
    bullet: number | null,
    blitz: number | null,
    rapid: number | null
}

export const Home = () => {
    const [ratings, setRatings] = useState<Ratings>({
        bullet: null, blitz: null, rapid: null
    })
    
    useEffect(() => {
        type APIRatings = {
            perfs: {
                bullet: { rating: number },
                blitz: { rating: number },
                rapid: { rating: number },
            }
        }
        axios.get<APIRatings>("https://lichess.org/api/user/SandalBot")
        .then((response) => {
            setRatings({
                bullet: response.data.perfs.bullet.rating,
                blitz: response.data.perfs.blitz.rating,
                rapid: response.data.perfs.rapid.rating 
            })
        })
        .catch((error) => {
            console.error(error)
        })
    }, [])

    const downloadBinary = () => {
        axios.get<Blob>('/download-engine', {
            responseType: 'blob'
        })
        .then((response) => {
            // Create a URL for the file blob
            const url = URL.createObjectURL(new Blob([response.data]))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', 'SandalBotV2.exe')
            document.body.appendChild(link)
            link.click()
            link.remove()
        })
        .catch((error) => {
            console.error(error)
        })
    }

    return (
        <div className="pageWrapper">
            <Nav />
            <main id="home">
                <section id="elo">
                    <div>
                        <h3>Bullet Rating: </h3>
                        {
                            ratings.bullet ? (
                                <h3>{ratings.bullet}</h3>
                            ) : (
                                <div className="loader" style={{height: "1.5rem", width: "1.5rem"}}></div>
                            )
                        }
                    </div>
                    <div className="verticalLine"></div>
                    <div>
                        <h3>Blitz Rating: </h3>
                        {
                            ratings.blitz ? (
                                <h3>{ratings.blitz}</h3>
                            ) : (
                                <div className="loader" style={{height: "1.5rem", width: "1.5rem"}}></div>
                            )
                        }
                    </div>
                    <div className="verticalLine"></div>
                    <div>
                        <h3>Rapid Rating: </h3>
                        {
                            ratings.rapid ? (
                                <h3>{ratings.rapid}</h3>
                            ) : (
                                <div className="loader" style={{height: "1.5rem", width: "1.5rem"}}></div>
                            )
                        }
                    </div>
                </section>
                <section className="titleScreen">
                    <div className='title'>
                        <h1>SandalBot</h1>
                        <h1>Open-source chess engine</h1>
                        <h2>
                            An alpha-beta search engine written in C++ by Aleksander Gayko.
                        </h2>
                    </div>
                    <img src="pawn.ico" height="200px" alt="Pawn Logo"></img>
                </section>
                <div className="horizontalLine"></div>
                <section className="homeDetails">
                    Download, documentation, and more.
                    <div>
                        <button onClick={downloadBinary}>Download</button>
                        <a href="https://github.com/DirtySandals/SandalBotV2"><button>View on GitHub</button></a>
                        <a href="https://lichess.org/@/SandalBot"><button>View on Lichess</button></a>
                    </div>
                </section>
            </main>
            <Footer /> 
        </div>
    )
}

export default Home