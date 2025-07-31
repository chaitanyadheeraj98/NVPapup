import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import type { JournalEntry } from '../types.ts'; // Adjust path/type as needed

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [profileData, setProfileData] = useState({
    name: '',
    email: '',
    bio: '',
    avatar: '',
    joinDate: '',
    preferences: {
      theme: 'light',
      notifications: true,
      privacy: 'private'
    }
  });
  const [journalStats, setJournalStats] = useState({
    totalEntries: 0,
    dayStreak: 0,
    avgMood: 0,
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get('http://localhost:5001/api/user/profile', {
          headers: { Authorization: `Bearer ${token}` }
        });
        // Adjust this line based on your actual API response:
        const user = res.data.data?.user || res.data.user || res.data;
        setProfileData({
          ...user,
          preferences: user.preferences || {
            theme: 'light',
            notifications: true,
            privacy: 'private'
          }
        });
      } catch (error) {
        console.error('Failed to fetch profile:', error);
      }
    };
    fetchProfile();
  }, []);

  useEffect(() => {
    // Fetch journal stats
    const fetchJournalStats = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get('http://localhost:5001/api/journal', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const entries: JournalEntry[] = res.data.data.journals || [];

        // Total Entries
        const totalEntries = entries.length;

        // Day Streak calculation
        const dates = entries
          .map(entry => new Date(entry.date).setHours(0, 0, 0, 0))
          .sort((a, b) => b - a);
        let streak = 0;
        const current = new Date();
        current.setHours(0, 0, 0, 0);
        for (let i = 0; i < dates.length; i++) {
          if (dates[i] === current.getTime()) {
            streak++;
            current.setDate(current.getDate() - 1);
          } else if (dates[i] === current.getTime() - 86400000) {
            streak++;
            current.setDate(current.getDate() - 1);
          } else {
            break;
          }
        }

        // Avg Mood calculation (assuming mood is a number 1-5 or similar)
        let avgMood = 0;
        if (entries.length > 0) {
          const moodSum = entries.reduce((acc, entry) => acc + (typeof entry.mood === 'number' ? entry.mood : 0), 0);
          avgMood = Math.round((moodSum / entries.length) * 20); // e.g. 1-5 scale to percent
        }

        setJournalStats({
          totalEntries,
          dayStreak: streak,
          avgMood,
        });
      } catch (error) {
        console.error('Failed to fetch journal stats:', error);
      }
    };

    fetchJournalStats();
  }, []);

  const handleLogout = () => navigate('/login');

  const handleSave = () => {
    setIsEditing(false);
    // Save to backend here
    console.log('Profile updated:', profileData);
  };

  const handleInputChange = (field: string, value: string | boolean) => {
    if (field.includes('.')) {
      const [, child] = field.split('.');
      setProfileData(prev => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          [child]: value
        }
      }));
    } else {
      setProfileData(prev => ({
        ...prev,
        [field]: value
      }));
    }
  };

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col p-8 space-y-8 overflow-y-auto">
          {/* Profile Header */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Profile Settings
              </h1>
              <button
                onClick={() => setIsEditing(!isEditing)}
                className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
              >
                {isEditing ? 'Cancel' : 'Edit Profile'}
              </button>
            </div>

            {/* Avatar Section */}
            <div className="flex items-center space-x-6 mb-8">
              <div className="relative">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center shadow-xl border-4 border-white/30">
                  <span className="text-4xl">{profileData.avatar}</span>
                </div>
                {isEditing && (
                  <button className="absolute -bottom-2 -right-2 w-8 h-8 bg-white rounded-full shadow-lg border-2 border-blue-500 flex items-center justify-center hover:bg-blue-50 transition-colors">
                    <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-1">
                  <div className="w-3 h-3 bg-green-500 rounded-full" />
                  <span className="text-sm font-medium text-slate-600">Active</span>
                </div>
                <div className="text-sm text-slate-500">{profileData.joinDate && `Member since ${profileData.joinDate}`}</div>
              </div>
            </div>

            {/* Profile Form */}
            <div className="space-y-6">
              {/* Name Field */}
              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-2">Full Name</label>
                {isEditing ? (
                  <input
                    id="profile-name"
                    name="name"
                    type="text"
                    value={profileData.name}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                    className="w-full px-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                  />
                ) : (
                  <div className="px-4 py-3 bg-white/50 backdrop-blur-sm border border-white/20 rounded-xl text-slate-700">
                    {profileData.name}
                  </div>
                )}
              </div>

              {/* Email Field */}
              <div>
                <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 mb-2">Email Address</label>
                {isEditing ? (
                  <input
                    id="profile-email"
                    name="email"
                    type="email"
                    value={profileData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full px-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                  />
                ) : (
                  <div className="px-4 py-3 bg-white/50 backdrop-blur-sm border border-white/20 rounded-xl text-slate-700">
                    {profileData.email}
                  </div>
                )}
              </div>

              {/* Bio Field */}
              <div>
                <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700 mb-2">Bio</label>
                {isEditing ? (
                  <textarea
                    id="profile-bio"
                    name="bio"
                    value={profileData.bio}
                    onChange={(e) => handleInputChange('bio', e.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200 resize-none"
                  />
                ) : (
                  <div className="px-4 py-3 bg-white/50 backdrop-blur-sm border border-white/20 rounded-xl text-slate-700">
                    {profileData.bio}
                  </div>
                )}
              </div>

              {/* Save Button */}
              {isEditing && (
                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="px-6 py-3 bg-white/50 backdrop-blur-sm border border-white/30 text-slate-700 hover:bg-white/70 font-medium rounded-xl transition-all duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
                  >
                    Save Changes
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Preferences Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800 mb-6">Preferences</h2>
            <div className="space-y-6">
              
              {/* Notifications */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium text-slate-700">Notifications</h3>
                  <p className="text-sm text-slate-500">Receive email notifications</p>
                </div>
                <button
                  id="profile-notifications"
                  name="notifications"
                  onClick={() => handleInputChange('preferences.notifications', !profileData.preferences?.notifications)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    profileData.preferences?.notifications ? 'bg-blue-600' : 'bg-gray-200'
                  }`}
                  aria-pressed={profileData.preferences?.notifications}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      profileData.preferences?.notifications ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Statistics Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800 mb-6">Your Journey</h2>
            <div className="grid grid-cols-3 gap-6">
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.totalEntries}</div>
                <div className="text-sm text-slate-500">Total Entries</div>
              </div>
              
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.dayStreak}</div>
                <div className="text-sm text-slate-500">Day Streak</div>
              </div>
              
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.avgMood}%</div>
                <div className="text-sm text-slate-500">Avg Mood</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default ProfilePage;