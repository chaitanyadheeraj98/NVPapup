import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);

  interface ProfilePreferences {
    theme: string;
    notifications: boolean;
    privacy: string;
    autoBioEnabled: boolean;
  }

  interface ProfileData {
    name: string;
    email: string;
    bio: string;
    avatar: string;
    joinDate: string;
    preferences: ProfilePreferences;
  }

  const [profileData, setProfileData] = useState<ProfileData>({
    name: '',
    email: '',
    bio: '',
    avatar: '',
    joinDate: '',
    preferences: {
      theme: 'light',
      notifications: true,
      privacy: 'private',
      autoBioEnabled: false
    }
  });

  const [showAvatarSelector, setShowAvatarSelector] = useState(false);
  const [avatarList, setAvatarList] = useState<string[]>([]);
  const [avatarIndex, setAvatarIndex] = useState(0);
  const avatarSelectorRef = useRef<HTMLDivElement>(null);

  const [journalStats, setJournalStats] = useState({
    totalEntries: 0,
    dayStreak: 0,
    avgMood: 0
  });

  // --- Delete Account Modal State ---
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteConfirmButtonRef = useRef<HTMLButtonElement | null>(null);

  // Close modal on ESC, trap initial focus
  useEffect(() => {
    if (!showDeleteModal) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteModal(false);
    };
    document.addEventListener('keydown', onKey);

    // focus primary action for accessibility
    const t = setTimeout(() => deleteConfirmButtonRef.current?.focus(), 0);

    // prevent body scroll while modal open
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
    };
  }, [showDeleteModal]);

  useEffect(() => {
    fetch('/avatars/avatars.json')
      .then(res => res.json())
      .then((files: string[]) => setAvatarList(files.map(f => `/avatars/${f.replace(/^\/+/, '')}`)))
      .catch(() => setAvatarList([]));
  }, []);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/user/profile`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const user = res.data.data?.user || res.data.user || res.data;

        setProfileData({
          ...user,
          preferences: {
            theme: user?.preferences?.theme ?? 'light',
            notifications: user?.preferences?.notifications ?? true,
            privacy: user?.preferences?.privacy ?? 'private',
            autoBioEnabled: user?.preferences?.autoBioEnabled ?? false
          }
        });
      } catch (error) {
        console.error('Failed to fetch profile:', error);
      }
    };
    fetchProfile();
  }, []);

  useEffect(() => {
    if (!showAvatarSelector) return;
    const handleClick = (e: MouseEvent) => {
      if (avatarSelectorRef.current && !avatarSelectorRef.current.contains(e.target as Node)) {
        setShowAvatarSelector(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showAvatarSelector]);

  useEffect(() => {
    let mounted = true;
    let intervalId: number | null = null;
    const bcAvailable = typeof BroadcastChannel !== 'undefined';
    const channel = bcAvailable ? new BroadcastChannel('papup-journal') : null;

    const fetchJournalStats = async () => {
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/journal/stats`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });

        if (res.data?.success && res.data?.data) {
          const data = res.data.data;
          const totalEntries = Number(data.totalEntries ?? 0);
          const dayStreak = Number(data.dayStreak ?? 0);
          const avgMood = typeof data.moodPercent === 'number' ? Math.round(data.moodPercent) : Math.round(data.avgMood ?? 0);

          if (mounted) setJournalStats({ totalEntries, dayStreak, avgMood });
        } else {
          if (mounted) setJournalStats({ totalEntries: 0, dayStreak: 0, avgMood: 0 });
        }
      } catch (error) {
        console.error('Failed to fetch journal stats:', error);
      }
    };

    fetchJournalStats();
    intervalId = window.setInterval(fetchJournalStats, 10000);

    const handleJournalUpdated = () => fetchJournalStats();
    window.addEventListener('journalUpdated', handleJournalUpdated);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'papup_journal_update') fetchJournalStats();
    };
    window.addEventListener('storage', handleStorage);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchJournalStats();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (channel) {
      channel.addEventListener('message', fetchJournalStats);
    }

    return () => {
      mounted = false;
      if (intervalId !== null) clearInterval(intervalId);
      window.removeEventListener('journalUpdated', handleJournalUpdated);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (channel) channel.close();
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('papup_token');
    navigate('/login');
  };

  const handleSave = async () => {
    setIsEditing(false);
    const sanitizedProfile = {
      ...profileData,
      name: String(profileData.name || '').trim().replace(/\s+/g, ' '),
      email: String(profileData.email || '').trim().toLowerCase(),
      bio: String(profileData.bio || '').trim(),
      preferences: {
        ...profileData.preferences
      }
    };
    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(`${API_BASE_URL}/api/user/profile`, sanitizedProfile, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      console.log('Profile updated');
    } catch (err) {
      console.error('Failed to update profile:', err);
    }
  };

  // NEW: Delete account confirmed action (from modal)
  const confirmDeleteAccount = async () => {
    try {
      setDeleting(true);
      const token = localStorage.getItem('papup_token');
      await axios.delete(`${API_BASE_URL}/api/user/profile`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      localStorage.removeItem('papup_token');
      navigate('/login');
    } catch {
      alert('Failed to delete account. Please try again.');
      setDeleting(false);
    }
  };

  // NEW: toggle + persist autoBioEnabled (optimistic, idempotent)
  const toggleAutoBio = async () => {
    const current = profileData.preferences?.autoBioEnabled ?? false;
    const newVal = !current;

    setProfileData((prev: ProfileData) => ({
      ...prev,
      preferences: { ...prev.preferences, autoBioEnabled: newVal }
    }));

    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(
        `${API_BASE_URL}/api/user/profile`,
        { preferences: { ...profileData.preferences, autoBioEnabled: newVal } },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
    } catch (err) {
      console.error('Failed to persist autoBioEnabled:', err);
      setProfileData((prev: ProfileData) => ({
        ...prev,
        preferences: { ...prev.preferences, autoBioEnabled: current }
      }));
    }
  };

  const handleInputChange = (field: string, value: string | boolean) => {
    if (field.includes('.')) {
      const [, child] = field.split('.');
      setProfileData((prev: ProfileData) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          [child]: value
        }
      }));
    } else {
      setProfileData((prev: ProfileData) => ({ ...prev, [field]: value }));
    }
  };

  const handleAvatarSelect = (index: number) => {
    setProfileData((prev: ProfileData) => ({ ...prev, avatar: avatarList[index] }));
    setShowAvatarSelector(false);
  };

  return (
    <DashboardLayout onLogout={handleLogout}>
      <main className="flex-1 min-h-0 flex flex-col">
        <section className="flex-1 min-h-0 flex flex-col p-8 space-y-8 overflow-y-auto">
          <header className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Profile Settings
              </h1>
              <button
                onClick={() => setIsEditing(!isEditing)}
                className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-medium rounded-xl"
              >
                {isEditing ? 'Cancel' : 'Edit Profile'}
              </button>
            </div>

            <section className="flex items-center space-x-6 mb-8">
              <div className="relative" ref={avatarSelectorRef}>
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center shadow-xl border-4 border-white/30 overflow-hidden">
                  {profileData.avatar ? (
                    <img src={profileData.avatar} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                  ) : (
                    <span className="text-4xl">?</span>
                  )}
                </div>
                {isEditing && (
                  <button
                    type="button"
                    className="absolute -bottom-2 -right-2 w-8 h-8 bg-white rounded-full shadow-lg border-2 border-blue-500 flex items-center justify-center"
                    aria-label="Edit avatar"
                    onClick={() => {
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
                  <div className="absolute z-20 left-1/2 -translate-x-1/2 top-28 bg-white rounded-xl shadow-xl border border-slate-200 p-6 w-80 flex flex-col items-center">
                    <div className="flex items-center space-x-4 mb-4">
                      <button
                        type="button"
                        className="p-2 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200"
                        onClick={() => setAvatarIndex(i => (i - 1 + avatarList.length) % avatarList.length)}
                        aria-label="Previous avatar"
                      >
                        ‹
                      </button>
                      <img src={avatarList[avatarIndex]} alt="Avatar preview" className="w-28 h-28 rounded-full border-4 border-blue-400 shadow-lg object-cover" />
                      <button
                        type="button"
                        className="p-2 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200"
                        onClick={() => setAvatarIndex(i => (i + 1) % avatarList.length)}
                        aria-label="Next avatar"
                      >
                        ›
                      </button>
                    </div>
                    <button
                      type="button"
                      className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl"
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

            <form className="space-y-6" autoComplete="on">
              <div>
                <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-2">Full Name</label>
                <div className="px-4 py-3 bg-white/50 rounded-xl text-slate-700">{profileData.name}</div>
              </div>

              <div>
                <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 mb-2">Email Address</label>
                <div className="px-4 py-3 bg-white/50 rounded-xl text-slate-700">{profileData.email}</div>
              </div>

              <div>
                <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700 mb-2">Bio</label>
                {isEditing ? (
                  <textarea
                    id="profile-bio"
                    name="bio"
                    value={profileData.bio}
                    onChange={e => handleInputChange('bio', e.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 rounded-lg border border-gray-300 min-h-[80px]"
                  />
                ) : (
                  <div className="px-4 py-3 bg-white/50 rounded-xl text-slate-700">{profileData.bio}</div>
                )}
              </div>

              {isEditing && (
                <div className="flex flex-wrap justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-6 py-3 bg-white/50 border border-white/30 text-slate-700 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="px-6 py-3 bg-red-600 text-white rounded-xl"
                  >
                    Delete Account
                  </button>
                </div>
              )}
            </form>
          </header>

          <section className="bg-gradient-to-br from-white/90 to-slate-50/90 rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
            <h2 className="text-2xl font-bold text-slate-800 mb-6">Preferences</h2>
            <ul className="space-y-6">
              <li className="flex items-center justify-between">
                <div className="relative group">
                  <h3 className="font-medium text-slate-700">Notifications</h3>
                  <span className="absolute left-0 top-full mt-2 w-max max-w-xs bg-slate-800 text-white text-xs rounded-lg px-3 py-2 shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
                    Enable to receive notifications about new features, reminders, and important updates.
                  </span>
                </div>
                <button
                  id="profile-notifications"
                  name="notifications"
                  onClick={() => handleInputChange('preferences.notifications', !profileData.preferences?.notifications)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${profileData.preferences?.notifications ? 'bg-blue-600' : 'bg-gray-200'}`}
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

              <li className="flex items-center justify-between">
                <div className="relative group">
                  <h3 className="font-medium text-slate-700">Automatic AI Bio</h3>
                  <span className="absolute left-0 top-full mt-2 w-max max-w-xs bg-slate-800 text-white text-xs rounded-lg px-3 py-2 shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
                    Enable to automatically generate and update your bio using AI.
                  </span>
                </div>
                <button
                  id="profile-auto-bio"
                  name="autoBioEnabled"
                  onClick={toggleAutoBio}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${profileData.preferences?.autoBioEnabled ? 'bg-blue-600' : 'bg-gray-200'}`}
                  aria-pressed={profileData.preferences?.autoBioEnabled}
                  aria-label="Toggle automatic AI bio updates"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      profileData.preferences?.autoBioEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </li>
            </ul>
          </section>

          <section className="bg-gradient-to-br from-white/90 to-slate-50/90 rounded-3xl shadow-2xl border border-white/30 p-8 max-w-2xl w-full mx-auto">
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

      {/* --- Delete Account Confirm Modal --- */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-title"
          aria-describedby="delete-desc"
        >
          {/* Backdrop */}
          <button
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            aria-label="Close"
            onClick={() => !deleting && setShowDeleteModal(false)}
          />
          {/* Modal Card */}
          <div className="relative z-[101] w-full max-w-md mx-4 rounded-2xl border border-white/20 bg-gradient-to-br from-white to-slate-50 shadow-2xl p-6">
            <div className="flex items-start space-x-4">
              <div className="shrink-0 w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" viewBox="0 0 24 24" fill="none">
                  <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 id="delete-title" className="text-xl font-semibold text-slate-900">
                  Delete your account?
                </h3>
                <p id="delete-desc" className="mt-1 text-sm text-slate-600">
                  This action is permanent and cannot be undone. All your data, including journals and preferences, will be removed.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                ref={deleteConfirmButtonRef}
                type="button"
                onClick={confirmDeleteAccount}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Yes, delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default ProfilePage;
