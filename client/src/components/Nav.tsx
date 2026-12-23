import { Link } from "react-router-dom"

const Nav = () => {
    return (
        <nav id="navbar">
            <Link to="/">
                <img src="pawn.ico" alt="" />
                <span>SandalBot Chess</span>
            </Link>
            <Link to="/play">Play</Link>
            <Link to="/analysis">Analysis</Link>
            <Link to="/watch">Watch</Link>
            <Link to="/about">About</Link>
        </nav>
    )
}

export default Nav