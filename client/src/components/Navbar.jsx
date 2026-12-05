import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PlaySquare, LogOut, Bell } from 'lucide-react';

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const Navbar = () => {
  const { user, logout } = useAuth();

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

        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline transition-colors"
        >
          <Bell className="w-[18px] h-[18px]" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
        </button>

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
              Register
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
