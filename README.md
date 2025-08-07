# 🚀 NVPapup Backend - Semantic Matchmaking & Authentication System

[![Version](https://img.shields.io/badge/version-NV%200.0.0.13-blue.svg)](https://github.com/chaitanyadheeraj98/NVPapup)
[![Node.js](https://img.shields.io/badge/node.js-v20+-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/typescript-v5.4+-blue.svg)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/mongodb-v8.16+-green.svg)](https://www.mongodb.com/)

A robust, production-ready backend system built with Node.js, Express, TypeScript, and MongoDB.  
Now featuring **Papcorns** (AI-powered interests extraction) and **semantic matchmaking** using Gemini embeddings.

---

## ✨ Features

### 🔐 Authentication System
- **User Registration** with validation
- **Secure Login** with JWT tokens
- **Password Hashing** using bcrypt
- **Protected Routes** with middleware
- **User Profile Management**

### 🛡️ Security Features
- **JWT Token Authentication**
- **Password Encryption** (bcrypt with salt rounds)
- **Input Validation** and sanitization
- **CORS Protection**
- **Helmet Security Headers**
- **Environment Variables** for sensitive data

### 🏗️ Technical Architecture
- **MVC Pattern** (Model-View-Controller)
- **TypeScript** with strict mode
- **ESLint** for code quality
- **MongoDB** with Mongoose ODM
- **Express.js** v4.18.2 (stable)
- **Modular Structure** for scalability

### 🌽 Papcorns & Semantic Matchmaking
- **Papcorns**: Combines AI-generated tags (from Gemini) and NLP keywords from journals
- **Automatic Interests Extraction**: Every journal entry updates user interests
- **Semantic User Matching**: Uses Gemini Embedding API and cosine similarity for matchmaking
- **Production-ready**: All AI and embedding calls use secure API keys and cloud endpoints

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** >= 20.0.0
- **npm** >= 9.0.0
- **MongoDB Atlas** account or local MongoDB
- **Git**

### Installation

1. **Clone the repository**
    ```bash
    git clone https://github.com/chaitanyadheeraj98/NVPapup.git
    cd NVPapup
    ```

2. **Install dependencies**
    ```bash
    npm install
    ```

3. **Environment Setup**
    - Create a `.env` file in the root directory (see `.env.example` for required variables).

4. **Start Development Server**
    ```bash
    npm run dev
    ```

    Server will start on `http://localhost:5001`

---

## 📡 API Endpoints

### Authentication Routes

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/auth/register` | User registration | ❌ |
| `POST` | `/api/auth/login` | User login | ❌ |
| `GET` | `/api/auth/profile` | Get user profile | ✅ |

### Papcorns & Journals

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/journals` | Create journal (extracts Papcorns) | ✅ |
| `GET`  | `/api/journals` | Get all journals for user | ✅ |

### Matchmaking

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `GET`  | `/api/matchmaking` | Get user matches by semantic similarity | ✅ |

### Health Check

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Server health status |

---

## 🔧 API Usage Examples

### Register New User
```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com", 
  "password": "password123"
}
```

### Create Journal Entry (Papcorns Extraction)
```http
POST /api/journals
Authorization: Bearer your-jwt-token
Content-Type: application/json

{
  "title": "My Mindful Day",
  "content": "Today I practiced yoga and meditation in the park.",
  "mood": "relaxed"
}
```
- This will automatically extract Papcorns (interests) and update the user profile.

### Get Matches (Semantic Matchmaking)
```http
GET /api/matchmaking
Authorization: Bearer your-jwt-token
```
- Returns a list of users sorted by semantic similarity of Papcorns.

---

## 📁 Project Structure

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
├── .gitignore
├── package.json
├── tsconfig.json
├── .eslintrc.json
└── README.md
```

---

## 🛠️ Available Scripts

```bash
npm run dev          # Start with nodemon + ts-node
npm run build        # Compile TypeScript
npm run start        # Start production server
npm run clean        # Clean dist folder
npm run build:watch  # Build in watch mode
```

---

## 🔒 Security Features

- **bcrypt hashing** with salt rounds (12)
- **JWT authentication** with 7-day expiration
- **Environment variables** for all secrets
- **Input validation** and sanitization
- **CORS and Helmet** for HTTP security

---

## 🗄️ Database Schema (User Model)

```typescript
{
  name: String (required),
  email: String (required, unique, lowercase),
  password: String (required, hashed),
  avatar?: String (optional),
  joinDate: Date (default: now),
  interests: [String], // Papcorns (AI + NLP tags)
  journalCount: Number (default: 0),
  // ...other profile fields
}
```

---

## 🚀 Deployment

1. Set all required environment variables in your production environment.
2. Build the project:
    ```bash
    npm run build
    npm start
    ```
3. Ensure your Gemini API key and MongoDB URI are set securely.

---

## 🧪 Testing

- Use Postman or your frontend to test registration, login, journal creation, and matchmaking.
- Check MongoDB to verify Papcorns are updated on the user profile.
- Use `/api/matchmaking` to verify semantic similarity works.

---

## 🛡️ Error Handling

Consistent error responses:

```json
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error info (development only)"
}
```

---

## 🔄 Version History

### NV 0.0.0.13 (Current)
- ✅ Papcorns (AI+NLP interests) extraction and storage
- ✅ Gemini Embedding API integration for semantic matchmaking
- ✅ Matchmaking endpoint returns users sorted by similarity
- ✅ Security and error handling improvements
- ✅ Node.js 20+ support

---

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 👨‍💻 Author

**Chaitanya Dheeraj**  
- GitHub: [@chaitanyadheeraj98](https://github.com/chaitanyadheeraj98)
- Repository: [NVPapup](https://github.com/chaitanyadheeraj98/NVPapup)

---

## 🆘 Support

For support and questions:
1. Check existing [Issues](https://github.com/chaitanyadheeraj98/NVPapup/issues)
2. Create new issue with detailed description
3. Include error logs and environment details

---

## 🔮 Roadmap

### Upcoming Features (NV 0.0.0.14+)
- [ ] Password reset functionality
- [ ] Email verification
- [ ] User profile updates
- [ ] Journal/Note CRUD operations
- [ ] File upload capabilities
- [ ] Advanced user preferences
- [ ] API rate limiting
- [ ] Automated testing suite

---

**⭐ Star this repository if you find it helpful!**

*Built with ❤️ using Node.js, Express, TypeScript, MongoDB, and Gemini AI*
