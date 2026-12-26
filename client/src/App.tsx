import { Route, Routes, Navigate } from 'react-router-dom'
import './App.css'
import './SandalBot.css'
import Home from './pages/Home/Home'
import Play from './pages/play/Play'
import Watch from './pages/watch/Watch'
import Analysis from './pages/Analysis/Analysis'
import About from './pages/About/About'


function App() {
  return (
	<Routes>
	  <Route index element={<Home />} />
	  <Route path="/play" element={<Play />} />
	  <Route path="/analysis" element={<Analysis />} />
	  <Route path="/watch" element={<Watch />} />
	  <Route path="/about" element={<About />} />
	  <Route path="*" element={<Navigate to="/" replace />} />
	</Routes>
  )
}

export default App
