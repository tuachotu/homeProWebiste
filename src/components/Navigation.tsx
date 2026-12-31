import { Link } from 'react-router-dom'
import logo from '../assets/homepro-logo.png'

export default function Navigation({
  homepage = false,
}: {
  homepage?: boolean
}) {
  return (
    <nav className={homepage ? 'landing-nav' : 'nav'} aria-label="Main">
      {!homepage && (
        <Link to="/" className="brand-return">
          <img src={logo} alt="HomePro" />
        </Link>
      )}
      <Link to="/product" className="nav-button">
        Product
      </Link>
      <Link to="/team" className="nav-button">
        Team
      </Link>
    </nav>
  )
}
