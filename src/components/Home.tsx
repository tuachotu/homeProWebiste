import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import homeProLogo from '../assets/homepro-logo.png'
import Navigation from './Navigation'

export default function Home({ children }: { children: ReactNode }) {
  return (
    <div className="landing">
      <Navigation homepage />
      <main className="landing-layout">
        <div className="landing-brand">
          <Link to="/">
            <img src={homeProLogo} alt="HomePro" />
          </Link>
          <p>
            We're building the smarter way to care for your home. Join our
            waitlist and be the first to know when we launch.
          </p>
        </div>
        <div className="login">
          <h1>Sign in</h1>
          {children}
          <a
            href="https://tally.so/r/n9kdjE"
            target="_blank"
            rel="noopener noreferrer"
            className="join-waitlist"
          >
            Join Waitlist
          </a>
        </div>
      </main>
    </div>
  )
}
