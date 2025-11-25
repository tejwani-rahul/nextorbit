# NextOrbit Frontend

Modern learning management platform built with React, Vite, and Redux Toolkit.

## 🚀 Tech Stack

- **React 19** - UI library
- **Vite 7** - Build tool and dev server
- **Redux Toolkit** - State management
- **React Router 7** - Client-side routing
- **Clerk** - Authentication (OAuth)
- **Tailwind CSS 4** - Styling
- **Axios** - HTTP client
- **Lucide React** - Icons

## 📁 Project Structure

```
src/
├── api/              # API client configuration
├── assets/           # Static assets
├── auth/             # Authentication components
├── components/       # Reusable components
│   └── dashboard/   # Dashboard-specific components
├── context/          # React Context (legacy)
├── hooks/            # Custom React hooks
├── routes/           # Route components
├── store/            # Redux store and slices
│   └── slices/      # Redux Toolkit slices
└── utils/            # Utility functions
```

## 🔐 State Management

This project uses **Redux Toolkit** for centralized state management:

- **Auth Slice** - JWT tokens, authentication status, Clerk sessions
- **User Slice** - User profile, preferences, settings

For detailed documentation, see:
- [`REDUX_DOCUMENTATION.md`](./REDUX_DOCUMENTATION.md) - Complete implementation guide
- [`REDUX_INTEGRATION_SUMMARY.md`](./REDUX_INTEGRATION_SUMMARY.md) - High-level overview
- [`REDUX_CHECKLIST.md`](./REDUX_CHECKLIST.md) - Integration checklist

## 🔧 Development Setup

### Prerequisites
- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

The dev server runs on `http://localhost:5174`

## 🔑 Environment Variables

Create a `.env` file in the frontend directory:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_key_here
```

## 📚 Key Features

### Authentication
- Email/password login and signup
- Google OAuth via Clerk
- Password reset with email verification
- Session persistence with JWT
- Protected routes

### State Management
- Centralized Redux store
- Automatic localStorage sync
- Redux DevTools support
- Custom `useReduxAuth` hook

### UI/UX
- Responsive design (mobile-first)
- Collapsible sidebar navigation
- Glass morphism effects
- Smooth animations and transitions
- Loading states and error handling

## 🎨 Styling

Uses Tailwind CSS 4 with custom configuration:
- Glass morphism effects with backdrop-blur
- Custom color palette
- Responsive breakpoints
- Utility-first approach

## 🧪 Redux DevTools

Install the Redux DevTools extension to debug state:
- [Chrome Extension](https://chrome.google.com/webstore/detail/redux-devtools)
- [Firefox Extension](https://addons.mozilla.org/en-US/firefox/addon/reduxdevtools/)

## 📖 Usage Examples

### Using Redux in Components

```javascript
import { useReduxAuth } from './hooks/useReduxAuth';

function MyComponent() {
  const { isAuthenticated, user, logout } = useReduxAuth();
  
  return (
    <div>
      {isAuthenticated && <p>Welcome, {user?.name}!</p>}
      <button onClick={logout}>Logout</button>
    </div>
  );
}
```

See [`src/examples/ReduxExamples.jsx`](./src/examples/ReduxExamples.jsx) for more examples.

## 🚀 Build & Deploy

```bash
# Production build
npm run build

# Output directory: dist/
```

Deploy the `dist` folder to your hosting provider (Vercel, Netlify, etc.)

## 📝 Vite Plugins

Currently using official Vite plugins:

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
