import { BrowserRouter as Router, Route, Routes } from 'react-router-dom'
import './App.css'
import './SandalBot.css'
import Home from './pages/Home/Home'
import Play from './pages/play/Play'
import Watch from './pages/watch/Watch'
import Analysis from './pages/Analysis/Analysis'
import About from './pages/About/About'


function App() {
  return (
    <Router>
      <Routes>
        <Route path = "/" Component={Home} />
        <Route path="/play" Component={Play} />
        <Route path="/analysis" Component={Analysis} />
        <Route path="/watch" Component={Watch} />
        <Route path="/about" Component={About} />
      </Routes>
    </Router>
  )
}

export default App
