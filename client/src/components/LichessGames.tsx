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