import axios from "axios"
import Slider from "@ant-design/react-slick"
import "slick-carousel/slick/slick.css" 
import "slick-carousel/slick/slick-theme.css"
import { useEffect, useState } from "react"

export const LichessGames = ({ maxGames, finished }: { maxGames: number, finished: boolean }) => {
    const [pgns, setPgns] = useState<string[]>([])
    const [urls, setUrls] = useState<string[] | null>(null)

    useEffect(() => {
        getGames()
    }, [])

    useEffect(() => {

    }, [pgns])

    const parsePGNs = (pgns: string): string[] => {
        console.log(pgns)
        const urls: string[] = []

        const data = pgns
        const lines = data.trim().split("\n")

        for (let line of lines) {
            if (line.length === 0)
                continue

            const info = line.split(" ")

            if (info[0] === "[Site") {
                const siteUrl = info[1].slice(1, -2)
                const urlObj = new URL(siteUrl)
                const embedUrl = urlObj.origin + "/embed" + urlObj.pathname
                urls.push(embedUrl)
            }
        }

        return urls
    }

    const getGames = () => {
        axios.get(`https://lichess.org/api/games/user/SandalBot`, {
            headers: {
                Accept: 'application/x-chess-pgn'
            },
            params: {
                max: maxGames,
                finished: finished,
                moves: false
            }
        })
        .then(response => {
            const apiUrls = parsePGNs(response.data)
            console.log(apiUrls)
            setUrls(apiUrls)
        })
        .catch(error => {
            console.error(error)
        })
    }

    const settings = {
        dots: true,
        infinite: false,
        speed: 300,
        slidesToShow: 1,
        slidesToScroll: 1,
        responsive: [
            {
                breakpoint: 1400,
                settings: {
                slidesToShow: 1,
                slidesToScroll: 1,
                infinite: false
                }
            },
            {
                breakpoint: 1000,
                settings: {
                className: "center",
                slidesToShow: 1,
                slidesToScroll: 1,
                initialSlide: 2,
                dots: false
                }
            }
            ]
        }
        
    return (
        <div className="games">
            {
                urls ? (
                    urls.length ? (
                        <Slider {...settings}>
                            {
                                urls.map((gameUrl, key) => 
                                    <iframe 
                                        className="game"
                                        src={gameUrl + "?them=autho"} 
                                        key={key} 
                                        title="Lichess Game"
                                    />
                                )
                            }
                        </Slider>
                    ) : (
                        <p>No Games Found</p>
                    )
                ) : (
                    <div className="loader"></div>
                )
            }
        </div>
    )
}

export default LichessGames