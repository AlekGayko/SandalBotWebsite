import Nav from '../../components/Nav'
import Footer from '../../components/Footer'
import { AnalysisBoard } from '../../components/AnalysisBoard'
import "./Analysis.css"

export const Analysis = () => {
    return (
        <div className="pageWrapper">
            <Nav />
            <main id="analysis">
                <AnalysisBoard />
            </main>
            <Footer />
        </div>
    )
}

export default Analysis