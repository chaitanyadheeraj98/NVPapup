# 🚀 NVPapup Backend - Authentication System

[![Version](https://img.shields.io/badge/version-NV%200.0.0.1-blue.svg)](https://github.com/chaitanyadheeraj98/NVPapup)
[![Node.js](https://img.shields.io/badge/node.js-v18+-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/typescript-v5.4+-blue.svg)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/mongodb-v8.16+-green.svg)](https://www.mongodb.com/)

A robust, production-ready backend authentication system built with Node.js, Express, TypeScript, and MongoDB.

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

## 🚀 Quick Start

### Prerequisites
- **Node.js** >= 18.0.0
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
```bash
# Create .env file in root directory
cp .env.example .env
```

4. **Configure Environment Variables**
```env
# Database
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/papup-db

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=7d

# Server Configuration
PORT=5001
NODE_ENV=development

# CORS
CORS_ORIGIN=http://localhost:3000
```

5. **Start Development Server**
```bash
npm run dev
```

Server will start on `http://localhost:5001`

## 📡 API Endpoints

### Authentication Routes

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| `POST` | `/api/auth/register` | User registration | ❌ |
| `POST` | `/api/auth/login` | User login | ❌ |
| `GET` | `/api/auth/profile` | Get user profile | ✅ |

### Health Check

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Server health status |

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

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "_id": "...",
      "name": "John Doe",
      "email": "john@example.com",
      "joinDate": "2024-01-01T00:00:00.000Z"
    },
    "token": "jwt-token-here"
  }
}
```

### Login User
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}
```

### Get User Profile (Protected)
```http
GET /api/auth/profile
Authorization: Bearer your-jwt-token
```

## 📁 Project Structure

```
NVPapup/
├── src/
│   ├── config/
│   │   └── database.ts          # MongoDB connection
│   ├── controllers/
│   │   └── authController.ts    # Authentication logic
│   ├── middleware/
│   │   └── auth.ts              # JWT middleware
│   ├── models/
│   │   └── User.ts              # User model/schema
│   ├── routes/
│   │   ├── authRoutes.ts        # Auth routes
│   │   └── index.ts             # Route aggregator
│   ├── utils/
│   │   └── jwt.ts               # JWT utilities
│   └── server.ts                # Main server file
├── .env                         # Environment variables
├── .gitignore                   # Git ignore rules
├── package.json                 # Dependencies
├── tsconfig.json               # TypeScript config
├── .eslintrc.json              # ESLint config
└── README.md                   # This file
```

## 🛠️ Available Scripts

```bash
# Development
npm run dev          # Start with nodemon + ts-node
npm run build        # Compile TypeScript
npm run start        # Start production server

# Utilities
npm run clean        # Clean dist folder
npm run build:watch  # Build in watch mode
```

## 🔒 Security Features

### Password Security
- **bcrypt hashing** with salt rounds (12)
- **Automatic hashing** in User model pre-save hook
- **Password field exclusion** from queries by default

### JWT Token Security
- **7-day expiration** (configurable)
- **Secret key** from environment variables
- **Bearer token** authentication
- **Automatic token verification** middleware

### Input Validation
- **Required field validation**
- **Email format validation**
- **Password length requirements** (minimum 6 characters)
- **Data sanitization** (trim, lowercase email)

## 🗄️ Database Schema

### User Model
```typescript
{
  name: String (required),
  email: String (required, unique, lowercase),
  password: String (required, hashed),
  avatar?: String (optional),
  joinDate: Date (default: now),
  preferences: {
    theme: 'light' | 'dark' | 'auto',
    notifications: Boolean,
    privacy: 'public' | 'private'
  },
  isOnline: Boolean (default: false),
  lastActive: Date,
  journalCount: Number (default: 0)
}
```

## 🚀 Deployment

### Environment Variables for Production
```env
NODE_ENV=production
MONGODB_URI=your-production-mongodb-uri
JWT_SECRET=your-super-secure-jwt-secret
PORT=5001
CORS_ORIGIN=https://your-frontend-domain.com
```

### Build for Production
```bash
npm run build
npm start
```

## 🧪 Testing

### Manual Testing with REST Client
Use the included `test-api.http` file with VS Code REST Client extension.

### Test Endpoints
```bash
# Health check
curl http://localhost:5001/api/health

# Register user
curl -X POST http://localhost:5001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'
```

## 🛡️ Error Handling

The API returns consistent error responses:

```json
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error info (development only)"
}
```

### Common HTTP Status Codes
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation errors)
- `401` - Unauthorized (invalid credentials)
- `409` - Conflict (user already exists)
- `500` - Internal Server Error

## 🔄 Version History

### NV 0.0.0.1 (Current)
- ✅ Initial authentication system
- ✅ User registration and login
- ✅ JWT token implementation
- ✅ MongoDB integration
- ✅ TypeScript configuration
- ✅ Security middleware
- ✅ Input validation
- ✅ Error handling

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👨‍💻 Author

**Chaitanya Dheeraj**
- GitHub: [@chaitanyadheeraj98](https://github.com/chaitanyadheeraj98)
- Repository: [NVPapup](https://github.com/chaitanyadheeraj98/NVPapup)

## 🆘 Support

For support and questions:
1. Check existing [Issues](https://github.com/chaitanyadheeraj98/NVPapup/issues)
2. Create new issue with detailed description
3. Include error logs and environment details

## 🔮 Roadmap

### Upcoming Features (NV 0.0.0.2+)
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

*Built with ❤️ using Node.js, Express, TypeScript, and MongoDB*
