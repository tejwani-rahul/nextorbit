# NextOrbit API

Secure Node.js + Express backend that powers authentication for the NextOrbit React client. It provides user registration, login, JWT issuance, and a protected profile endpoint backed by MongoDB.

## Tech Stack

- Node.js + Express
- MongoDB with Mongoose
- JWT auth (7 day tokens)
- bcrypt password hashing
- Helmet, CORS, and rate limiting for baseline security

## Getting Started

1. **Copy environment template**
   ```bash
   cp .env.example .env
   ```
   Fill in `MONGO_URI`, `JWT_SECRET`, and update `FRONTEND_URL` if needed.
2. **Install dependencies**
   ```bash
   npm install
   ```
3. **Run the API**
   ```bash
   npm run dev
   ```
   The server defaults to `http://localhost:5000`.

## Environment Variables

| Key | Description |
| --- | --- |
| `PORT` | API port (defaults to 5000) |
| `MONGO_URI` | Mongo connection string (Atlas or local) |
| `MONGO_DB_NAME` | Database name (`nextorbit` by default) |
| `JWT_SECRET` | Random string for signing JWTs |
| `FRONTEND_URL` | Allowed CORS origin (React app URL) |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key for the frontend |
| `CLERK_SECRET_KEY` | Clerk backend secret used to verify sessions |

### MongoDB Options

- **MongoDB Atlas**: Create a free cluster, whitelist your IP, create a database user, and copy the SRV URI.
- **Local MongoDB**: Install MongoDB Community Server and use `mongodb://127.0.0.1:27017/nextorbit`.

## NPM Scripts

| Script | Purpose |
| --- | --- |
| `npm start` | Run with Node (production) |
| `npm run dev` | Run with Nodemon (auto-reload) |
| `npm run seed` | Insert a demo user defined in `scripts/seedUser.js` |

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create a new account |
| `POST` | `/api/auth/login` | Authenticate and receive JWT |
| `POST` | `/api/auth/clerk-register` | Sync Clerk sign ups and mint JWT |
| `POST` | `/api/auth/clerk-login` | Exchange Clerk sessions for JWT |
| `GET` | `/api/user/me` | Fetch current user (requires `Authorization: Bearer <token>`) |

### Example Requests

**Register**
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ava Orbit","email":"ava@example.com","password":"secret123"}'
```

**Login**
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ava@example.com","password":"secret123"}'
```

**Get Current User**
```bash
curl http://localhost:5000/api/user/me \
  -H "Authorization: Bearer <token-from-login>"
```

### Response Shapes

Successful response:
```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": {
      "id": "66b7...",
      "name": "Ava Orbit",
      "email": "ava@example.com"
    }
  }
}
```

Validation error response:
```json
{
  "success": false,
  "errors": ["Password must be at least 6 characters long."]
}
```

## Seed Script (Optional)

Update the credentials at the top of `scripts/seedUser.js`, then run:
```bash
npm run seed
```
It will connect to MongoDB, upsert the demo account, and exit.

## Testing Tips

- Use tools like Postman, Thunder Client, or curl to hit the endpoints.
- Confirm the `Authorization` header is present for protected routes.
- JWT tokens expire after 7 days—log in again to refresh.

## Additional Notes

- The API applies Helmet, rate limiting, and strict JSON parsing limits.
- CORS allows `FRONTEND_URL` and `http://localhost:3000` by default for the React client.
- Centralized error handling ensures consistent `{ success: false, message }` payloads.
- Clerk sessions are verified on the backend via `/api/auth/clerk-register` and `/api/auth/clerk-login`; be sure to set `CLERK_SECRET_KEY`.

