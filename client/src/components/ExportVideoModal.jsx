import React, { useState, useEffect } from 'react';
import {
  Film,
  X,
  Download,
  Smartphone,
  Monitor,
  Square,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Plus
} from 'lucide-react';
import videoService from '../services/videoService';

const formatDurationLabel = (secs = 0) => {
  const s = Math.max(0, Math.round(secs));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const ExportVideoModal = ({ isOpen, onClose, video, onExportComplete }) => {
  const [format, setFormat] = useState('mp4');
  const [resolution, setResolution] = useState('1080p');
  const [aspectRatio, setAspectRatio] = useState(video?.aspectRatio || '9:16');

  const [autoGenerateMeta, setAutoGenerateMeta] = useState(true);
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState([]);
  const [newTag, setNewTag] = useState('');
  const [generatingMeta, setGeneratingMeta] = useState(false);

  const [exportJob, setExportJob] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !video) return;
    setAspectRatio(video.aspectRatio || '9:16');
    setCaption(video.caption || video.narrationText || video.prompt || '');
    setHashtags(
      Array.isArray(video.hashtags) && video.hashtags.length > 0
        ? video.hashtags
        : ['#AIVideoStudio', '#InstagramReels']
    );
    setExportJob(null);
    setError('');
  }, [isOpen, video]);

  // Poll export job progress
  useEffect(() => {
    if (!exportJob?._id) return;
    if (!['queued', 'processing'].includes(exportJob.status)) return;

    const timer = setInterval(async () => {
      try {
        const res = await videoService.getGenerationJobStatus(exportJob._id);
        if (res.success && res.data?.job) {
          setExportJob(res.data.job);
          if (res.data.job.status === 'completed' && res.data.video && onExportComplete) {
            onExportComplete(res.data.video);
          }
        }
      } catch (err) {
        console.warn('Export poll error:', err.message);
      }
    }, 800);

    return () => clearInterval(timer);
  }, [exportJob?._id, exportJob?.status, onExportComplete]);

  if (!isOpen || !video) return null;

  const handleGenerateMetadata = async () => {
    setGeneratingMeta(true);
    setError('');
    try {
      const desc = video.narrationText || video.prompt || video.title;
      const [capRes, tagRes] = await Promise.all([
        videoService.generateCaption({ description: desc, language: video.language || 'English' }),
        videoService.generateHashtags({ topic: video.title || desc, language: video.language || 'English', count: 6 })
      ]);
      if (capRes.success && capRes.data?.caption) {
        setCaption(capRes.data.caption);
      }
      if (tagRes.success && Array.isArray(tagRes.data?.hashtags)) {
        setHashtags(tagRes.data.hashtags);
      }
    } catch (err) {
      setError(err.message || 'Unable to generate caption and hashtags.');
    } finally {
      setGeneratingMeta(false);
    }
  };

  const handleAddTag = (e) => {
    e.preventDefault();
    const cleaned = newTag.trim().replace(/^#+/, '');
    if (!cleaned) return;
    const formatted = `#${cleaned.replace(/\s+/g, '')}`;
    if (!hashtags.includes(formatted)) {
      setHashtags((prev) => [...prev, formatted]);
    }
    setNewTag('');
  };

  const handleRemoveTag = (tag) => {
    setHashtags((prev) => prev.filter((t) => t !== tag));
  };

  const handleExport = async () => {
    setSubmitting(true);
    setError('');
    try {
      let finalCaption = caption;
      let finalTags = hashtags;

      if (autoGenerateMeta && !caption.trim()) {
        await handleGenerateMetadata();
      }

      const res = await videoService.exportVideo(video._id, {
        format,
        resolution,
        aspectRatio,
        caption: finalCaption,
        hashtags: finalTags
      });

      if (res.success && res.data?.jobId) {
        setExportJob({
          _id: res.data.jobId,
          status: res.data.status || 'queued',
          progress: res.data.progress || 10,
          statusMessage: `Encoding ${format.toUpperCase()} (${resolution}) via FFmpeg...`
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to start video export.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = () => {
    if (!video?.videoUrl) return;
    const link = document.createElement('a');
    link.href = video.videoUrl;
    link.download = `${(video.title || 'exported-video').replace(/[^a-z0-9]/gi, '_')}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-surface border border-outline flex flex-col overflow-hidden shadow-2xl max-h-[92vh]"
      >
        {/* Modal Header */}
        <header className="px-6 py-5 border-b border-outline flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <h2 id="export-modal-title" className="font-headline text-xl text-on-surface">
                Export Edited Video
              </h2>
              <span className="text-[13px] text-on-surface-variant tabular-nums">
                AI Video Studio &bull; {video.title} ({formatDurationLabel(video.duration)})
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline transition-colors"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </header>

        {/* Form Body */}
        <div className="p-6 flex flex-col gap-5 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-error-container border border-error/40 px-3.5 py-2.5 flex items-center gap-2.5 text-on-error-container text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Export Format Pill Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">Export Format</span>
            <div role="radiogroup" aria-label="Export Format" className="flex flex-wrap items-center gap-2">
              {[
                { id: 'mp4', label: 'MP4 (H.264 — Instagram Ready)' },
                { id: 'webm', label: 'WebM (VP9)' }
              ].map((opt) => {
                const active = format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFormat(opt.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-background border border-outline text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution + Target Aspect Ratio */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">Resolution</span>
              <div
                role="radiogroup"
                aria-label="Resolution"
                className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline"
              >
                {[
                  { id: '720p', label: '720p Fast' },
                  { id: '1080p', label: '1080p Full HD' }
                ].map((opt) => {
                  const active = resolution === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setResolution(opt.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">Target Aspect Ratio</span>
              <div role="radiogroup" aria-label="Target Aspect Ratio" className="grid grid-cols-3 gap-2">
                {[
                  { id: '9:16', label: '9:16 Reels', icon: Smartphone },
                  { id: '16:9', label: '16:9', icon: Monitor },
                  { id: '1:1', label: '1:1', icon: Square }
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = aspectRatio === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setAspectRatio(opt.id)}
                      className={`rounded-lg px-2 py-2 flex flex-col items-center justify-center gap-1 border transition-colors ${
                        active
                          ? 'bg-surface-container-low border-primary text-on-surface'
                          : 'bg-background border-outline hover:border-outline-variant text-on-surface-variant'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-on-primary-container' : ''}`} />
                      <span className="text-[11px] font-semibold tabular-nums">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Auto-Generate Publishing Metadata Card */}
          <section className="rounded-xl bg-surface-container-low border border-outline p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateMeta}
                  onChange={(e) => setAutoGenerateMeta(e.target.checked)}
                  className="rounded bg-background border-outline-variant text-primary focus:ring-primary"
                />
                <span className="text-sm font-semibold text-on-surface">
                  Generate AI Caption &amp; Hashtags via Gemini
                </span>
              </label>

              <button
                type="button"
                onClick={handleGenerateMetadata}
                disabled={generatingMeta}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-primary-container hover:text-on-surface transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generatingMeta ? 'Generating...' : 'Auto-Fill with AI'}</span>
              </button>
            </div>

            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write or generate your Instagram caption..."
              className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[13px] px-3 py-2 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              {hashtags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold"
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove ${tag}`}
                    className="hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="+ hashtag"
                  className="w-24 rounded-full bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[11px] px-2.5 py-0.5 focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Add hashtag"
                  className="w-5 h-5 rounded-full bg-surface-container-high hover:bg-primary text-on-surface flex items-center justify-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </form>
            </div>
          </section>

          {/* Export Progress Strip */}
          {exportJob && (
            <div className="rounded-xl bg-surface-container-low border border-outline p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-on-surface flex items-center gap-1.5">
                  {exportJob.status === 'completed' && (
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  )}
                  <span>{exportJob.errorMessage || exportJob.statusMessage}</span>
                </span>
                <span className="text-xs font-semibold text-on-surface tabular-nums">
                  {exportJob.progress}%
                </span>
              </div>
              <div
                className="w-full h-2 rounded-full bg-background border border-outline overflow-hidden"
                role="progressbar"
                aria-valuenow={exportJob.progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    exportJob.status === 'completed'
                      ? 'bg-success'
                      : exportJob.status === 'failed'
                      ? 'bg-error'
                      : 'bg-primary'
                  }`}
                  style={{ width: `${exportJob.progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <footer className="px-6 py-4 bg-surface-container-low border-t border-outline flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-surface hover:bg-surface-container-high border border-outline text-on-surface text-sm font-semibold transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-surface hover:bg-surface-container-high border border-outline text-on-surface text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download {format.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={submitting || ['queued', 'processing'].includes(exportJob?.status)}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <span>
                {submitting || ['queued', 'processing'].includes(exportJob?.status)
                  ? 'Exporting...'
                  : 'Export & Save Video'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default ExportVideoModal;
