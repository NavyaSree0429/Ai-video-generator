import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Play,
  Pause,
  Heart,
  MessageCircle,
  Send,
  CheckCircle2,
  Sparkles,
  Languages,
  Hash,
  ShieldCheck,
  CalendarClock,
  AlertCircle,
  Loader2,
  X
} from 'lucide-react';
import videoService from '../services/videoService';
import instagramService from '../services/instagramService';

const DEFAULT_TAGS = ['#AIReels', '#ContentCreator', '#InstagramReels'];

const Publishing = () => {
  const [searchParams] = useSearchParams();
  const initialVideoId = searchParams.get('videoId') || '';

  const [videos, setVideos] = useState([]);
  const [selectedVideoId, setSelectedVideoId] = useState(initialVideoId);
  const [accountStatus, setAccountStatus] = useState({
    connected: false,
    account: null,
    autoPublishEnabled: false,
    mockMode: true
  });

  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState(DEFAULT_TAGS);
  const [tagInput, setTagInput] = useState('');
  const [publishMode, setPublishMode] = useState('schedule'); // 'now' | 'schedule'

  // Default schedule 1 hour from now
  const nowPlusHour = new Date(Date.now() + 60 * 60 * 1000);
  const [scheduleDate, setScheduleDate] = useState(nowPlusHour.toISOString().slice(0, 10));
  const [scheduleTime, setScheduleTime] = useState(nowPlusHour.toTimeString().slice(0, 5));
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [aiBusy, setAiBusy] = useState(null); // 'caption' | 'translate' | 'hashtags'
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const videoRef = useRef(null);

  const selectedVideo = videos.find((v) => v._id === selectedVideoId) || videos[0] || null;

  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);
      const [videosRes, igRes] = await Promise.allSettled([
        videoService.getVideos({ status: 'completed', limit: 50 }),
        instagramService.getStatus()
      ]);

      if (videosRes.status === 'fulfilled' && videosRes.value?.success) {
        const items = videosRes.value.data?.items || [];
        setVideos(items);
        if (items.length > 0) {
          const matched = items.find((v) => v._id === initialVideoId) || items[0];
          setSelectedVideoId(matched._id);
          setCaption(
            matched.caption ||
              matched.prompt ||
              `${matched.title} — Created in AI Video Studio.`
          );
          if (Array.isArray(matched.hashtags) && matched.hashtags.length > 0) {
            setHashtags(
              matched.hashtags.map((t) => (t.startsWith('#') ? t : `#${t}`))
            );
          }
        }
      }

      if (igRes.status === 'fulfilled' && igRes.value?.success) {
        setAccountStatus(igRes.value.data);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load publishing workspace.' });
    } finally {
      setLoading(false);
    }
  }, [initialVideoId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleSelectVideo = (nextId) => {
    setSelectedVideoId(nextId);
    setIsPlaying(false);
    const chosen = videos.find((v) => v._id === nextId);
    if (chosen) {
      setCaption(
        chosen.caption || chosen.prompt || `${chosen.title} — Created in AI Video Studio.`
      );
      if (Array.isArray(chosen.hashtags) && chosen.hashtags.length > 0) {
        setHashtags(chosen.hashtags.map((t) => (t.startsWith('#') ? t : `#${t}`)));
      }
    }
  };

  const handleTogglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleGenerateCaption = async () => {
    if (!selectedVideo) return;
    try {
      setAiBusy('caption');
      setFeedback(null);
      const res = await videoService.generateCaption({
        topic: selectedVideo.prompt || selectedVideo.title,
        language: selectedVideo.language || 'English',
        tone: 'inspiring'
      });
      if (res?.success && res.data?.caption) {
        setCaption(res.data.caption.slice(0, 2200));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to generate AI caption.' });
    } finally {
      setAiBusy(null);
    }
  };

  const handleTranslateCaption = async () => {
    if (!caption.trim()) return;
    try {
      setAiBusy('translate');
      setFeedback(null);
      const hasTeluguScript = /[\u0C00-\u0C7F]/.test(caption);
      const targetLanguage = hasTeluguScript ? 'English' : 'Telugu';
      const res = await videoService.translateText({
        text: caption,
        targetLanguage
      });
      if (res?.success && res.data?.translatedText) {
        setCaption(res.data.translatedText.slice(0, 2200));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to translate caption.' });
    } finally {
      setAiBusy(null);
    }
  };

  const handleSuggestHashtags = async () => {
    if (!selectedVideo) return;
    try {
      setAiBusy('hashtags');
      setFeedback(null);
      const res = await videoService.generateHashtags({
        topic: selectedVideo.prompt || selectedVideo.title,
        language: selectedVideo.language || 'English',
        count: 6
      });
      if (res?.success && Array.isArray(res.data?.hashtags)) {
        const merged = Array.from(
          new Set([
            ...hashtags,
            ...res.data.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`))
          ])
        );
        setHashtags(merged.slice(0, 15));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to suggest hashtags.' });
    } finally {
      setAiBusy(null);
    }
  };

  const handleAddTagKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      let clean = tagInput.trim().replace(/\s+/g, '');
      if (!clean) return;
      if (!clean.startsWith('#')) clean = `#${clean}`;
      if (!hashtags.includes(clean)) {
        setHashtags([...hashtags, clean]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove) => {
    setHashtags(hashtags.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async () => {
    if (!selectedVideo) {
      setFeedback({ type: 'error', text: 'Please generate or select a completed video first.' });
      return;
    }
    if (!accountStatus.connected) {
      setFeedback({
        type: 'error',
        text: 'Please connect your Instagram Creator account in the Instagram tab before publishing.'
      });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);

      if (publishMode === 'now') {
        const res = await instagramService.publishNow({
          videoId: selectedVideo._id,
          caption,
          hashtags,
          publishType: 'manual'
        });

        const jobId = res?.data?.publishJobId;
        setFeedback({
          type: 'success',
          text: `Publish job queued (${jobId}). Uploading Reel to Instagram...`
        });

        // Poll briefly so user sees final IG Media ID
        if (jobId) {
          setTimeout(async () => {
            try {
              const check = await instagramService.getPublishJob(jobId);
              const job = check?.data?.job;
              if (job?.status === 'published') {
                setFeedback({
                  type: 'success',
                  text: `Published to Instagram! Media ID: ${job.instagramMediaId}`
                });
              } else if (job?.status === 'failed') {
                setFeedback({
                  type: 'error',
                  text: job.errorMessage || 'Instagram publish failed.'
                });
              }
            } catch (_) {
              // ignore transient poll errors
            }
          }, 600);
        }
      } else {
        const scheduledIso = new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString();
        const res = await instagramService.schedulePost({
          videoId: selectedVideo._id,
          caption,
          hashtags,
          scheduledAt: scheduledIso,
          timezone
        });
        setFeedback({
          type: 'success',
          text: `Reel scheduled for ${scheduleDate} at ${scheduleTime} (${timezone}). Job ID: ${res?.data?.publishJobId}`
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Publishing request failed.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.3px] text-on-background">
            Publish &amp; Schedule
          </h1>
          <p className="text-sm text-on-surface-variant">
            Review your Reel, generate Telugu or English captions, and publish or schedule to Instagram
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {accountStatus.connected && accountStatus.account ? (
            <span
              role="status"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold"
            >
              <span className="w-2 h-2 rounded-full bg-success shrink-0" />
              <span>@{accountStatus.account.username} • Connected</span>
            </span>
          ) : (
            <Link
              to="/instagram"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-warning-container text-on-warning-container text-xs font-semibold hover:opacity-90"
            >
              <span className="w-2 h-2 rounded-full bg-warning shrink-0" />
              <span>Connect Instagram Account →</span>
            </Link>
          )}

          <select
            value={selectedVideo?._id || ''}
            onChange={(e) => handleSelectVideo(e.target.value)}
            disabled={loading || videos.length === 0}
            aria-label="Select Video"
            className="rounded-lg bg-surface border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none tabular-nums"
          >
            {videos.length === 0 ? (
              <option value="">No completed videos available</option>
            ) : (
              videos.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.title} ({v.aspectRatio || '9:16'} • {v.duration || 15}s)
                </option>
              ))
            )}
          </select>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-success-container/60 border-success/40 text-on-success-container'
              : 'bg-error-container/60 border-error/40 text-on-error-container'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          {feedback.type === 'success' && (
            <Link to="/history" className="text-xs font-semibold underline shrink-0">
              View History →
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-surface border border-outline p-12 flex items-center justify-center gap-3 text-on-surface-variant">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="text-sm">Loading Reels preview &amp; publishing options...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (5 cols): Reels Preview Card */}
          <section className="lg:col-span-5 rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-base text-on-surface">Instagram Reels Preview</h2>
              <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                {selectedVideo?.aspectRatio || '9:16'} Vertical
              </span>
            </header>

            <div className="w-[224px] aspect-[9/16] mx-auto rounded-xl bg-background border border-outline relative flex items-center justify-center overflow-hidden">
              {selectedVideo?.videoUrl ? (
                <video
                  ref={videoRef}
                  src={selectedVideo.videoUrl}
                  poster={selectedVideo.thumbnailUrl || undefined}
                  loop
                  playsInline
                  onEnded={() => setIsPlaying(false)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-b from-primary-container/20 via-background to-background" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!selectedVideo?.videoUrl}
                aria-label={isPlaying ? 'Pause Reel preview' : 'Play Reel preview'}
                className="relative z-10 w-12 h-12 rounded-full bg-surface-container-high/90 hover:bg-primary text-on-surface hover:text-on-primary border border-outline flex items-center justify-center transition-colors disabled:opacity-40"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>

              <div
                aria-hidden="true"
                className="absolute right-2.5 bottom-14 z-10 flex flex-col items-center gap-3 text-white/90"
              >
                <Heart className="w-5 h-5" />
                <MessageCircle className="w-5 h-5" />
                <Send className="w-5 h-5" />
              </div>

              <div className="absolute left-3 right-10 bottom-3 z-10 flex flex-col gap-0.5">
                <span className="font-semibold text-[11px] text-white">
                  @{accountStatus.account?.username || 'instagram_creator'}
                </span>
                <span className="text-xs text-white/80 truncate">
                  {caption || selectedVideo?.title || 'Reel caption preview...'}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-surface-container-low border border-outline p-3.5 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-on-success-container">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-medium tabular-nums">
                  {selectedVideo?.aspectRatio || '9:16'} Vertical Format • Ready
                </span>
              </div>
              <div className="flex items-center gap-2 text-on-success-container">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-medium">MP4 H.264 + AAC • Validated</span>
              </div>
              <div
                className={`flex items-center gap-2 ${
                  accountStatus.connected ? 'text-on-success-container' : 'text-on-warning-container'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-medium">
                  {accountStatus.connected
                    ? `Account Eligible • ${accountStatus.account?.accountType || 'CREATOR'}`
                    : 'Account Not Connected • Link in Instagram Tab'}
                </span>
              </div>
            </div>
          </section>

          {/* Right Column (7 cols): Caption, Hashtags & Schedule Card */}
          <section className="lg:col-span-7 rounded-xl bg-surface border border-outline p-6 flex flex-col gap-5">
            {/* AI Caption Section */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="post-caption" className="text-xs font-semibold text-on-surface">
                  Post Caption
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedVideo || aiBusy === 'caption'}
                    onClick={handleGenerateCaption}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container-high hover:bg-primary text-on-primary-container hover:text-on-primary text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    {aiBusy === 'caption' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Generate Caption (Gemini)</span>
                  </button>
                  <button
                    type="button"
                    disabled={!caption.trim() || aiBusy === 'translate'}
                    onClick={handleTranslateCaption}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-container-high hover:bg-outline-variant text-on-surface text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    {aiBusy === 'translate' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Languages className="w-3.5 h-3.5" />
                    )}
                    <span>Translate Telugu ↔ English</span>
                  </button>
                </div>
              </div>

              <textarea
                id="post-caption"
                rows={4}
                maxLength={2200}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a compelling Telugu or English Reel caption..."
                className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm px-3.5 py-2.5 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />

              <div className="flex justify-end">
                <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                  {caption.length.toLocaleString()} / 2,200
                </span>
              </div>
            </div>

            {/* Hashtags Editor */}
            <div className="flex flex-col gap-2.5 pt-3 border-t border-outline">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-on-surface">Hashtags</span>
                <button
                  type="button"
                  disabled={!selectedVideo || aiBusy === 'hashtags'}
                  onClick={handleSuggestHashtags}
                  className="inline-flex items-center gap-1 text-on-primary-container hover:text-on-surface text-[11px] font-semibold transition-colors disabled:opacity-50"
                >
                  {aiBusy === 'hashtags' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Hash className="w-3.5 h-3.5" />
                  )}
                  <span>Suggest Hashtags</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container text-[11px] font-medium"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      aria-label={`Remove ${tag}`}
                      className="hover:text-on-surface"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTagKeyDown}
                  placeholder="+ Add hashtag"
                  className="w-32 rounded-full bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[11px] font-medium px-3 py-1 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Publishing Mode Tabs */}
            <div className="flex flex-col gap-3 pt-3 border-t border-outline">
              <div
                role="tablist"
                aria-label="Publishing Mode"
                className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={publishMode === 'now'}
                  onClick={() => setPublishMode('now')}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                    publishMode === 'now'
                      ? 'bg-primary text-on-primary'
                      : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Publish Now (Manual)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={publishMode === 'schedule'}
                  onClick={() => setPublishMode('schedule')}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                    publishMode === 'schedule'
                      ? 'bg-primary text-on-primary'
                      : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Schedule Post
                </button>
              </div>

              {publishMode === 'schedule' && (
                <div className="rounded-xl bg-surface-container-low border border-outline p-4 flex flex-col gap-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-on-surface-variant">Date</span>
                      <input
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="w-full rounded-lg bg-background border border-outline text-on-surface text-[13px] px-3 py-2 tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-on-surface-variant">Time</span>
                      <input
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        className="w-full rounded-lg bg-background border border-outline text-on-surface text-[13px] px-3 py-2 tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-on-surface-variant">
                        Timezone
                      </span>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="w-full rounded-lg bg-background border border-outline text-on-surface text-[13px] px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                      >
                        <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                        <option value="UTC">UTC</option>
                        <option value="America/New_York">America/New_York (EST)</option>
                        <option value="Europe/London">Europe/London (GMT)</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center gap-2 text-on-surface-variant">
                    <ShieldCheck className="w-4 h-4 text-on-success-container shrink-0" />
                    <span className="text-xs">
                      Duplicate-submission protection active: idempotency guard prevents double-posting.
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              disabled={submitting || !selectedVideo}
              onClick={handleSubmit}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-primary to-primary-hover hover:opacity-95 text-on-primary text-sm font-semibold transition-all disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : publishMode === 'now' ? (
                <Send className="w-4 h-4" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
              <span>
                {publishMode === 'now' ? 'Publish to Instagram Now' : 'Schedule Instagram Reel'}
              </span>
            </button>
          </section>
        </div>
      )}
    </div>
  );
};

export default Publishing;
