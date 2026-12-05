import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  UploadCloud,
  Smartphone,
  Monitor,
  Square,
  ShieldCheck,
  Play,
  Film,
  Send,
  X,
  RefreshCw,
  AlertCircle,
  ListChecks,
  Plus
} from 'lucide-react';
import projectService from '../services/projectService';
import videoService from '../services/videoService';
import ProjectModal from '../components/ProjectModal';

const getStatusPillClass = (status) => {
  switch (status) {
    case 'completed':
      return 'bg-success-container text-on-success-container';
    case 'failed':
    case 'cancelled':
      return 'bg-error-container text-on-error-container';
    case 'paused':
      return 'bg-warning-container text-on-warning-container';
    default:
      return 'bg-primary-container text-on-primary-container';
  }
};

const VideoStudio = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get('projectId') || '');
  const [onlineProvidersCount, setOnlineProvidersCount] = useState(4);

  const [mode, setMode] = useState('text-to-video'); // 'text-to-video' | 'image-to-video' | 'long-video'
  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState('Telugu');
  const [duration, setDuration] = useState(30);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [voiceoverEnabled, setVoiceoverEnabled] = useState(true);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);

  const [uploadedMedia, setUploadedMedia] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [generatingScript, setGeneratingScript] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [activeJob, setActiveJob] = useState(null);
  const [previewVideo, setPreviewVideo] = useState(null);

  const [quickProjectModalOpen, setQuickProjectModalOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);

  // Load projects, provider status, and optional ?videoId= / ?jobId=
  useEffect(() => {
    const initStudio = async () => {
      try {
        const [projRes, provRes] = await Promise.allSettled([
          projectService.getProjects({ page: 1, limit: 50 }),
          videoService.getProvidersStatus()
        ]);

        if (projRes.status === 'fulfilled' && projRes.value?.success) {
          const list = projRes.value.data?.items || [];
          setProjects(list);
          const urlProjectId = searchParams.get('projectId');
          if (urlProjectId && list.some((p) => p._id === urlProjectId)) {
            setSelectedProjectId(urlProjectId);
            const matched = list.find((p) => p._id === urlProjectId);
            if (matched?.language) setLanguage(matched.language);
            if (matched?.projectType) setMode(matched.projectType);
          } else if (list.length > 0 && !selectedProjectId) {
            setSelectedProjectId(list[0]._id);
            if (list[0].language) setLanguage(list[0].language);
          }
        }

        if (provRes.status === 'fulfilled' && provRes.value?.success) {
          setOnlineProvidersCount(provRes.value.data?.onlineCount ?? 4);
        }

        const urlVideoId = searchParams.get('videoId');
        const urlJobId = searchParams.get('jobId');
        if (urlJobId) {
          const jobRes = await videoService.getGenerationJobStatus(urlJobId);
          if (jobRes.success && jobRes.data?.job) {
            setActiveJob(jobRes.data.job);
            if (jobRes.data.video) setPreviewVideo(jobRes.data.video);
          }
        } else if (urlVideoId) {
          const vidRes = await videoService.getVideoById(urlVideoId);
          if (vidRes.success && vidRes.data?.video) {
            setPreviewVideo(vidRes.data.video);
          }
        }
      } catch (err) {
        console.warn('Studio init warning:', err.message);
      }
    };

    initStudio();
  }, [searchParams]);

  // Poll active generation job until terminal state
  useEffect(() => {
    if (!activeJob?._id) return;
    if (!['queued', 'processing', 'pending'].includes(activeJob.status)) return;

    const timer = setInterval(async () => {
      try {
        const res = await videoService.getGenerationJobStatus(activeJob._id);
        if (res.success && res.data?.job) {
          setActiveJob(res.data.job);
          if (res.data.video) {
            setPreviewVideo(res.data.video);
          }
        }
      } catch (err) {
        console.warn('Job polling error:', err.message);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeJob?._id, activeJob?.status]);

  const handleCreateQuickProject = async (payload) => {
    setCreatingProject(true);
    try {
      const res = await projectService.createProject(payload);
      if (res.success && res.data?.project) {
        const created = res.data.project;
        setProjects((prev) => [created, ...prev]);
        setSelectedProjectId(created._id);
        setLanguage(created.language);
        setMode(created.projectType);
        setQuickProjectModalOpen(false);
      }
    } finally {
      setCreatingProject(false);
    }
  };

  const handleGeminiScript = async () => {
    setError('');
    setGeneratingScript(true);
    try {
      const topic = prompt.trim() || projects.find((p) => p._id === selectedProjectId)?.title || 'Lord Shiva meditating in the Himalayas';
      const res = await videoService.generateScript({
        topic,
        language,
        duration,
        style: 'cinematic'
      });
      if (res.success && res.data?.script) {
        setPrompt(res.data.script.slice(0, 500));
      }
    } catch (err) {
      setError(err.message || 'Unable to generate script.');
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    setError('');
    setUploadingImage(true);
    try {
      const res = await videoService.uploadImage(file, selectedProjectId);
      if (res.success && res.data) {
        setUploadedMedia(res.data);
      }
    } catch (err) {
      setError(err.message || 'Failed to upload reference image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveImage = async () => {
    if (uploadedMedia?.mediaId) {
      try {
        await videoService.deleteMedia(uploadedMedia.mediaId);
      } catch {
        // ignore cleanup failure
      }
    }
    setUploadedMedia(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerateVideo = async () => {
    setError('');

    let targetProjectId = selectedProjectId;
    if (!targetProjectId) {
      setError('Please create or select a project before generating a video.');
      setQuickProjectModalOpen(true);
      return;
    }

    if (mode !== 'image-to-video' && !prompt.trim()) {
      setError('Please enter a video prompt or use Gemini to draft one.');
      return;
    }

    if (mode === 'image-to-video' && !uploadedMedia?.mediaId) {
      setError('Please upload a reference image for Image-to-Video generation.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedProject = projects.find((p) => p._id === targetProjectId);
      const basePayload = {
        projectId: targetProjectId,
        title: selectedProject?.title || prompt.slice(0, 48) || 'AI Video',
        prompt: prompt.trim() || 'Animate uploaded image with smooth cinematic camera motion',
        language,
        duration,
        aspectRatio,
        voiceoverEnabled,
        captionsEnabled
      };

      let res;
      if (mode === 'image-to-video') {
        res = await videoService.generateImageToVideo({
          ...basePayload,
          mediaId: uploadedMedia.mediaId
        });
      } else if (mode === 'long-video') {
        res = await videoService.generateLongVideo({
          ...basePayload,
          duration: Math.max(duration, 120)
        });
      } else {
        res = await videoService.generateTextToVideo(basePayload);
      }

      if (res.success && res.data?.job) {
        setActiveJob(res.data.job);
      }
    } catch (err) {
      setError(err.message || 'Failed to start video generation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async () => {
    if (!activeJob?._id) return;
    try {
      const res = await videoService.cancelGenerationJob(activeJob._id);
      if (res.success && res.data?.job) {
        setActiveJob(res.data.job);
      }
    } catch (err) {
      setError(err.message || 'Unable to cancel job.');
    }
  };

  const handleRetryJob = async () => {
    if (!activeJob?._id) return;
    try {
      const res = await videoService.retryGenerationJob(activeJob._id);
      if (res.success && res.data?.job) {
        setActiveJob(res.data.job);
      }
    } catch (err) {
      setError(err.message || 'Unable to retry job.');
    }
  };

  const handleDurationSelect = (val) => {
    if (val === 'scene') {
      setMode('long-video');
      setDuration(120);
    } else {
      if (mode === 'long-video') setMode('text-to-video');
      setDuration(val);
    }
  };

  const previewAspectClass =
    aspectRatio === '16:9'
      ? 'w-full aspect-video'
      : aspectRatio === '1:1'
      ? 'w-[260px] aspect-square'
      : 'w-[214px] aspect-[9/16]';

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-tight text-on-background">
            AI Video Studio
          </h1>
          <p className="text-sm text-on-surface-variant">
            Generate short Reels and multi-scene videos using strictly free cloud AI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {projects.length > 0 ? (
            <label className="flex items-center">
              <span className="sr-only">Active Project</span>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="rounded-lg bg-surface border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    Project: {p.title}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <button
              type="button"
              onClick={() => setQuickProjectModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary border border-outline text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Project</span>
            </button>
          )}

          <Link
            to="/queue"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-success-container text-on-success-container text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <span className="w-2 h-2 rounded-full bg-success shrink-0" />
            <span className="tabular-nums">Free Providers: {onlineProvidersCount} Online</span>
          </Link>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container border border-error/40 px-4 py-3 flex items-center gap-3 text-on-error-container text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Generation Controls Card */}
        <section className="lg:col-span-7 rounded-xl bg-surface border border-outline p-6 flex flex-col gap-5">
          {/* 3 Mode Tabs */}
          <div
            role="tablist"
            aria-label="Generation mode"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-background border border-outline w-full"
          >
            {[
              { id: 'text-to-video', label: 'Text-to-Video' },
              { id: 'image-to-video', label: 'Image-to-Video' },
              { id: 'long-video', label: 'Long Video (Multi-Scene)' }
            ].map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(tab.id);
                    if (tab.id === 'long-video' && duration < 60) setDuration(120);
                    if (tab.id !== 'long-video' && duration > 60) setDuration(30);
                  }}
                  className={`flex-1 min-w-[120px] px-3 py-2 rounded-md text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Prompt Input */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="video-prompt" className="text-xs font-semibold text-on-surface">
                Video Prompt
              </label>
              <button
                type="button"
                onClick={handleGeminiScript}
                disabled={generatingScript}
                className="inline-flex items-center gap-1.5 text-on-primary-container hover:text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generatingScript ? 'Drafting Script...' : 'Generate Script with Gemini'}</span>
              </button>
            </div>
            <textarea
              id="video-prompt"
              rows={4}
              maxLength={500}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Create a cinematic video showing Lord Shiva meditating in the Himalayas..."
              className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm px-3.5 py-2.5 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
            <div className="flex justify-end">
              <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                {prompt.length} / 500
              </span>
            </div>
          </div>

          {/* Reference Image Upload Dropzone */}
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
            {uploadedMedia ? (
              <div className="rounded-xl border border-primary/40 bg-background px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={uploadedMedia.storageReference}
                    alt={uploadedMedia.fileName}
                    className="w-12 h-12 rounded-lg object-cover border border-outline shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {uploadedMedia.fileName}
                    </p>
                    <p className="text-[11px] text-success">Uploaded &amp; ready for animation</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  aria-label="Remove uploaded image"
                  className="p-1.5 rounded-lg bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-on-error-container transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileUpload(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-xl border border-dashed px-4 py-3.5 flex items-center justify-center gap-3 cursor-pointer transition-colors ${
                  mode === 'image-to-video'
                    ? 'border-primary bg-primary/5 hover:bg-primary/10'
                    : 'border-outline-variant bg-background hover:border-primary'
                }`}
              >
                <UploadCloud className="w-5 h-5 text-on-surface-variant" />
                <span className="text-[13px] text-on-surface-variant">
                  {uploadingImage
                    ? 'Uploading image...'
                    : 'Drag & drop reference image or browse (PNG/JPG)'}
                </span>
              </div>
            )}
          </div>

          {/* Configuration Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Language Toggle */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">Language</span>
              <div
                role="radiogroup"
                aria-label="Language"
                className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline"
              >
                {['English', 'Telugu'].map((lang) => {
                  const active = language === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setLanguage(lang)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'bg-transparent text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Pill Selector */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">Duration</span>
              <div role="radiogroup" aria-label="Duration" className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '15s', val: 15 },
                  { label: '30s', val: 30 },
                  { label: '60s', val: 60 },
                  { label: 'Scene-by-Scene', val: 'scene' }
                ].map((opt) => {
                  const active =
                    opt.val === 'scene'
                      ? mode === 'long-video'
                      : mode !== 'long-video' && duration === opt.val;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => handleDurationSelect(opt.val)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors ${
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
          </div>

          {/* Aspect Ratio Cards */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">Aspect Ratio</span>
            <div role="radiogroup" aria-label="Aspect Ratio" className="grid grid-cols-3 gap-3">
              {[
                { id: '9:16', label: '9:16 Reels', icon: Smartphone },
                { id: '16:9', label: '16:9 Wide', icon: Monitor },
                { id: '1:1', label: '1:1 Square', icon: Square }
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
                    className={`rounded-lg px-3 py-2.5 flex items-center gap-2.5 text-left border transition-colors ${
                      active
                        ? 'bg-surface-container-low border-primary'
                        : 'bg-background border-outline hover:border-outline-variant'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] ${
                        active ? 'text-on-primary-container' : 'text-on-surface-variant'
                      }`}
                    />
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        active ? 'text-on-surface' : 'text-on-surface-variant'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles: AI Voiceover & Auto Subtitles */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="rounded-lg bg-background border border-outline px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-semibold text-on-surface">AI Voiceover (Edge-TTS)</span>
              <input
                type="checkbox"
                checked={voiceoverEnabled}
                onChange={(e) => setVoiceoverEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <span className="relative w-10 h-5 rounded-full bg-surface-container-high peer-checked:bg-primary transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-on-primary after:transition-transform peer-checked:after:translate-x-5" />
            </label>

            <label className="rounded-lg bg-background border border-outline px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-semibold text-on-surface">Auto Subtitles</span>
              <input
                type="checkbox"
                checked={captionsEnabled}
                onChange={(e) => setCaptionsEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <span className="relative w-10 h-5 rounded-full bg-surface-container-high peer-checked:bg-primary transition-colors after:content-[''] after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-on-primary after:transition-transform peer-checked:after:translate-x-5" />
            </label>
          </div>

          {/* Zero-Charge Guard Strip */}
          <div className="rounded-lg bg-surface-container-low border border-outline px-3.5 py-2.5 flex items-center gap-2.5">
            <ShieldCheck className="w-[18px] h-[18px] text-on-success-container shrink-0" />
            <span className="text-[13px] text-on-surface-variant">
              Primary: Pollinations.ai &bull; Fallback: Hugging Face &bull; Paid fallback disabled
            </span>
          </div>

          {/* Primary CTA Button */}
          <button
            type="button"
            onClick={handleGenerateVideo}
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors shadow-lg shadow-primary/20 disabled:opacity-50"
          >
            <Sparkles className="w-5 h-5" />
            <span>{submitting ? 'Queueing Generation...' : 'Generate Video (Free Tier)'}</span>
          </button>
        </section>

        {/* Right Column: Live Preview & Job Monitor */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Video Preview Stage Card */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-on-surface">Video Preview</h2>
              <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                {aspectRatio} Stage
              </span>
            </header>

            <div
              className={`${previewAspectClass} mx-auto rounded-xl bg-background border border-outline relative flex items-center justify-center overflow-hidden`}
            >
              {previewVideo?.videoUrl ? (
                <video
                  key={previewVideo.videoUrl}
                  src={previewVideo.videoUrl}
                  poster={previewVideo.thumbnailUrl || undefined}
                  controls
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-surface-container-high/90 text-on-surface border border-outline flex items-center justify-center">
                    <Play className="w-6 h-6 ml-0.5" />
                  </div>
                  <div className="absolute bottom-3 inset-x-3 flex justify-center">
                    <span className="px-2.5 py-1 rounded-full bg-surface/95 border border-outline text-[11px] font-medium text-on-surface tabular-nums">
                      {aspectRatio === '16:9' ? '1280×720' : aspectRatio === '1:1' ? '720×720' : '720×1280'} &bull; {duration}s &bull; {language}
                    </span>
                  </div>
                </>
              )}
            </div>

            {previewVideo && (
              <div className="space-y-2.5">
                <div className="text-center space-y-1">
                  <div className="text-xs text-on-surface-variant">
                    <span className="font-semibold text-on-surface">{previewVideo.title}</span> &bull; Rendered via {previewVideo.providerUsed}
                    {previewVideo.voiceoverEnabled ? ` • ${previewVideo.language} Voiceover` : ' • Silent'}
                  </div>
                  {previewVideo.narrationText && (
                    <p className="text-[11px] text-on-surface-variant italic px-2 line-clamp-2" title={previewVideo.narrationText}>
                      &ldquo;{previewVideo.narrationText}&rdquo;
                    </p>
                  )}
                </div>

                {Array.isArray(previewVideo.scenes) && previewVideo.scenes.length > 0 && (
                  <div className="rounded-lg bg-background border border-outline p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface-variant">
                      <span>Scene-by-Scene Breakdown</span>
                      <span>{previewVideo.scenes.length} Scenes</span>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {previewVideo.scenes.map((scene) => (
                        <div
                          key={scene.sceneNumber}
                          className="rounded bg-surface-container-low border border-outline px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-on-surface truncate">
                            <span className="font-semibold text-on-primary-container">S{scene.sceneNumber}:</span>{' '}
                            {scene.narration || scene.prompt}
                          </span>
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant tabular-nums">
                            {scene.motionType?.replace('_', ' ') || 'zoom'} &bull; {scene.duration}s
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={!previewVideo}
                onClick={() => navigate(`/editor?videoId=${previewVideo?._id}`)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant text-on-surface border border-outline text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Film className="w-4 h-4" />
                <span>Open in Video Editor</span>
              </button>

              <button
                type="button"
                disabled={!previewVideo}
                onClick={() => navigate(`/publishing?videoId=${previewVideo?._id}`)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary border border-outline text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                <span>Publish / Schedule</span>
              </button>
            </div>
          </section>

          {/* Active Generation Job Progress Card */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-3.5">
            {activeJob ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-on-surface tabular-nums">
                      #JOB-{activeJob._id.slice(-4).toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${getStatusPillClass(
                        activeJob.status
                      )}`}
                    >
                      {activeJob.status}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-on-surface tabular-nums">
                    {activeJob.progress}%
                  </span>
                </div>

                <div
                  className="w-full h-2 rounded-full bg-background border border-outline overflow-hidden"
                  role="progressbar"
                  aria-valuenow={activeJob.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      activeJob.status === 'completed'
                        ? 'bg-success'
                        : activeJob.status === 'failed'
                        ? 'bg-error'
                        : 'bg-primary'
                    }`}
                    style={{ width: `${activeJob.progress}%` }}
                  />
                </div>

                <p className="text-[13px] text-on-surface-variant">
                  {activeJob.errorMessage || activeJob.statusMessage}
                </p>

                <div className="pt-2 border-t border-outline flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container text-[11px] font-medium">
                    {activeJob.providerName || 'Pollinations.ai'}
                  </span>

                  <div className="flex items-center gap-2">
                    {['queued', 'processing', 'pending'].includes(activeJob.status) && (
                      <button
                        type="button"
                        onClick={handleCancelJob}
                        className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-on-error-container border border-outline text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                    {['failed', 'paused', 'cancelled'].includes(activeJob.status) && (
                      <button
                        type="button"
                        onClick={handleRetryJob}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-primary text-on-surface-variant hover:text-on-primary border border-outline text-xs font-semibold transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                    <Link
                      to="/queue"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline text-xs font-semibold transition-colors"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>Queue</span>
                    </Link>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-on-surface">No Active Generation Job</p>
                  <p className="text-xs text-on-surface-variant">
                    Submit a prompt or image to track live free-tier rendering progress here.
                  </p>
                </div>
                <Link
                  to="/queue"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary border border-outline text-xs font-semibold transition-colors shrink-0"
                >
                  <ListChecks className="w-4 h-4" />
                  <span>View Queue</span>
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Quick Create Project Modal if none exists */}
      <ProjectModal
        isOpen={quickProjectModalOpen}
        onClose={() => setQuickProjectModalOpen(false)}
        onSubmit={handleCreateQuickProject}
        saving={creatingProject}
      />
    </div>
  );
};

export default VideoStudio;
