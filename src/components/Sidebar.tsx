import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { logout } from '../utils/frontauth';
import { API_BASE_URL } from '../config';

interface SidebarProps {
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ onLogout }) => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<{ name: string; email: string; avatar?: string }>({
    name: '',
    email: '',
    avatar: '',
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/user/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setProfile({
          name: res.data.data.user.name,
          email: res.data.data.user.email,
          avatar: res.data.data.user.avatar,
        });
      } catch {
        // Optionally handle error
      }
    };
    fetchProfile();
  }, []);

  const handleLogout = () => {
    logout(navigate);
    if (onLogout) onLogout();
  };

  const handleProfileClick = () => navigate('/profile');
  const handleJournalsClick = () => navigate('/journals');
  const handlePapsClick = () => navigate('/paps');
  const handlePapsListClick = () => navigate('/paps-list'); // new handler
  const handleDashboardClick = () => navigate('/dashboard');
  const handleNewEntry = () => navigate('/dashboard');
  const handleWalletClick = () => navigate('/wallet');
  const handlePublicForumClick = () => navigate('/public-forum');

  return (
    <div className="layout">
      {/* Global styles injected here to keep this component self-contained.
          These ensure the sidebar's scrollbar track/thumb are translucent across browsers. */}
      <style>{`
        /* Firefox: thin light translucent thumb on a faint track */
        .sidebar .body {
          scrollbar-width: thin;
          scrollbar-color: rgba(255,255,255,0.10) rgba(255,255,255,0.03);
        }

        /* WebKit (Chrome, Edge, Safari) */
        .sidebar .body::-webkit-scrollbar {
          width: 10px;
          background: transparent;
        }
        .sidebar .body::-webkit-scrollbar-track {
          background: rgba(255,255,255,0.02); /* very faint track */
        }
        .sidebar .body::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.08); /* light translucent thumb */
          border-radius: 999px;
          border: 3px solid transparent; /* preserve hit area */
          background-clip: padding-box;
        }
        .sidebar .body::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.14);
        }
        .sidebar .body::-webkit-scrollbar-thumb:active {
          background: rgba(255,255,255,0.18);
        }
      `}</style>

      <div className="sidebar fixed top-0 left-0 w-64 h-screen bg-gradient-to-b from-slate-900 to-slate-800 text-white flex flex-col shadow-xl z-30">
        {/* Header */}
        <div className="header p-6 border-b border-slate-700/50">
          <div className="flex items-center space-x-3 mb-3">
            <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
              <span className="text-xl font-bold">P</span>
            </div>
            <h1
              onClick={handleDashboardClick}
              className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent cursor-pointer hover:opacity-80 transition-opacity"
            >
              PAPUP
            </h1>
          </div>
          <p className="text-slate-300 text-sm font-medium">Dashboard</p>
        </div>

        {/* Navigation */}
        <div className="body flex-1 p-4 space-y-2 overflow-y-auto">
          <nav className="space-y-1">
            <button
              onClick={handleProfileClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-blue-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <span className="font-medium">Profile</span>
            </button>

            <button
              onClick={handleJournalsClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-emerald-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <span className="font-medium">Your Journals</span>
            </button>

            <button
              onClick={handlePapsClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-purple-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z" clipRule="evenodd" />
                </svg>
              </div>
              <span className="font-medium">Paps</span>
            </button>

            {/* New: Paps List (like a friends list) */}
            <button
              onClick={handlePapsListClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-indigo-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M13 7a3 3 0 11-6 0 3 3 0 016 0zM4 14s1-1 4-1 4 1 4 1v1H4v-1zm8 0v1h4v-1s-1-1-4-1-4 1-4 1v1h4v-1z" />
                </svg>
              </div>
              <span className="font-medium">Paps List</span>
            </button>

            <button
              onClick={handleWalletClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-emerald-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 7a2 2 0 012-2h14a1 1 0 010 2H5v10a2 2 0 01-2-2V7zm18 2H9a2 2 0 00-2 2v4a2 2 0 002 2h12a2 2 0 002-2v-4a2 2 0 00-2-2zm-3 3a1 1 0 000 2h2a1 1 0 000-2h-2z" />
                </svg>
              </div>
              <span className="font-medium">PapWallet</span>
            </button>

            <button
              onClick={handlePublicForumClick}
              className="w-full text-left p-3 rounded-xl text-slate-300 hover:text-white hover:bg-slate-700/50 transition-all duration-200 flex items-center space-x-3 group"
            >
              <div className="w-5 h-5 rounded-lg bg-slate-600 group-hover:bg-yellow-500 transition-colors flex items-center justify-center">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8h2a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2v-8a2 2 0 012-2h2M12 15v-6m0 0l-3 3m3-3l3 3" />
                </svg>
              </div>
              <span className="font-medium">Public Forum</span>
            </button>
          </nav>

          {/* Quick Actions */}
          <div className="mt-8 pt-4 border-t border-slate-700/50">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Quick Actions</p>
            <button
              onClick={handleNewEntry}
              className="w-full p-3 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium shadow-lg transition-all duration-200 transform hover:scale-105"
            >
              <span className="flex items-center justify-center space-x-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                <span>New Entry</span>
              </span>
            </button>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="footer p-4 border-t border-slate-700/50">
          <div className="flex items-center space-x-3 mb-3">
            {profile.avatar ? (
              <img src={profile.avatar} alt={profile.name} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 bg-gradient-to-r from-emerald-400 to-blue-500 rounded-full flex items-center justify-center">
                <span className="text-xs font-bold">{profile.name ? profile.name.charAt(0) : 'U'}</span>
              </div>
            )}
            <div className="flex-1">
              <p className="text-sm font-medium text-white">{profile.name || 'Loading...'}</p>
              <p className="text-xs text-slate-400">{profile.email || ''}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full p-3 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 hover:bg-blue-600/30 hover:text-blue-300 transition-all duration-200 flex items-center justify-center space-x-2 group"
          >
            <svg className="w-4 h-4 group-hover:rotate-12 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013 3v1" />
            </svg>
            <span className="font-medium">Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
