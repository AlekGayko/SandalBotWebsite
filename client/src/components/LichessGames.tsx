import Slider from "@ant-design/react-slick"
import "slick-carousel/slick/slick.css" 
import "slick-carousel/slick/slick-theme.css"
import { useAppState } from "../state/AppState"

export const LichessGames = ({ finished }: { finished: boolean }) => {
    const { gamesUrls } = useAppState()
    const urls = finished ? gamesUrls?.past : gamesUrls?.current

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
        <div className={`games ${finished ? "pastGames" : "currentGames"}`}>
            {
                urls ? (
                    urls.length ? (
                        finished ? (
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
                            <div className="liveGameLinks">
                                {
                                    urls.map((gameUrl, index) => (
                                        <a
                                            className="liveGameLink"
                                            href={gameUrl.replace("/embed", "")}
                                            key={gameUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <span className="liveIndicator" aria-hidden="true"></span>
                                            <span>
                                                <strong>Watch live game{urls.length > 1 ? ` ${index + 1}` : ""}</strong>
                                                <small>Open SandalBot's game on Lichess</small>
                                            </span>
                                            <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                                        </a>
                                    ))
                                }
                            </div>
                        )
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