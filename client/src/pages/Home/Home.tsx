import Nav from '../../components/Nav'
import './Home.css'
import Footer from '../../components/Footer'
import axios from 'axios'
import { useAppState } from '../../state/AppState'

export const Home = () => {
    const { ratings } = useAppState()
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
                        <h3>{ratings.bullet ?? "-"}</h3>
                    </div>
                    <div className="verticalLine"></div>
                    <div>
                        <h3>Blitz Rating: </h3>
                        <h3>{ratings.blitz ?? "-"}</h3>
                    </div>
                    <div className="verticalLine"></div>
                    <div>
                        <h3>Rapid Rating: </h3>
                        <h3>{ratings.rapid ?? "-"}</h3>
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