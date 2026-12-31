# HomePro Website

A modern, minimalist website for HomePro - the primary care physician for your home.

## 🏠 About HomePro

HomePro connects homeowners with trusted experts and AI-powered insights to provide proactive, intelligent home care. We help you make smarter decisions about repairs, maintenance, and long-term home care.

## 🌟 Features

- **Expert Guidance**: Connect with trusted home experts who guide you through every situation
- **Contractor Negotiation**: Get help negotiating with contractors for fair deals
- **Critical Information Access**: Instantly find important home details when you need them
- **Organized Home Records**: Keep all your home information in one secure place
- **AI-Powered Insights**: Behind-the-scenes AI analysis for better decision making

## 🛠 Tech Stack

- **Frontend**: React 19 with TypeScript
- **Build Tool**: Vite
- **Routing**: React Router DOM
- **Styling**: CSS with modern design patterns
- **Form Integration**: Tally.so for waitlist management

## 🚀 Getting Started

### Prerequisites

- Node.js 22.12+
- npm

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/tuachotu/homeProWebiste.git
   cd homeProWebiste
   ```

2. Install dependencies:
   ```bash
   npm ci
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Open your browser and navigate to `http://localhost:3000`

## Sign in

Public pages run without Firebase configuration. For the shared login, copy `.env.example` to `.env.local` and fill in the four Firebase Web App values (apiKey, projectId, authDomain and appId). Restart Vite. All VITE_ values are public in the browser bundle. Never supply a service account, private key, bearer token or account password through these variables.

Start the compatible Scala service on http://localhost:2107/ and open http://localhost:3000/. Choose Home Owner (HO) or Admin (AD) above Sign in. Expert is disabled. Use an existing Firebase email/password account with the corresponding active role. Sign out to change roles. Product and Team are linked from the homepage. Join Waitlist opens the existing Tally form.

Home Owner opens My Homes. Admin opens Assigned Homes and can access the homeowner directory. Open a home to reach its red Emergency Items shortcut from any tab.

The backend can create a homeowner on first login, so use a designated test account. The development server requires port 3000 for CORS. Production builds, including local preview of a production build, target https://home-owners.tech. Do not use preview for local API testing.

See [API behavior](SPEC.md) and [browser tests and known limitations](tasks/031-admin.md).

## 📁 Project Structure

```
src/
├── components/          # React components
│   ├── Home.tsx        # Home page with logo and waitlist
│   ├── Product.tsx     # Product features page
│   ├── Team.tsx        # Team information page
│   └── Navigation.tsx  # Navigation component
├── assets/             # Static assets
│   └── homepro-logo.png
├── App.tsx             # Main app component with routing
├── App.css             # Global styles
└── main.tsx            # Application entry point
```

## 🎨 Design System

- **Color Scheme**: Monochrome (Black & White)
- **Typography**: Inter font family
- **Layout**: Responsive design with mobile-first approach
- **Navigation**: Fixed positioning with clean text links

## 📄 Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run preview` - Preview production build

## 🌐 Pages

### Home (`/`)
- HomePro logo and branding
- Waitlist signup integration with Tally.so
- Clean, centered design

### Product (`/product`)
- Expert guidance features
- Critical information access
- Home organization tools
- AI assistance capabilities

### Team (`/team`)
- Founder information
- Company background
- Team member profiles

## 🔧 Configuration

### Environment Setup
This project uses standard Vite configuration with:
- TypeScript support
- React 19 features
- ESLint integration
- Hot module replacement (HMR)

### Deployment

The frontend at [home-pro.tech](https://home-pro.tech/) serves a static Vite build. See the [release and rollback guide](FRONTEND_RELEASE.md) for local validation, read-only previews, approval requirements and recovery. The utility is manual. It does not run on a push or merge.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is proprietary and confidential.

## 👤 Contact

**Vikrant Singh** - CEO (Chief Everything Officer)
- Company: HomePro
- Role: The mastermind behind the tech and the wearer of many hats

---

© 2025 HomePro. All rights reserved.