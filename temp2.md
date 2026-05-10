# PAPUP — Features & User Guide

## What is PAPUP?

PAPUP is an AI-powered journaling companion and social matchmaking platform. At its core, PAPUP helps you reflect on your thoughts through guided conversations with an AI named **Ria**, automatically organises your interests (called **Papcorns**), and connects you with like-minded people called **Paps**.

---

## Feature Overview

| Feature | Where to find it |
|---|---|
| AI journaling with Ria | Dashboard |
| Voice journaling | Dashboard → Voice Dock |
| Journal history & management | Your Journals |
| Mood tracking | Dashboard → Papup button |
| Papcorns (interest extraction) | Automatic, visible on Profile |
| Paps (semantic matchmaking) | Paps page |
| Paps List (friends) | Paps List page |
| Real-time chat | Chat page (per Pap) |
| PapWallet & credits | PapWallet page |
| Public Forum | Public Forum page |
| Profile management | Profile page |

---

## 1. Registration & Login

### Sign Up
1. Navigate to `/signup`.
2. Enter your **name**, **email**, **password**, **gender**, and **age**.
3. Age must be within the application's allowed range.
4. On success you are redirected to the login page.

### Log In
1. Navigate to `/login`.
2. Enter your email and password.
3. A **JWT token** is stored in `localStorage` under the key `papup_token` and used for all subsequent authenticated requests.

### Log Out
Click **Logout** in the sidebar. Your token is cleared and you are redirected to the login page.

---

## 2. Dashboard & Ria — AI Journaling

The Dashboard is the heart of PAPUP. It hosts your AI companion **Ria**.

### Starting a Journal Session
- Type your thoughts in the chat input at the bottom of the page and press **Enter** or click the send button.
- Ria responds conversationally, helping you explore your thoughts and feelings.

### Voice Journaling (VoiceDock)
- Click the microphone in the **Voice Dock** above the chat input.
- Speak your thoughts; the transcribed text is sent to Ria automatically.
- Ria's reply is also spoken back to you via text-to-speech.

### Saving a Journal Entry (Papup)
1. After having a conversation with Ria, click the **Papup** button (green/teal).
2. Ria summarises the conversation into a **headline**, **summary**, and **tags**.
3. A **Mood Modal** appears — select the mood that best represents your session.
4. The journal entry is saved. A **Credits Overlay** shows how many PapCredits you earned.

### Quick Suggestions
Three prompt buttons ("How am I feeling today?", "What did I learn?", "My goals for tomorrow") help you get started quickly.

### Stats Panel
The Dashboard displays your live stats:
- **Entries** — total number of journals saved.
- **Days** — current day streak.
- **Mood** — your average mood percentage.

---

## 3. Your Journals

Navigate to **Your Journals** from the sidebar to see all your saved journal entries.

### Journal List
- Displays each entry's headline, summary preview, mood, tags, and date.
- Privacy badge shows whether an entry is private or public.

### Journal Detail
Click any entry to open its **detail view** (`/journal/:id`), which shows the full content, mood, tags, and metadata.

### Editing a Journal
From the detail view, click **Edit** to navigate to `/journal/:id/edit` and update the title, content, mood, or tags.

### Privacy Controls
Each journal can be set to **private** (only you) or **public** (visible in the Public Forum).

---

## 4. Papcorns

**Papcorns** are your automatically extracted interests — the unique fingerprint of your journaling.

### How They Are Generated
Every time you save a journal:
1. Ria's AI tags (from Gemini summarisation) are collected.
2. NLP keyword extraction picks meaningful words (>4 characters) from the content.
3. Tags are lowercased and deduplicated.
4. The combined list is stored as your `interests` (Papcorns) in your profile.

### Why They Matter
Papcorns power the **semantic matchmaking** engine. The richer your journaling, the more accurate your matches.

---

## 5. Paps — Semantic Matchmaking

**Paps** are people you are matched with based on the semantic meaning of your Papcorns.

### How Matching Works
1. Your Papcorns are embedded using Google Gemini's embedding API.
2. Cosine similarity is computed between your embedding and every other user's.
3. The top matches are returned as your **Paps**, with a **match percentage** and list of **mutual interests**.

### Paps Page (`/paps`)
- Shows your top semantic matches.
- Each card displays the other user's name, avatar, bio, match percentage, and shared interests.
- Click **Chat** to open a real-time conversation.

### Paps List (`/paps-list`)
- A friends-list view of all users you have connected with.
- Provides quick access to start or resume a chat.

### Credits Requirement
To unlock matchmaking you need to accumulate enough **journal credits** (tracked via the Match Progress Bar on the Dashboard). Keep journaling to fill the bar!

---

## 6. Real-Time Chat

### Starting a Chat
- From the Paps page or Paps List, click **Chat** next to a matched user.
- You are taken to `/chat/:papId`.

### Chat Features
- Messages are delivered in real time via **Socket.IO**.
- Full chat history is persisted in MongoDB and loaded when you open a conversation.
- Messages are displayed in a familiar chat-bubble layout.

---

## 7. PapWallet

Navigate to **PapWallet** (`/wallet`) to view your credit balance and transaction history.

### Earning Credits
| Action | Credits |
|---|---|
| Saving a journal entry | Variable (based on quality score) |
| Day streak bonus | Bonus credits |
| Referrals | Referral credits |

### Spending Credits
Credits can be spent in the in-app shop (future feature roadmap).

### Transaction History
Each transaction records: type (earn/spend), amount, source, balance after, and date.

---

## 8. Public Forum

Navigate to **Public Forum** (`/public-forum`) to engage with the PAPUP community.

### Forum Features
- View journal entries that users have marked as **public**.
- Community **polls** — vote on poll options and see live results.
- Promotes shared reflection and community building without exposing private content.

---

## 9. Profile

Navigate to **Profile** (`/profile`) to manage your account.

### Editable Fields
- **Avatar** — emoji or uploaded image
- **Bio** — up to 500 characters; can be AI-generated (auto-bio)
- **Location**
- **Preferences** — theme (light / dark / auto), notifications, privacy (private / friends / public)
- **Auto-bio** — toggle for AI-generated bio based on your journal history

### Read-Only Info
- Name, email, join date, journal count, Papcorns list

---

## 10. Security & Privacy

- All passwords are hashed with **bcrypt** (12 rounds). PAPUP never stores plain-text passwords.
- All authenticated routes require a valid **JWT** — tokens expire and must be refreshed via login.
- Journal entries are **private by default**. You explicitly choose to make entries public.
- Rate limiting on login and chat endpoints protects against brute-force attacks.
- HTTPS + Helmet HTTP headers reduce exposure to common web vulnerabilities.

---

## 11. Notifications

The **NotificationBar** component surfaces important alerts (e.g., new matches, credit milestones) at the top of the application.

---

## 12. Application Version

Current version: **NV 0.0.0.13**

### What's New in This Version
- Papcorns (AI + NLP interests) extraction and storage
- Gemini Embedding API for semantic matchmaking
- Matchmaking endpoint returns users sorted by similarity score
- Security and error-handling improvements
- Node.js 20+ support

---

## Frequently Asked Questions

**Q: Do I need to write a lot to get matched?**  
A: The more you journal, the more Papcorns you accumulate, which leads to more accurate matches. Even a few sessions give a solid starting point.

**Q: Can others read my journals?**  
A: No, unless you explicitly set a journal entry to **public**. Private entries (the default) are only visible to you.

**Q: How do I earn credits faster?**  
A: Write longer, more thoughtful journal sessions. The AI quality score rewards depth and reflective content.

**Q: Is my data used to train the AI?**  
A: PAPUP uses Gemini API calls per-request. Consult Google's Gemini data usage policy for specifics on API call data.
