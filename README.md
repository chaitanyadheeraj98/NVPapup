# 🚀 PAPUP Backend – AI Journaling, Papcorns, and Semantic Matchmaking

[![Version](https://img.shields.io/badge/version-NV%200.0.0.13-blue.svg)](https://github.com/chaitanyadheeraj98/NVPapup)
[![Node.js](https://img.shields.io/badge/node.js-v20+-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/typescript-v5.4+-blue.svg)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/mongodb-v8.16+-green.svg)](https://www.mongodb.com/)

A production-ready backend for the PAPUP journaling companion, built with Node.js, Express, TypeScript, and MongoDB.  
Features AI-powered journaling, Papcorns (interest extraction), and advanced semantic matchmaking.

---

## 🧠 Overview

PAPUP is an AI-powered journaling and social platform.  
- **Ria**: Your emotionally intelligent AI journaling companion.
- **Papcorns**: Smart, deduped interests extracted from journals (AI tags + NLP keywords).
- **Semantic Matchmaking**: Connects users by meaning, not just keywords, using Gemini embeddings.

---

## ✨ Key Features

### 🔐 User Management & Authentication
- Secure registration, login, and JWT-based authentication.
- Passwords hashed with bcrypt.
- User profile management (bio, avatar, preferences, privacy).
- Rate limiting on auth endpoints.

### 📓 Journaling & Papcorns
- Full CRUD for journals (title, content, mood, tags, privacy).
- AI-assisted journaling: Ria summarizes and tags entries.
- Papcorns: Combines AI tags and NLP keywords for user interests.
- Mood tracking and journal statistics.
- Privacy controls for each journal.

### 🤖 AI Integration
- Gemini API for chat (Ria) and journal summarization/tagging.
- Papcorns extraction: AI tags + keywords >4 chars, deduped and lowercased.
- All AI endpoints are protected and use secure API keys.

### 🌽 Social & Matchmaking
- "Paps": Find and connect with like-minded users.
- Semantic matchmaking: Uses Gemini embeddings + cosine similarity for deep matching.
- Real-time chat with Socket.IO.
- Match suggestions include mutual interests, recent moods, and match percentage.

### 🛡️ Security & Infrastructure
- JWT authentication, bcrypt password hashing, CORS, Helmet, and input validation.
- Rate limiting for sensitive endpoints.
- Modular MVC architecture for maintainability.
- Robust logging with winston and morgan.

---

## 🚀 Quick Start

### Prerequisites
- Node.js >= 20.0.0
- npm >= 9.0.0
- MongoDB Atlas or local MongoDB
- Gemini API key

### Installation

```bash
git clone https://github.com/chaitanyadheeraj98/NVPapup.git
cd NVPapup
npm install
# Set up your .env file (see .env.example)
npm run dev
```

---

## 📡 API Endpoints

### Authentication
| Method | Endpoint              | Description           |
|--------|----------------------|-----------------------|
| POST   | /api/auth/register   | Register user         |
| POST   | /api/auth/login      | Login user            |
| GET    | /api/auth/profile    | Get user profile      |

### Journals & Papcorns
| Method | Endpoint            | Description                        |
|--------|--------------------|------------------------------------|
| POST   | /api/journals      | Create journal (extract Papcorns)  |
| GET    | /api/journals      | Get all journals for user          |

### AI
| Method | Endpoint           | Description                        |
|--------|-------------------|------------------------------------|
| POST   | /api/ai/chat      | Chat with Ria (AI companion)       |
| POST   | /api/ai/summarize | Summarize and tag journal content  |

### Matchmaking & Social
| Method | Endpoint            | Description                        |
|--------|--------------------|------------------------------------|
| GET    | /api/paps          | Get "Paps" (match suggestions)     |
| GET    | /api/matchmaking   | Get matches by semantic similarity |
| GET    | /api/chat/:papId   | Get chat history with a Pap        |
| POST   | /api/chat/:papId   | Send message to a Pap              |

---

## 🏗️ Project Structure

```
NVPapup/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── utils/
│   └── server.ts
├── .env.example
├── package.json
├── tsconfig.json
├── README.md
```

---

## 🗄️ Data Models

### User
```typescript
{
  name: String,
  email: String,
  password: String, // hashed
  avatar?: String,
  bio?: String,
  joinDate: Date,
  preferences: {
    theme: String,
    notifications: Boolean,
    privacy: String
  },
  interests: [String], // Papcorns
  location?: String,
  isOnline: Boolean,
  lastActive: Date,
  journalCount: Number
}
```

### Journal
```typescript
{
  userId: ObjectId,
  title: String,
  content: String,
  mood?: String,
  tags: [String],
  date: Date,
  isPrivate: Boolean
}
```

---

## 🧩 Papcorns Extraction

- **AI tags**: Extracted from Gemini summarization.
- **NLP keywords**: Words >4 chars, lowercased, deduped.
- **Combined**: Stored in `user.interests` for matchmaking and social features.

---

## 🤝 Matchmaking Logic

- Each user's Papcorns are embedded using Gemini's embedding API.
- Cosine similarity is computed between users for deep, semantic matching.
- Top matches are returned, including match percentage and mutual interests.

---

## ⚙️ Matchmaking Configuration

Match scoring uses configurable weights and limits. Override the following environment variables to tune behaviour:

| Variable | Default | Range | Description |
|----------|---------|-------|-------------|
| `W_SIM_E` | `0.45` | `0-1` | Embedding similarity weight |
| `W_SIM_BIG5` | `0.30` | `0-1` | Big Five similarity weight |
| `W_COMP_BIG5` | `0.10` | `0-1` | Big Five complementarity weight |
| `W_ATTACH` | `0.07` | `0-1` | Attachment adjustment weight |
| `W_FRESH` | `0.05` | `0-1` | Recency/freshness weight |
| `W_QUALITY` | `0.03` | `0-1` | Quality score weight |
| `W_DIVERSITY` | `0.10` | `0-1` | Diversity penalty weight |
| `MATCH_ACTIVE_DAYS` | `60` | `>=1` days | Users active within this many days are considered |
| `MATCH_PAGE_LIMIT` | `50` | `1-200` | Default results per page |
| `MATCH_PAGE_LIMIT_MAX` | `200` | `1-200` | Maximum results per page |
| `MATCH_EMBED_DEGRADE` | `1` | `0 or 1` | Allow scoring without embeddings (`0` disables) |

Defaults are chosen for balanced suggestions; adjust cautiously to experiment.

---

## 💬 Real-Time Chat

- Socket.IO for instant messaging between matched users ("Paps").
- Chat messages are persisted in MongoDB.
- REST endpoints for chat history and sending messages.

---

## 🛡️ Security Highlights

- JWT authentication for all protected routes.
- Passwords hashed with bcrypt.
- Input validation and sanitization.
- CORS and Helmet for HTTP security.
- Rate limiting on auth and chat endpoints.
- Logging with winston and morgan.

---

## 🧪 Testing

- Use Postman or frontend to test registration, login, journaling, and matchmaking.
- Check MongoDB for updated Papcorns and chat history.
- Use `/api/matchmaking` to verify semantic similarity.

---

## 🚦 Version History

### NV 0.0.0.13 (Current)
- Papcorns (AI+NLP interests) extraction and storage
- Gemini Embedding API for semantic matchmaking
- Matchmaking endpoint returns users sorted by similarity
- Security and error handling improvements
- Node.js 20+ support

---

## 👨‍💻 Author

**Chaitanya Dheeraj**  
- GitHub: [@chaitanyadheeraj98](https://github.com/chaitanyadheeraj98)
- Repository: [NVPapup](https://github.com/chaitanyadheeraj98/NVPapup)

---

## 🆘 Support

- Check [Issues](https://github.com/chaitanyadheeraj98/NVPapup/issues)
- Open a new issue with details and logs

---

## 🔮 Roadmap

- [ ] Password reset & email verification
- [ ] Advanced user preferences
- [ ] Journal/Note CRUD improvements
- [ ] File upload support
- [ ] API rate limiting
- [ ] Automated testing suite

---

**⭐ Star this repository if you find it helpful!**

*Built with ❤️ using Node.js, Express, TypeScript, MongoDB, and Gemini AI*
