import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import JournalPage from './pages/JournalPage';
import PapsPage from './pages/PapsPage';
import JournalDetailPage from './pages/JournalDetailPage';
import EditJournalPage from './pages/EditJournalPage';
import ProtectedRoute from './components/ProtectedRoute';
import './App.css';
import ChatPage from './pages/ChatPage';
import WalletPage from './pages/WalletPage';
import PublicForum from './pages/PublicForumPage';
import PapsListPage from './pages/PapsListPage'; // ✅ added import

function App() {
  return (
    <div className="px-4 md:px-8">
      <Router>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/journals"
            element={
              <ProtectedRoute>
                <JournalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/journal/:id"
            element={
              <ProtectedRoute>
                <JournalDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/journal/:id/edit"
            element={
              <ProtectedRoute>
                <EditJournalPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/paps"
            element={
              <ProtectedRoute>
                <PapsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/paps-list" // ✅ added route
            element={
              <ProtectedRoute>
                <PapsListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chat/:papId"
            element={
              <ProtectedRoute>
                <ChatPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/wallet"
            element={
              <ProtectedRoute>
                <WalletPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/public-forum"
            element={
              <ProtectedRoute>
                <PublicForum />
              </ProtectedRoute>
            }
          />
        </Routes>
      </Router>
    </div>
  );
}

export default App;
