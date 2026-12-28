import Nav from '../../components/Nav'
import './Home.css'
import Footer from '../../components/Footer'
import axios from 'axios'
import { useAppState } from '../../state/AppState'

export const Home = () => {
    const { ratings } = useAppState()
    const downloadBinary = (filename: string) => {
        axios.get<Blob>(`/${filename}`, {
            responseType: 'blob'
        })
        .then((response) => {
            const binary = new File([response.data], filename, {
                type: 'application/x-executable'
            })
            const url = URL.createObjectURL(binary)
            const link = document.createElement('a')
            link.href = url
            link.download = filename
            document.body.appendChild(link)
            link.click()
            link.remove()
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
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
                        <details className="downloadDropdown">
                            <summary>Download</summary>
                            <div className="downloadOptions">
                                <button onClick={(event) => {
                                    downloadBinary('SandalBotV2-windows-x86-64.exe')
                                    event.currentTarget.closest('details')?.removeAttribute('open')
                                }}>
                                    SandalBotV2-windows-x86-64.exe
                                </button>
                                <button onClick={(event) => {
                                    downloadBinary('SandalBotV2-linux-x86-64')
                                    event.currentTarget.closest('details')?.removeAttribute('open')
                                }}>
                                    SandalBotV2-linux-x86-64
                                </button>
                            </div>
                        </details>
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