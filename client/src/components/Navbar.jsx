import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  PlaySquare,
  LogOut,
  Bell,
  CheckCircle2,
  Sparkles,
  Clock,
  AlertCircle
} from 'lucide-react';
import notificationService from '../services/notificationService';

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const formatRelative = (iso) => {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
};

const SEVERITY_META = {
  success: {
    icon: CheckCircle2,
    className: 'bg-success-container text-on-success-container'
  },
  primary: {
    icon: Sparkles,
    className: 'bg-primary-container text-on-primary-container'
  },
  warning: {
    icon: Clock,
    className: 'bg-warning-container text-on-warning-container'
  },
  error: {
    icon: AlertCircle,
    className: 'bg-error-container text-on-error-container'
  }
};

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const popoverRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await notificationService.getNotifications(12);
      if (res?.success && res.data) {
        setNotifications(res.data.items || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (_) {
      // keep navbar resilient when polling in background
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
    if (!user) return undefined;
    const timer = setInterval(fetchNotifications, 20000);
    return () => clearInterval(timer);
  }, [fetchNotifications, user]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      fetchNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (_) {
      // ignore transient errors
    }
  };

  const handleClickItem = async (item) => {
    if (!item.read) {
      try {
        await notificationService.markOneRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch (_) {
        // ignore
      }
    }
    setOpen(false);
    if (item.link) {
      navigate(item.link);
    }
  };

  return (
    <header className="h-16 bg-surface border-b border-outline px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
      {/* App Logo & Subtitle */}
      <Link to="/" className="flex items-center gap-3.5">
        <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0">
          <PlaySquare className="w-5 h-5" />
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-headline text-base text-on-surface tracking-tight">
              AI Video Studio
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-medium">
              MVP
            </span>
          </div>
          <span className="text-xs text-on-surface-variant">
            Instagram Auto Publisher
          </span>
        </div>
      </Link>

      {/* Right Global Controls */}
      <div className="flex items-center gap-4">
        <span
          role="status"
          className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold"
        >
          <span className="w-2 h-2 rounded-full bg-success shrink-0" />
          <span>Strictly Free Tier Mode</span>
        </span>

        {user && (
          <div ref={popoverRef} className="relative">
            <button
              type="button"
              onClick={handleToggle}
              aria-expanded={open}
              aria-haspopup="dialog"
              aria-label="Notifications"
              title="Notifications"
              className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
                open
                  ? 'bg-surface-container-high text-on-surface border-primary'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border-outline'
              }`}
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
              )}
            </button>

            {open && (
              <section
                role="dialog"
                aria-label="Notifications"
                className="absolute right-0 top-12 z-50 w-96 max-w-[calc(100vw-2rem)] rounded-xl bg-surface border border-outline-variant shadow-2xl overflow-hidden flex flex-col"
              >
                <header className="px-4 py-3.5 border-b border-outline flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-sm text-on-surface">Notifications</h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold tabular-nums">
                      {unreadCount} new
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-semibold text-on-primary-container hover:text-on-surface transition-colors"
                    >
                      Mark all read
                    </button>
                  )}
                </header>

                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-on-surface-variant">
                    No studio notifications yet. Generate a video or publish a Reel to see live updates.
                  </div>
                ) : (
                  <ul className="divide-y divide-outline max-h-80 overflow-y-auto">
                    {notifications.map((item) => {
                      const meta = SEVERITY_META[item.severity] || SEVERITY_META.primary;
                      const Icon = meta.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleClickItem(item)}
                            className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors hover:bg-surface-container-high ${
                              item.read ? '' : 'bg-surface-container-low'
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${meta.className}`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-xs text-on-surface truncate">
                                  {item.title}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                                    {formatRelative(item.createdAt)}
                                  </span>
                                  {!item.read && (
                                    <span className="w-2 h-2 rounded-full bg-primary" />
                                  )}
                                </div>
                              </div>
                              <p className="text-xs text-on-surface-variant line-clamp-2">
                                {item.message}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <footer className="px-4 py-3 bg-surface-container-low border-t border-outline flex items-center justify-center">
                  <Link
                    to="/history"
                    onClick={() => setOpen(false)}
                    className="text-xs font-semibold text-on-primary-container hover:text-on-surface transition-colors"
                  >
                    View Publishing History →
                  </Link>
                </footer>
              </section>
            )}
          </div>
        )}

        {user ? (
          <div className="flex items-center gap-2.5 pl-3 border-l border-outline">
            <div
              className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs font-semibold"
              title={user.name || user.email}
            >
              {getInitials(user.name || user.email)}
            </div>
            <span className="hidden md:inline text-sm font-medium text-on-surface max-w-[140px] truncate">
              {user.name}
            </span>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-error border border-outline transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="text-sm px-3 py-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold transition-colors"
            >
              Get Started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
