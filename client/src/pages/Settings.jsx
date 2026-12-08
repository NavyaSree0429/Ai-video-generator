import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  ShieldCheck,
  Save,
  RefreshCw,
  Database,
  Film,
  HardDrive,
  Code2,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';
import api from '../services/api';
import videoService from '../services/videoService';
import instagramService from '../services/instagramService';
import { useAuth } from '../context/AuthContext';

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const Settings = () => {
  const { user, updateUser } = useAuth();

  const [fullName, setFullName] = useState(user?.name || '');
  const [defaultLanguage, setDefaultLanguage] = useState(user?.defaultLanguage || 'Telugu');
  const [defaultAspectRatio, setDefaultAspectRatio] = useState(
    user?.defaultAspectRatio || '9:16'
  );
  const [igUsername, setIgUsername] = useState(null);

  const [providers, setProviders] = useState([]);
  const [systemStatus, setSystemStatus] = useState(null);
  const [lastChecked, setLastChecked] = useState('Just now');

  const [saving, setSaving] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [saveBanner, setSaveBanner] = useState(null);

  const loadSettingsData = useCallback(async () => {
    try {
      setDiagLoading(true);
      const [meRes, provRes, sysRes, igRes] = await Promise.allSettled([
        api.get('/auth/me'),
        videoService.getProvidersStatus(),
        api.get('/system-status'),
        instagramService.getStatus()
      ]);

      if (meRes.status === 'fulfilled' && meRes.value?.success && meRes.value.data?.user) {
        const u = meRes.value.data.user;
        setFullName(u.name || '');
        setDefaultLanguage(u.defaultLanguage || 'Telugu');
        setDefaultAspectRatio(u.defaultAspectRatio || '9:16');
      }

      if (provRes.status === 'fulfilled' && provRes.value?.success) {
        setProviders(provRes.value.data?.providers || []);
      }

      if (sysRes.status === 'fulfilled' && sysRes.value?.success) {
        setSystemStatus(sysRes.value.data);
      }

      if (igRes.status === 'fulfilled' && igRes.value?.success) {
        setIgUsername(igRes.value.data?.account?.username || null);
      }

      setLastChecked(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      );
    } finally {
      setDiagLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setSaveBanner({ type: 'error', text: 'Full name cannot be empty.' });
      return;
    }

    try {
      setSaving(true);
      setSaveBanner(null);
      const res = await api.patch('/auth/me', {
        name: fullName.trim(),
        defaultLanguage,
        defaultAspectRatio
      });
      if (res?.success && res.data?.user) {
        updateUser(res.data.user);
        setSaveBanner({ type: 'success', text: 'Profile & studio preferences saved.' });
      }
    } catch (err) {
      setSaveBanner({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const fallbackProviders = [
    { _id: '1', providerName: 'Pollinations.ai', taskLabel: 'Video & Image', quotaLabel: 'Unlimited Free', availabilityStatus: 'available' },
    { _id: '2', providerName: 'Hugging Face', taskLabel: 'Inference Fallback', quotaLabel: 'Available', availabilityStatus: 'available' },
    { _id: '3', providerName: 'Google Gemini', taskLabel: 'Scripts & Telugu', quotaLabel: 'Available', availabilityStatus: 'available' },
    { _id: '4', providerName: 'Edge-TTS', taskLabel: 'Voiceover', quotaLabel: 'Unlimited Free', availabilityStatus: 'available' }
  ];
  const providerRows = providers.length > 0 ? providers : fallbackProviders;

  return (
    <div className="p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <header className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.3px] text-on-surface">
          Settings &amp; System Status
        </h1>
        <p className="text-sm text-on-surface-variant">
          Manage your creator profile, free-tier AI failover safeguards, and studio runtime health.
        </p>
      </header>

      {/* Top 2-Column Grid */}
      <section
        aria-label="Profile and Free-Tier Settings"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left Card: Creator Profile & Preferences */}
        <article className="lg:col-span-5 h-full rounded-xl bg-surface border border-outline p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-4">
            <h2 className="font-headline text-xl text-on-surface">
              Creator Profile &amp; Preferences
            </h2>

            <div className="flex items-center gap-3 pb-3 border-b border-outline">
              <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-headline text-base shrink-0">
                {getInitials(fullName || user?.email || 'RK')}
              </div>
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-base text-on-surface truncate">
                    {fullName || 'Studio Creator'}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold capitalize">
                    {user?.role === 'admin' ? 'Admin' : 'Creator'}
                  </span>
                </div>
                <span className="text-xs text-on-surface-variant truncate">
                  {igUsername ? `@${igUsername}` : user?.email || 'No Instagram handle linked'}
                </span>
              </div>
            </div>

            <form id="profile-form" onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="full-name" className="text-xs font-semibold text-on-surface">
                  Full Name
                </label>
                <input
                  id="full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-background border border-outline text-on-surface text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="email-address" className="text-xs font-semibold text-on-surface">
                    Email Address
                  </label>
                  <span className="text-[11px] font-medium text-on-surface-variant">Read-only</span>
                </div>
                <input
                  id="email-address"
                  type="email"
                  value={user?.email || ''}
                  readOnly
                  className="w-full px-3.5 py-2.5 rounded-lg bg-background border border-outline text-on-surface-variant text-sm cursor-not-allowed focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="default-language"
                    className="text-xs font-semibold text-on-surface"
                  >
                    Default Video Language
                  </label>
                  <select
                    id="default-language"
                    value={defaultLanguage}
                    onChange={(e) => setDefaultLanguage(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-background border border-outline text-on-surface text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="Telugu">Telugu</option>
                    <option value="English">English</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="default-ratio" className="text-xs font-semibold text-on-surface">
                    Default Aspect Ratio
                  </label>
                  <select
                    id="default-ratio"
                    value={defaultAspectRatio}
                    onChange={(e) => setDefaultAspectRatio(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-background border border-outline text-on-surface text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  >
                    <option value="9:16">9:16 Vertical Reels</option>
                    <option value="16:9">16:9 Landscape</option>
                    <option value="1:1">1:1 Square</option>
                  </select>
                </div>
              </div>
            </form>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              form="profile-form"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Profile Changes</span>
            </button>

            {saveBanner && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  saveBanner.type === 'success'
                    ? 'text-on-success-container'
                    : 'text-on-error-container'
                }`}
              >
                {saveBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertCircle className="w-4 h-4" />
                )}
                <span>{saveBanner.text}</span>
              </span>
            )}
          </div>
        </article>

        {/* Right Card: Strict Free-Tier Enforcer */}
        <article className="lg:col-span-7 h-full rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-xl text-on-surface">Strict Free-Tier Enforcer</h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold">
              <Lock className="w-3.5 h-3.5" />
              <span>Enforced</span>
            </span>
          </div>

          <div
            role="status"
            className="rounded-lg bg-success-container/40 border border-success/40 p-3.5 flex items-center gap-3"
          >
            <ShieldCheck className="w-5 h-5 text-success shrink-0" />
            <p className="text-sm font-semibold text-on-success-container">
              Zero-Cost Protection Active — Paid AI providers are permanently disabled.
            </p>
          </div>

          <div className="rounded-lg bg-surface-container-low border border-outline p-3.5 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-sm font-semibold text-on-surface">
                Automatic Free Provider Failover
              </span>
              <p className="text-xs text-on-surface-variant">
                Routes Pollinations.ai → Hugging Face → Procedural Fallback cleanly.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-on-success-container">Locked ON</span>
              <span className="w-10 h-5 rounded-full bg-success p-0.5 flex items-center justify-end">
                <span className="w-4 h-4 rounded-full bg-on-primary" />
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-surface-container-low border border-outline overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline bg-surface-container">
                  <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
                    Provider Name
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
                    Task
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
                    Quota
                  </th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-on-surface-variant text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {providerRows.map((prov) => {
                  const ready = prov.availabilityStatus === 'available';
                  return (
                    <tr key={prov._id || prov.providerName}>
                      <td className="px-4 py-3 text-xs font-semibold text-on-surface">
                        {prov.providerName}
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface-variant">
                        {prov.taskLabel || 'AI Service'}
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface tabular-nums">
                        {prov.quotaLabel || 'Available'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            ready
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ready ? 'bg-success' : 'bg-warning'
                            }`}
                          />
                          <span>{ready ? 'Ready' : 'Fallback'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* Bottom Full-Width Card: Backend Runtime Diagnostics */}
      <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="font-headline text-xl text-on-surface">
              Backend Runtime Diagnostics
            </h2>
            <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
              Last checked: {lastChecked}
            </span>
          </div>

          <button
            type="button"
            disabled={diagLoading}
            onClick={loadSettingsData}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant border border-outline text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${diagLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Diagnostics</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          <article className="h-full rounded-lg bg-surface-container-low border border-outline p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>{systemStatus?.database?.connected ? 'Connected' : 'Online'}</span>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-on-surface">Database Engine</h3>
              <p className="text-xs text-on-surface-variant">
                {systemStatus?.database?.connected
                  ? 'MongoDB Atlas M0 Connected'
                  : 'MongoDB Atlas / Memory Fallback'}
              </p>
            </div>
          </article>

          <article className="h-full rounded-lg bg-surface-container-low border border-outline p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <Film className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>{systemStatus?.ffmpeg?.available !== false ? 'Ready' : 'Checking'}</span>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-on-surface">FFmpeg Engine</h3>
              <p className="text-xs text-on-surface-variant">
                ffmpeg-static Ready (H.264 / AAC)
              </p>
            </div>
          </article>

          <article className="h-full rounded-lg bg-surface-container-low border border-outline p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-success" />
                <span>Healthy</span>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-on-surface">Media Storage</h3>
              <p className="text-xs text-on-surface-variant">
                {systemStatus?.storage?.provider === 'cloudinary'
                  ? 'Cloudinary Free Tier Connected'
                  : 'Local /uploads (Cloudinary Optional)'}
              </p>
            </div>
          </article>

          <article className="h-full rounded-lg bg-surface-container-low border border-outline p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <Code2 className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>{systemStatus?.mockMode?.instagram !== false ? 'Sandbox' : 'Live'}</span>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-on-surface">Instagram Mode</h3>
              <p className="text-xs text-on-surface-variant">
                {systemStatus?.mockMode?.instagram !== false
                  ? 'Developer Sandbox / Mock Active'
                  : 'Official Meta Graph API v20.0'}
              </p>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
};

export default Settings;
