# Ramoli Finance — Personal Loan Customer Application Portal

Customer-facing Personal Loan application portal for **Ramoli Finance**, structured into dedicated **`frontend/`** and **`backend/`** codebases with a single root `.env`.

## Architecture

- **`frontend/`** — Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Firebase Auth & Analytics
- **`backend/`** — Node.js, Express 5, TypeScript, Mongoose (MongoDB Atlas), Cloudinary private document storage, Zod validation, HttpOnly signed session cookies, rate limiting & CSRF origin protection

## Setup

### 1. Environment Configuration

Copy `.env.example` to `.env` in the repository root and fill in your credentials:

```bash
cp .env.example .env
```

Never commit `.env` to version control (it is gitignored).

### 2. Install & Run Backend (Port 4001)

```bash
cd backend
npm install
npm test
npm run dev
```

### 3. Install & Run Frontend (Port 3001)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3001`. All `/api/v1/*` requests proxy to `http://localhost:4001` via Next.js rewrites.
