import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import './App.css'
import Navigation from './components/Navigation'
import Home from './components/Home'
import Product from './components/Product'
import Team from './components/Team'
import PitchDeck from './components/PitchDeck'

import { lazy, Suspense } from 'react'

const Admin = lazy(() => import('./admin/Admin'))

function App() {
  return (
    <Router>
      <div className="app">
        <Routes>
          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<p>Loading…</p>}>
                <Admin />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              <>
                <Navigation />
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/product" element={<Product />} />
                  <Route path="/team" element={<Team />} />
                  <Route path="/pitch/first" element={<PitchDeck />} />
                </Routes>
              </>
            }
          />
        </Routes>
      </div>
    </Router>
  )
}

export default App
