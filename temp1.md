# PAPUP — Architecture

## Overview

PAPUP is a full-stack, AI-powered journaling and social platform. It follows a decoupled architecture with a React single-page application (SPA) on the frontend and a Node.js/Express REST + WebSocket API on the backend, both written in TypeScript.

---

## High-Level Architecture

```
┌──────────────────────────────────────────┐
│              Client (Browser)            │
│  React 19 + Vite + TailwindCSS + TS     │
│  Routes · Pages · Components · Hooks    │
└───────────────────┬──────────────────────┘
                    │  HTTPS (REST / Socket.IO)
┌───────────────────▼──────────────────────┐
│        Backend (Node.js / Express)       │
│  TypeScript · MVC · JWT Auth · Logging  │
│  REST API  │  Socket.IO WebSocket Server │
└──────┬─────────────────────┬─────────────┘
       │ Mongoose ODM         │ Gemini API
┌──────▼──────┐      ┌───────▼──────────────┐
│  MongoDB    │      │  Google Gemini AI     │
│  Atlas / OS │      │  (chat, summarize,    │
│             │      │   embeddings)         │
└─────────────┘      └──────────────────────┘
```

---

## Frontend Architecture

| Layer | Technology |
|---|---|
| Framework | React 19 |
| Language | TypeScript 5.8 |
| Build Tool | Vite 7 |
| Styling | Tailwind CSS 3 + PostCSS |
| Routing | React Router DOM 7 |
| HTTP Client | Axios |
| Real-time | Socket.IO Client 4 |
| Form Validation | Yup |
| Markdown Render | react-markdown + remark-gfm |
| Icons | Lucide React |

### Frontend Folder Structure

```
src/
├── assets/          # Static assets (images, SVGs)
├── components/      # Shared UI components
│   ├── CreditsOverlay.tsx
│   ├── DashboardLayout.tsx
│   ├── MatchProgressBar.tsx
│   ├── MoodModal.tsx
│   ├── NotificationBar.tsx
│   ├── ProtectedRoute.tsx
│   ├── Sidebar.tsx
│   ├── VoiceDock.tsx
│   └── WalletBadge.tsx
├── hooks/           # Custom React hooks
├── pages/           # Route-level page components
│   ├── LoginPage.tsx
│   ├── SignupPage.tsx
│   ├── DashboardPage.tsx
│   ├── JournalPage.tsx
│   ├── JournalDetailPage.tsx
│   ├── EditJournalPage.tsx
│   ├── PapsPage.tsx
│   ├── PapsListPage.tsx
│   ├── ChatPage.tsx
│   ├── ProfilePage.tsx
│   ├── WalletPage.tsx
│   └── PublicForumPage.tsx
├── types/           # Shared TypeScript type definitions
├── utils/           # Utility helpers (auth, etc.)
├── config.ts        # API base URL configuration
├── App.tsx          # Root router / route declarations
└── main.tsx         # Application entry point
```

---

## Backend Architecture

The backend follows the **MVC (Model-View-Controller)** pattern with an additional **Services** layer for business logic.

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 20 |
| Language | TypeScript 5.8 |
| Framework | Express 4 |
| Database ORM | Mongoose 8 (MongoDB) |
| Authentication | JWT (jsonwebtoken) + bcrypt |
| Real-time | Socket.IO 4 |
| AI Integration | Google Gemini API (`@google/genai`) |
| Logging | Winston + Morgan |
| Security | Helmet, CORS, express-rate-limit |

### Backend Folder Structure

```
backend/
├── src/
│   ├── config/          # DB connection, environment config
│   ├── constants/       # Age limits, magic numbers
│   ├── controllers/     # Route handler logic
│   │   ├── aiController.ts
│   │   ├── authController.ts
│   │   ├── chatController.ts
│   │   ├── journalController.ts
│   │   ├── matchmakingController.ts
│   │   ├── papsController.ts
│   │   ├── pollController.ts
│   │   ├── scoreCardController.ts
│   │   ├── userController.ts
│   │   └── walletController.ts
│   ├── middleware/       # Auth guard, rate limiter
│   │   ├── auth.ts
│   │   └── rateLimit.ts
│   ├── models/           # Mongoose schemas / data models
│   │   ├── ChatMessage.ts
│   │   ├── Journal.ts
│   │   ├── PapsList.ts
│   │   ├── Poll.ts
│   │   ├── PollVote.ts
│   │   ├── User.ts
│   │   └── UserScorecard.ts
│   ├── routes/           # Express routers
│   │   ├── aiRoutes.ts
│   │   ├── authRoutes.ts
│   │   ├── chatRoutes.ts
│   │   ├── journalRoutes.ts
│   │   ├── matchmakingRoutes.ts
│   │   ├── papsRoutes.ts
│   │   ├── papslistRoutes.ts
│   │   ├── pollRoutes.ts
│   │   ├── userRoutes.ts
│   │   ├── walletRoutes.ts
│   │   ├── internalRoutes.ts
│   │   └── index.ts
│   ├── services/         # Business logic / score engine
│   │   └── scoreEngine.ts
│   ├── tests/            # API / integration tests
│   ├── types/            # Shared TypeScript types
│   ├── utils/            # Helpers (Papcorn extractor, etc.)
│   └── server.ts         # Express + Socket.IO entry point
├── package.json
└── tsconfig.json
```

---

## Data Models

### User
Stores authentication credentials, profile info, interests (Papcorns), wallet, personality traits, and AI embeddings.

Key fields: `name`, `email`, `password` (hashed), `avatar`, `bio`, `gender`, `age`, `interests[]`, `papcorns[]`, `credits`, `walletTransactions[]`, `traits` (OCEAN personality), `attachment`, `embedding[]`, `qualityScore`, `topics[]`

### Journal
Stores individual journal entries linked to a user.

Key fields: `userId`, `title`, `content`, `mood`, `tags[]`, `date`, `isPrivate`

### ChatMessage
Stores messages exchanged between two users (Paps).

Key fields: `from`, `to`, `message`, `createdAt`

### PapsList
Tracks matched/friended user pairs.

### Poll / PollVote
Supports the Public Forum's community poll feature.

### UserScorecard
Tracks gamification metrics such as streaks, credits earned, and quality scores.

---

## Authentication Flow

```
Client                     Server
  │── POST /api/auth/register ──▶ Hash password (bcrypt) → Save User → Return JWT
  │── POST /api/auth/login ────▶ Verify password → Return JWT
  │── (all protected routes) ──▶ auth middleware validates JWT → attach user to req
```

---

## AI Pipeline

```
User message
    │
    ▼
POST /api/ai/chat
    │── Gemini API (generative text) ──▶ Ria response
    │
POST /api/ai/summarize
    │── Gemini API (summarization) ──▶ headline + summary + tags
    │
Journal saved → extractPapcorns() ──▶ AI tags + NLP keywords → stored in user.interests
    │
Matchmaking: user.interests ──▶ Gemini embeddings ──▶ cosine similarity ──▶ ranked matches
```

---

## Real-Time Communication

Socket.IO is integrated directly into the Express HTTP server. It handles:
- User online/offline status
- Instant message delivery between matched Paps
- Messages are also persisted to MongoDB for history retrieval via REST

---

## Security Architecture

| Concern | Mechanism |
|---|---|
| Authentication | JWT (Bearer token, short-lived) |
| Password storage | bcrypt (12 salt rounds) |
| HTTP security headers | Helmet |
| Cross-origin requests | CORS (configured origins) |
| Abuse prevention | express-rate-limit on auth & chat |
| Input validation | Custom validators + Mongoose schema constraints |
| Logging & monitoring | Winston (structured logs) + Morgan (HTTP access logs) |
