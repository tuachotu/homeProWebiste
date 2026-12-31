import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom'
import './App.css'
import Navigation from './components/Navigation'
import Product from './components/Product'
import Team from './components/Team'
import PitchDeck from './components/PitchDeck'

const Portal = lazy(() => import('./admin/Admin'))

export default function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <Routes>
          <Route
            element={
              <>
                <Navigation />
                <Outlet />
              </>
            }
          >
            <Route path="/product" element={<Product />} />
            <Route path="/team" element={<Team />} />
            <Route path="/pitch/first" element={<PitchDeck />} />
          </Route>
          <Route
            path="*"
            element={
              <Suspense fallback={<p>Loading…</p>}>
                <Portal />
              </Suspense>
            }
          />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
