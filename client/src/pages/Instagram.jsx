import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Camera,
  RefreshCw,
  Link2Off,
  FlaskConical,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import instagramService from '../services/instagramService';

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return 'Just now';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const Instagram = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [statusData, setStatusData] = useState({
    connected: false,
    account: null,
    tokenValid: false,
    daysRemaining: 0,
    autoPublishEnabled: false,
    mockMode: true
  });
  const [consentChecked, setConsentChecked] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadAccountStatus = useCallback(async () => {
    try {
      setLoading(true);
      const res = await instagramService.getStatus();
      if (res?.success && res.data) {
        setStatusData(res.data);
        setConsentChecked(Boolean(res.data.autoPublishEnabled));
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.message || 'Failed to load Instagram Creator account status.'
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const connectionState = searchParams.get('connection');
    const reason = searchParams.get('reason');
    if (connectionState === 'success') {
      setBanner({
        type: 'success',
        text: 'Instagram Creator account connected securely via AES-256-GCM encrypted token storage.'
      });
      setSearchParams({}, { replace: true });
    } else if (connectionState === 'error') {
      setBanner({
        type: 'error',
        text: reason || 'Instagram OAuth connection failed.'
      });
      setSearchParams({}, { replace: true });
    }
    loadAccountStatus();
  }, [loadAccountStatus, searchParams, setSearchParams]);

  const handleConnect = async () => {
    try {
      setActionLoading(true);
      setBanner(null);
      const res = await instagramService.getConnectUrl();
      if (res?.success && res.data?.authorizationUrl) {
        window.location.href = res.data.authorizationUrl;
      } else {
        setBanner({ type: 'error', text: 'Unable to obtain Instagram authorization URL.' });
        setActionLoading(false);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to initiate Instagram connection.' });
      setActionLoading(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      setActionLoading(true);
      setBanner(null);
      await instagramService.disconnectAccount();
      setConsentChecked(false);
      setBanner({
        type: 'success',
        text: 'Instagram Creator account disconnected and encrypted token removed.'
      });
      await loadAccountStatus();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to disconnect Instagram account.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAutoPublish = async (nextEnabled) => {
    if (nextEnabled && !consentChecked) {
      setBanner({
        type: 'error',
        text: 'Please confirm explicit opt-in consent below before enabling Automatic Publishing Mode.'
      });
      return;
    }

    try {
      setActionLoading(true);
      setBanner(null);
      const res = await instagramService.toggleAutomaticPublishing(
        nextEnabled,
        nextEnabled ? consentChecked : false
      );
      if (res?.success) {
        setStatusData((prev) => ({
          ...prev,
          autoPublishEnabled: Boolean(res.data?.autoPublishEnabled)
        }));
        setBanner({
          type: 'success',
          text: nextEnabled
            ? 'Automatic Publishing Mode enabled with explicit opt-in consent.'
            : 'Automatic Publishing Mode disabled.'
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.message || 'Failed to update Automatic Publishing preference.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const { connected, account, daysRemaining, autoPublishEnabled, mockMode } = statusData;

  return (
    <div className="p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.3px] text-on-background">
          Instagram Account
        </h1>
        <p className="text-sm text-on-surface-variant">
          Connect one Instagram Creator account via Official Meta Graph API or test safely in Sandbox Mode
        </p>
      </section>

      {/* Status Alert Banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 border flex items-center gap-3 text-sm ${
            banner.type === 'success'
              ? 'bg-success-container/60 border-success/40 text-on-success-container'
              : 'bg-error-container/60 border-error/40 text-on-error-container'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-surface border border-outline p-12 flex items-center justify-center gap-3 text-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="text-sm">Loading Instagram Creator connection...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Left Card: Connected Creator Account */}
          <section className="h-full rounded-xl bg-surface border border-outline p-6 flex flex-col justify-between gap-5">
            {connected && account ? (
              <>
                <div className="flex flex-col gap-5">
                  <header className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-error to-primary text-on-primary flex items-center justify-center shrink-0">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-semibold text-base text-on-surface truncate">
                            @{account.username}
                          </h2>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-semibold text-[11px]">
                            {account.accountType || 'CREATOR'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-on-success-container">
                          <span className="w-2 h-2 rounded-full bg-success shrink-0" />
                          <span className="font-medium text-[11px]">Connected</span>
                        </div>
                      </div>
                    </div>
                  </header>

                  <dl className="rounded-xl bg-surface-container-low border border-outline divide-y divide-outline">
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <dt className="text-[13px] text-on-surface-variant">Instagram User ID</dt>
                      <dd className="text-xs font-semibold text-on-surface tabular-nums">
                        {account.instagramUserId}
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <dt className="text-[13px] text-on-surface-variant">Token Security</dt>
                      <dd className="text-xs font-semibold text-on-surface">
                        AES-256-GCM Encrypted • Backend Only
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <dt className="text-[13px] text-on-surface-variant">Token Expiry</dt>
                      <dd className="text-xs font-semibold text-on-success-container tabular-nums">
                        Valid • {daysRemaining} day{daysRemaining === 1 ? '' : 's'} remaining
                      </dd>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <dt className="text-[13px] text-on-surface-variant">Last Synced</dt>
                      <dd className="text-xs font-semibold text-on-surface tabular-nums">
                        {formatRelativeTime(account.lastSyncedAt)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleConnect}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant border border-outline text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${actionLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh Connection</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleDisconnect}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-surface hover:bg-error-container border border-error/50 text-on-error-container text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Link2Off className="w-4 h-4" />
                    <span>Disconnect Account</span>
                  </button>
                </footer>
              </>
            ) : (
              <div className="flex-1 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-surface-container-high border border-outline text-on-surface-variant flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-semibold text-base text-on-surface">
                        No Instagram Creator Account Connected
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        Connect 1 Creator account per studio workspace for Reel publishing & scheduling.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-surface-container-low border border-outline p-4 flex flex-col gap-2 text-xs text-on-surface-variant">
                    <div className="flex items-center gap-2 text-on-surface font-medium">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      <span>OAuth 2.0 + CSRF State Protection</span>
                    </div>
                    <p>
                      {mockMode
                        ? 'Developer Sandbox Mode is active: clicking Connect runs the full CSRF-verified OAuth callback locally and provisions a sandbox Creator profile without requiring paid Meta App review.'
                        : 'You will be redirected to Meta OAuth to authorize instagram_content_publish permissions.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleConnect}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-primary to-primary-hover hover:opacity-95 text-on-primary text-sm font-semibold transition-all disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ExternalLink className="w-4 h-4" />
                  )}
                  <span>
                    {mockMode
                      ? 'Connect Sandbox Instagram Creator Account'
                      : 'Connect Instagram Creator Account'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Right Card: Sandbox Mode & Automatic Publishing */}
          <section className="h-full rounded-xl bg-surface border border-outline p-6 flex flex-col gap-5">
            <div className="rounded-xl bg-primary-container/40 border border-primary/40 p-4 flex items-start gap-3">
              <FlaskConical className="w-5 h-5 text-on-primary-container shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1">
                <h2 className="font-semibold text-sm text-on-surface">
                  {mockMode
                    ? 'Developer Sandbox / Mock Mode Active'
                    : 'Official Meta Graph API Mode Active'}
                </h2>
                <p className="text-[13px] text-on-surface-variant">
                  {mockMode
                    ? 'Test manual & scheduled publishing safely without live Meta App review.'
                    : 'Live Meta Graph API v20.0 Reels container upload and publishing enabled.'}
                </p>
              </div>
            </div>

            <div className="flex-1 rounded-xl bg-surface-container-low border border-outline p-4 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-base text-on-surface">
                    Automatic Publishing Mode
                  </span>
                  <label className="inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPublishEnabled}
                      disabled={actionLoading}
                      onChange={(e) => handleToggleAutoPublish(e.target.checked)}
                      aria-label="Enable Automatic Publishing Mode"
                      className="sr-only peer"
                    />
                    <span className="relative w-11 h-6 rounded-full bg-surface-container-high peer-checked:bg-primary transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-on-primary after:transition-transform peer-checked:after:translate-x-5" />
                  </label>
                </div>

                <p className="text-[13px] text-on-surface-variant leading-relaxed">
                  By enabling automatic publishing, you explicitly authorize AI Video Studio to publish approved scheduled Reels to{' '}
                  <span className="text-on-surface font-medium">
                    {account ? `@${account.username}` : 'your connected Creator account'}
                  </span>{' '}
                  on your behalf.
                </p>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 rounded bg-background border-outline text-primary focus:ring-primary"
                  />
                  <span className="text-xs text-on-surface">
                    I confirm explicit consent for automated Instagram Reels publishing (opt-in required before enabling).
                  </span>
                </label>
              </div>

              <ul className="flex flex-col gap-2 pt-3 border-t border-outline">
                <li className="flex items-center gap-2 text-on-success-container">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-[13px] text-on-surface">
                    Only approved completed videos
                  </span>
                </li>
                <li className="flex items-center gap-2 text-on-success-container">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-[13px] text-on-surface">
                    Duplicate post guard enabled
                  </span>
                </li>
                <li className="flex items-center gap-2 text-on-success-container">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="text-[13px] text-on-surface">
                    Respects Meta API rate limits
                  </span>
                </li>
              </ul>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default Instagram;
