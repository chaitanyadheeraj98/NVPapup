import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import { API_BASE_URL } from '../config'; // <-- added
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
  const [showAvatarSelector, setShowAvatarSelector] = useState(false);
  const [avatarList, setAvatarList] = useState<string[]>([]);

  // Dynamically load all SVGs from public/avatars using avatars-manifest-gen.js output
  useEffect(() => {
    fetch('/avatars/avatars.json')
      .then(res => res.json())
      .then((files: string[]) => setAvatarList(files.map(f => `/avatars/${f.replace(/^\/+/, '')}`)))
      .catch(() => setAvatarList([]));
  }, []);
  const [avatarIndex, setAvatarIndex] = useState(0);
  const avatarSelectorRef = useRef<HTMLDivElement>(null);
  const [journalStats, setJournalStats] = useState({
    totalEntries: 0,
    dayStreak: 0,
    avgMood: 0,
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/user/profile`, { // <-- updated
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

  // Close avatar selector on outside click
  useEffect(() => {
    if (!showAvatarSelector) return;
    const handleClick = (e: MouseEvent) => {
      if (
        avatarSelectorRef.current &&
        !avatarSelectorRef.current.contains(e.target as Node)
      ) {
        setShowAvatarSelector(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showAvatarSelector]);

  useEffect(() => {
    // Fetch journal stats
    const fetchJournalStats = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/journal`, { // <-- updated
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
    const sanitizedProfile = {
      ...profileData,
      name: profileData.name.trim().replace(/\s+/g, ' '),
      email: profileData.email.trim().toLowerCase(),
      bio: profileData.bio.trim()
      // Add other fields as needed
    };
    const token = localStorage.getItem('papup_token');
    axios.put(`${API_BASE_URL}/api/user/profile`, sanitizedProfile, { // <-- updated
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(() => {
        // Optionally update local state with response
        // setProfileData(res.data.data?.user || res.data.user || sanitizedProfile);
        console.log('Profile updated:', sanitizedProfile);
      })
      .catch(err => {
        console.error('Failed to update profile:', err);
        // Optionally show error to user
      });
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

  const handleAvatarSelect = (index: number) => {
    setProfileData(prev => ({ ...prev, avatar: avatarList[index] }));
    setShowAvatarSelector(false);
  };

  return (
    <DashboardLayout onLogout={handleLogout}>
      <main className="flex-1 min-h-0 flex flex-col">
        <section className="flex-1 min-h-0 flex flex-col p-8 space-y-8 overflow-y-auto">
          {/* Profile Header */}
          <header className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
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
            <section className="flex items-center space-x-6 mb-8">
              <div className="relative" ref={avatarSelectorRef}>
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center shadow-xl border-4 border-white/30 overflow-hidden">
                  {profileData.avatar ? (
                    <img
                      src={profileData.avatar}
                      alt="Avatar"
                      className="w-full h-full object-cover rounded-full"
                    />
                  ) : (
                    <span className="text-4xl">?</span>
                  )}
                </div>
                {isEditing && (
                  <button
                    type="button"
                    className="absolute -bottom-2 -right-2 w-8 h-8 bg-white rounded-full shadow-lg border-2 border-blue-500 flex items-center justify-center hover:bg-blue-50 transition-colors"
                    aria-label="Edit avatar"
                    onClick={() => {
                      // Set initial index to current avatar or 0
                      const idx = avatarList.findIndex(f => f === profileData.avatar);
                      setAvatarIndex(idx >= 0 ? idx : 0);
                      setShowAvatarSelector(v => !v);
                    }}
                  >
                    <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                )}
                {isEditing && showAvatarSelector && (
                  <div className="absolute z-20 left-1/2 -translate-x-1/2 top-28 bg-white rounded-xl shadow-xl border border-slate-200 p-6 w-80 flex flex-col items-center animate-fade-in">
                    <div className="flex items-center space-x-4 mb-4">
                      <button
                        type="button"
                        className="p-2 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200"
                        onClick={() => setAvatarIndex(i => (i - 1 + avatarList.length) % avatarList.length)}
                        aria-label="Previous avatar"
                      >
                        <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                      </button>
                      <img
                        src={avatarList[avatarIndex]}
                        alt="Avatar preview"
                        className="w-28 h-28 rounded-full border-4 border-blue-400 shadow-lg object-cover"
                      />
                      <button
                        type="button"
                        className="p-2 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200"
                        onClick={() => setAvatarIndex(i => (i + 1) % avatarList.length)}
                        aria-label="Next avatar"
                      >
                        <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium hover:from-blue-700 hover:to-purple-700 transition-all"
                      onClick={() => handleAvatarSelect(avatarIndex)}
                    >
                      Select Avatar
                    </button>
                  </div>
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-1">
                  <div className="w-3 h-3 bg-green-500 rounded-full" />
                  <span className="text-sm font-medium text-slate-600">Active</span>
                </div>
                <div className="text-sm text-slate-500">{profileData.joinDate && `Member since ${profileData.joinDate}`}</div>
              </div>
            </section>

            {/* Profile Form */}
            <form className="space-y-6" autoComplete="on">
              {/* Name Field */}
              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-2">Full Name</label>
                {isEditing ? (
                  <input
                    id="profile-name"
                    name="name"
                    type="text"
                    value={profileData.name}
                    onChange={e => handleInputChange('name', e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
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
                    onChange={e => handleInputChange('email', e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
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
                    onChange={e => handleInputChange('bio', e.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[80px]"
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
                  {/* Delete Account Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        window.confirm(
                          'Are you sure you want to delete your account? This action cannot be undone.'
                        )
                      ) {
                        try {
                          const token = localStorage.getItem('papup_token');
                          await axios.delete(`${API_BASE_URL}/api/user/profile`, {
                            headers: { Authorization: `Bearer ${token}` },
                          });
                          localStorage.removeItem('papup_token');
                          navigate('/login');
                        } catch {
                          alert('Failed to delete account. Please try again.');
                        }
                      }
                    }}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition-all duration-200"
                  >
                    Delete Account
                  </button>
                </div>
              )}
            </form>
          </header>

          {/* Preferences Section */}
          <section className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800 mb-6">Preferences</h2>
            <ul className="space-y-6">
              {/* Notifications */}
              <li className="flex items-center justify-between">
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
                  aria-label="Toggle notifications"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      profileData.preferences?.notifications ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </li>
            </ul>
          </section>

          {/* Statistics Section */}
          <section className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800 mb-6">Your Journey</h2>
            <ul className="grid grid-cols-3 gap-6">
              <li className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.totalEntries}</div>
                <div className="text-sm text-slate-500">Total Entries</div>
              </li>
              <li className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.dayStreak}</div>
                <div className="text-sm text-slate-500">Day Streak</div>
              </li>
              <li className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </div>
                <div className="text-2xl font-bold text-slate-800">{journalStats.avgMood}%</div>
                <div className="text-sm text-slate-500">Avg Mood</div>
              </li>
            </ul>
          </section>
        </section>
      </main>
    </DashboardLayout>
  );
};

export default ProfilePage;