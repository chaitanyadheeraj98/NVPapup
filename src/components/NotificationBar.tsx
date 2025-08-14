import React, { useState } from 'react';
import type { Notification } from '../types/Notification';

interface NotificationBarProps {
  notifications: Notification[];
  onDismiss: (id: number) => void;
}

const NotificationBar: React.FC<NotificationBarProps> = ({ notifications, onDismiss }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative z-40">
      {/* Bell Icon */}
      <button
        className="relative p-2 rounded-full bg-white shadow hover:bg-blue-50 transition-colors focus:outline-none"
        onClick={() => setOpen(prev => !prev)}
        aria-label="Show notifications"
      >
        <svg className="w-7 h-7 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {notifications.length > 0 && (
          <span className="absolute top-0 right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold text-white bg-red-600 rounded-full">
            {notifications.length}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div className="absolute right-0 mt-2 w-96 bg-white border border-gray-200 rounded-lg shadow-lg max-h-96 overflow-y-auto">
          <div className="p-4 font-semibold text-lg border-b text-gray-800">Notifications</div>
          {notifications.length === 0 ? (
            <div className="p-4 text-gray-500">No notifications</div>
          ) : (
            notifications.map(({ id, avatar, message, time, totalVotes }) => (
              <div
                key={id}
                className="flex items-start px-4 py-3 hover:bg-gray-50 transition border-b last:border-b-0"
              >
                {avatar && (
                  <img
                    src={avatar}
                    alt="avatar"
                    className="w-10 h-10 rounded-full mr-3"
                  />
                )}
                <div className="flex-1">
                  <p className="text-sm text-gray-800">{message}</p>
                  {typeof totalVotes === 'number' && (
                    <p className="text-xs text-blue-600 mt-1">Total votes received: {totalVotes}</p>
                  )}
                  <p className="text-xs text-gray-500 mt-1">{time}</p>
                </div>
                <button
                  className="ml-2 text-gray-400 hover:text-red-500 text-lg"
                  onClick={() => onDismiss(id)}
                  aria-label="Dismiss notification"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBar;
