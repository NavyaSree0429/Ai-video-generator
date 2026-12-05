import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { PlaySquare, Lock, Mail, User, ArrowRight, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const Register = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/auth/register', { name, email, password });
      if (res.success && res.data?.token) {
        login(res.data.token, res.data.user);
        navigate('/projects');
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Please verify your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-background flex items-center justify-center p-6 overflow-hidden">
      {/* Subtle Purple Radial Glow Behind Card */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="w-[540px] h-[540px] rounded-full bg-primary/15 blur-3xl" />
      </div>

      {/* Centered Glassmorphic Auth Card */}
      <section className="relative z-10 w-full max-w-md rounded-2xl bg-surface/90 backdrop-blur-md border border-outline p-8 flex flex-col gap-6 shadow-2xl">
        <header className="flex flex-col items-center text-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-primary-hover text-on-primary flex items-center justify-center shadow-lg shadow-primary/25">
            <PlaySquare className="w-6 h-6" />
          </div>

          <div className="flex flex-col items-center gap-1">
            <h1 className="font-headline text-[28px] leading-[34px] tracking-tight text-on-surface">
              Create Account
            </h1>
            <p className="text-[13px] text-on-surface-variant">
              AI Video Studio &amp; Instagram Auto Publisher
            </p>
          </div>

          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
            <span>Strictly Free Tier</span>
          </span>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg bg-error-container border border-error/40 px-3.5 py-2.5 flex items-start gap-2.5 text-on-error-container"
          >
            <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" />
            <p className="text-[13px] leading-snug">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Full Name</span>
            <div className="relative flex items-center">
              <User className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohan Kulkarni"
                className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm pl-10 pr-3.5 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Email Address</span>
            <div className="relative flex items-center">
              <Mail className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="creator@aivideostudio.app"
                className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm pl-10 pr-3.5 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Password</span>
            <div className="relative flex items-center">
              <Lock className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm pl-10 pr-10 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-on-surface transition-colors"
              >
                {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-primary to-primary-hover hover:from-primary-hover hover:to-primary text-on-primary text-sm font-semibold transition-all shadow-lg shadow-primary/20 disabled:opacity-50"
          >
            <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
            <ArrowRight className="w-[18px] h-[18px]" />
          </button>
        </form>

        <footer className="pt-4 border-t border-outline flex items-center justify-center gap-1.5 text-[13px]">
          <span className="text-on-surface-variant">Already have an account?</span>
          <Link
            to="/login"
            className="font-semibold text-on-primary-container hover:text-on-surface underline underline-offset-4 transition-colors"
          >
            Sign In
          </Link>
        </footer>
      </section>
    </main>
  );
};

export default Register;
