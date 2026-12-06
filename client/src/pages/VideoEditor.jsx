import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Download,
  Send,
  Play,
  Pause,
  Volume2,
  Undo2,
  Camera,
  Smartphone,
  Monitor,
  Square,
  AudioLines,
  AlertCircle,
  CheckCircle2,
  Upload,
  Wand2,
  Film,
  Layers
} from 'lucide-react';
import videoService from '../services/videoService';
import ExportVideoModal from '../components/ExportVideoModal';

const formatTime = (secs = 0) => {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const VideoEditor = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const audioInputRef = useRef(null);
  const subtitleInputRef = useRef(null);

  const [videos, setVideos] = useState([]);
  const [selectedVideoId, setSelectedVideoId] = useState(searchParams.get('videoId') || '');
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [volume, setVolume] = useState(85);

  // Inspector state
  const [activeTab, setActiveTab] = useState('trim'); // 'trim' | 'subtitles' | 'audio' | 'merge'
  const [processing, setProcessing] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [error, setError] = useState('');

  // Trim & Crop
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(15);
  const [cropRatio, setCropRatio] = useState('9:16');

  // Text Overlay & Subtitles
  const [overlayText, setOverlayText] = useState('');
  const [textPosition, setTextPosition] = useState('bottom');
  const [fontSize, setFontSize] = useState(32);
  const [subtitleLang, setSubtitleLang] = useState('English');
  const [subtitleText, setSubtitleText] = useState('');
  const [uploadedSubtitleMedia, setUploadedSubtitleMedia] = useState(null);
  const [burnSubtitles, setBurnSubtitles] = useState(true);

  // Audio
  const [audioType, setAudioType] = useState('background'); // 'background' | 'voiceover'
  const [uploadedAudioMedia, setUploadedAudioMedia] = useState(null);
  const [ttsNarrationText, setTtsNarrationText] = useState('');
  const [audioVolume, setAudioVolume] = useState(85);

  // Merge
  const [mergeVideoIds, setMergeVideoIds] = useState([]);

  // Export Modal
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const syncSelectedVideo = (videoObj) => {
    setSelectedVideo(videoObj);
    if (!videoObj) return;
    setSelectedVideoId(videoObj._id);
    setCropRatio(videoObj.aspectRatio || '9:16');
    setStartTime(0);
    setEndTime(Math.max(1, Math.round(videoObj.duration || 15)));
    setSubtitleLang(videoObj.language || 'English');
    setSubtitleText(videoObj.narrationText || '');
    setTtsNarrationText(videoObj.narrationText || '');
    setVideos((prev) => {
      const exists = prev.some((v) => v._id === videoObj._id);
      return exists ? prev.map((v) => (v._id === videoObj._id ? videoObj : v)) : [videoObj, ...prev];
    });
  };

  useEffect(() => {
    const loadVideos = async () => {
      setLoading(true);
      try {
        const res = await videoService.getVideos({ page: 1, limit: 50 });
        if (res.success && res.data?.items) {
          const list = res.data.items;
          setVideos(list);
          const urlId = searchParams.get('videoId');
          const initial = (urlId && list.find((v) => v._id === urlId)) || list[0] || null;
          if (initial) {
            syncSelectedVideo(initial);
            setMergeVideoIds([initial._id]);
          }
        }
      } catch (err) {
        setError(err.message || 'Unable to load generated videos.');
      } finally {
        setLoading(false);
      }
    };

    loadVideos();
  }, [searchParams]);

  const handleVideoChange = (e) => {
    const found = videos.find((v) => v._id === e.target.value);
    if (found) {
      setIsPlaying(false);
      setCurrentTime(0);
      syncSelectedVideo(found);
      setMergeVideoIds([found._id]);
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleVolumeChange = (val) => {
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val / 100;
    }
  };

  const seekTo = (sec) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec);
    setCurrentTime(el.currentTime);
  };

  const runEditAction = async (fn, successMsg) => {
    if (!selectedVideo) return;
    setProcessing(true);
    setError('');
    setStatusNotice('');
    try {
      const res = await fn();
      if (res.success && res.data?.video) {
        syncSelectedVideo(res.data.video);
        setStatusNotice(successMsg);
      }
    } catch (err) {
      setError(err.message || 'FFmpeg editing operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyTrim = () =>
    runEditAction(
      () => videoService.trimVideo(selectedVideo._id, { startTime, endTime }),
      `Trimmed video cleanly (${startTime}s – ${endTime}s).`
    );

  const handleApplyCrop = () =>
    runEditAction(
      () => videoService.cropVideo(selectedVideo._id, { aspectRatio: cropRatio }),
      `Cropped video to ${cropRatio} format.`
    );

  const handleAddTextOverlay = () => {
    if (!overlayText.trim()) {
      setError('Please enter overlay text first.');
      return;
    }
    return runEditAction(
      () =>
        videoService.addTextOverlay(selectedVideo._id, {
          text: overlayText.trim(),
          position: textPosition,
          fontSize
        }),
      'Text overlay burned into video.'
    );
  };

  const handleApplySubtitles = () =>
    runEditAction(
      () =>
        videoService.addSubtitles(selectedVideo._id, {
          language: subtitleLang,
          subtitleText,
          subtitleFileId: uploadedSubtitleMedia?.mediaId || null,
          burnIntoVideo: burnSubtitles
        }),
      `${subtitleLang} subtitles applied.`
    );

  const handleApplyAudio = () =>
    runEditAction(
      () =>
        videoService.editAudio(selectedVideo._id, {
          audioMediaId: uploadedAudioMedia?.mediaId || null,
          audioType,
          volume: audioVolume / 100,
          ttsNarrationText: uploadedAudioMedia ? '' : ttsNarrationText,
          language: subtitleLang
        }),
      'Audio track updated successfully.'
    );

  const handleMergeVideos = () => {
    if (mergeVideoIds.length < 2) {
      setError('Select at least 2 videos to merge.');
      return;
    }
    return runEditAction(
      () => videoService.mergeVideos(selectedVideo._id, { sceneVideoIds: mergeVideoIds }),
      `Merged ${mergeVideoIds.length} videos into one sequence.`
    );
  };

  const handleResetEdits = () =>
    runEditAction(
      () => videoService.resetVideoEdits(selectedVideo._id),
      'Video restored to original generated clip.'
    );

  const handleExtractThumbnail = () =>
    runEditAction(
      () => videoService.extractThumbnail(selectedVideo._id, Math.max(0.5, Math.round(currentTime))),
      `Extracted thumbnail frame at ${formatTime(currentTime)}.`
    );

  const handleAudioUpload = async (file) => {
    if (!file) return;
    setError('');
    try {
      const res = await videoService.uploadAudio(file, selectedVideo?.projectId);
      if (res.success && res.data) {
        setUploadedAudioMedia(res.data);
        setStatusNotice(`Uploaded audio: ${res.data.fileName}`);
      }
    } catch (err) {
      setError(err.message || 'Audio upload failed.');
    }
  };

  const handleSubtitleUpload = async (file) => {
    if (!file) return;
    setError('');
    try {
      const res = await videoService.uploadSubtitle(file, selectedVideo?.projectId);
      if (res.success && res.data) {
        setUploadedSubtitleMedia(res.data);
        setStatusNotice(`Uploaded subtitle file: ${res.data.fileName}`);
      }
    } catch (err) {
      setError(err.message || 'Subtitle upload failed.');
    }
  };

  const toggleMergeSelection = (id) => {
    setMergeVideoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const stageAspectClass =
    selectedVideo?.aspectRatio === '16:9'
      ? 'w-full aspect-video'
      : selectedVideo?.aspectRatio === '1:1'
      ? 'w-[280px] aspect-square'
      : 'w-[216px] aspect-[9/16]';

  const totalDisplayDuration = mediaDuration || selectedVideo?.duration || 18;
  const timelineScenes =
    selectedVideo?.scenes && selectedVideo.scenes.length > 0
      ? selectedVideo.scenes
      : [{ sceneNumber: 1, duration: totalDisplayDuration, prompt: selectedVideo?.title || 'Full Clip' }];

  let runningSec = 0;
  const sceneSlots = timelineScenes.map((sc) => {
    const start = runningSec;
    const dur = Number(sc.duration) || 5;
    runningSec += dur;
    return { ...sc, startSec: start, endSec: runningSec };
  });

  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto text-sm text-on-surface-variant">
        Loading Video Editor...
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-tight text-on-background">
            Video Editor
          </h1>
          <p className="text-sm text-on-surface-variant">
            Trim, crop, add Telugu/English subtitles, mix audio, and export Reels via FFmpeg
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {videos.length > 0 && (
            <label className="flex items-center">
              <span className="sr-only">Select Video</span>
              <select
                value={selectedVideoId}
                onChange={handleVideoChange}
                className="rounded-lg bg-surface border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none tabular-nums max-w-[260px]"
              >
                {videos.map((v) => (
                  <option key={v._id} value={v._id}>
                    Video: {v.title} ({v.aspectRatio} &bull; {v.duration}s)
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            disabled={!selectedVideo}
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface hover:bg-surface-container-high border border-outline text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export Final MP4</span>
          </button>

          <button
            type="button"
            disabled={!selectedVideo}
            onClick={() => navigate(`/publishing?videoId=${selectedVideo?._id}`)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors shadow-lg shadow-primary/20 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>Send to Publishing</span>
          </button>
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

      {statusNotice && !error && (
        <div
          role="status"
          className="rounded-xl bg-success-container border border-success/40 px-4 py-2.5 flex items-center gap-2.5 text-on-success-container text-xs font-semibold"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {!selectedVideo ? (
        <div className="p-12 rounded-2xl bg-surface border border-outline text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-surface-container-high text-on-surface-variant flex items-center justify-center mx-auto">
            <Film className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-on-surface">No Generated Videos Yet</h2>
            <p className="text-xs text-on-surface-variant max-w-md mx-auto">
              Generate your first AI video in AI Video Studio, then open it here to trim, crop, add subtitles, or export for Instagram.
            </p>
          </div>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors"
          >
            <Wand2 className="w-4 h-4" />
            <span>Open AI Video Studio</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Top 2-Column Workspace (7 cols / 5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (7 cols): Video Preview Stage Card */}
            <section className="lg:col-span-7 rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
              <div
                className={`${stageAspectClass} mx-auto rounded-xl bg-background border border-outline relative flex items-center justify-center overflow-hidden`}
              >
                <video
                  ref={videoRef}
                  key={selectedVideo.videoUrl}
                  src={selectedVideo.videoUrl}
                  poster={selectedVideo.thumbnailUrl || undefined}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => {
                    setMediaDuration(e.currentTarget.duration);
                    e.currentTarget.volume = volume / 100;
                  }}
                  onEnded={() => setIsPlaying(false)}
                  onClick={togglePlay}
                  className="w-full h-full object-cover cursor-pointer"
                />

                {/* Centered Play/Pause Overlay Button */}
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                  className={`absolute z-10 w-12 h-12 rounded-full bg-surface-container-high/85 hover:bg-primary text-on-surface hover:text-on-primary border border-outline flex items-center justify-center transition-all ${
                    isPlaying ? 'opacity-0 hover:opacity-100' : 'opacity-100'
                  }`}
                >
                  {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
                </button>

                {/* Live Overlay Preview Pill when typing overlay text */}
                {overlayText.trim() && (
                  <div
                    className={`absolute inset-x-3 z-10 flex justify-center pointer-events-none ${
                      textPosition === 'top'
                        ? 'top-4'
                        : textPosition === 'center'
                        ? 'top-1/2 -translate-y-1/2'
                        : 'bottom-4'
                    }`}
                  >
                    <span className="px-3 py-1 rounded-full bg-surface/95 border border-outline text-xs text-on-surface text-center">
                      {overlayText}
                    </span>
                  </div>
                )}
              </div>

              {/* Playback Bar */}
              <div className="rounded-lg bg-background border border-outline px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="text-xs font-semibold text-on-surface tabular-nums flex items-center gap-2"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 text-primary" /> : <Play className="w-3.5 h-3.5 text-primary" />}
                  <span>
                    {formatTime(currentTime)} / {formatTime(totalDisplayDuration)}
                  </span>
                </button>

                <div className="flex items-center gap-2 flex-1 min-w-[100px] max-w-[180px]">
                  <Volume2 className="w-4 h-4 text-on-surface-variant shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={volume}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    aria-label="Playback volume"
                    className="w-full accent-primary h-1.5 bg-surface-container-high rounded-full cursor-pointer"
                  />
                </div>

                <span className="px-2 py-0.5 rounded bg-surface-container-high text-[11px] font-medium text-on-surface-variant tabular-nums">
                  {selectedVideo.resolution || '720x1280'} &bull; MP4
                </span>
              </div>

              {/* Compact Quick Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleResetEdits}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Undo2 className="w-4 h-4" />
                    <span>Undo / Reset</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleExtractThumbnail}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Extract Frame Thumbnail</span>
                  </button>
                </div>

                <span
                  role="status"
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold ${
                    processing
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      processing ? 'bg-primary animate-pulse' : 'bg-success'
                    }`}
                  />
                  <span>{processing ? 'FFmpeg Processing...' : 'FFmpeg Ready'}</span>
                </span>
              </div>
            </section>

            {/* Right Column (5 cols): Editing Controls Inspector */}
            <section className="lg:col-span-5 rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
              {/* 4 Tool Tabs */}
              <div
                role="tablist"
                aria-label="Editor tools"
                className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-background border border-outline w-full"
              >
                {[
                  { id: 'trim', label: 'Trim & Crop' },
                  { id: 'subtitles', label: 'Text & Subtitles' },
                  { id: 'audio', label: 'Audio' },
                  { id: 'merge', label: 'Merge Scenes' }
                ].map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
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

              {/* Tab 1: Trim & Crop + Quick Overlay */}
              {activeTab === 'trim' && (
                <div className="flex flex-col gap-4">
                  {/* Trim Range Inputs */}
                  <div className="flex flex-col gap-2.5">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-on-surface-variant">
                          Start Time (s)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={Math.max(0, endTime - 1)}
                          value={startTime}
                          onChange={(e) => setStartTime(Number(e.target.value))}
                          className="w-full rounded-lg bg-background border border-outline text-on-surface text-[13px] px-3 py-2 tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-on-surface-variant">
                          End Time (s)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(60, Math.ceil(totalDisplayDuration))}
                          value={endTime}
                          onChange={(e) => setEndTime(Number(e.target.value))}
                          className="w-full rounded-lg bg-background border border-outline text-on-surface text-[13px] px-3 py-2 tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={handleApplyTrim}
                      className="w-full py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      Apply Trim
                    </button>
                  </div>

                  {/* Aspect Ratio / Crop Cards */}
                  <div className="flex flex-col gap-2.5 pt-3 border-t border-outline">
                    <span className="text-xs font-semibold text-on-surface">Aspect Ratio &amp; Crop</span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: '9:16', label: '9:16 Reels', icon: Smartphone },
                        { id: '16:9', label: '16:9 Wide', icon: Monitor },
                        { id: '1:1', label: '1:1 Square', icon: Square }
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = cropRatio === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCropRatio(opt.id)}
                            className={`rounded-lg px-2.5 py-2 flex flex-col items-center gap-1 border transition-colors ${
                              active
                                ? 'bg-surface-container-low border-primary text-on-surface'
                                : 'bg-background border-outline hover:border-outline-variant text-on-surface-variant'
                            }`}
                          >
                            <Icon className={`w-[18px] h-[18px] ${active ? 'text-on-primary-container' : ''}`} />
                            <span className="text-[11px] font-semibold tabular-nums">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={processing}
                      onClick={handleApplyCrop}
                      className="w-full py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant border border-outline text-on-surface text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      Apply Crop
                    </button>
                  </div>

                  {/* Text Overlay Quick Section */}
                  <div className="flex flex-col gap-2.5 pt-3 border-t border-outline">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-on-surface">Overlay Text</span>
                      <input
                        type="text"
                        value={overlayText}
                        onChange={(e) => setOverlayText(e.target.value)}
                        placeholder="Enter overlay text..."
                        className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[13px] px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3 items-center">
                      <div className="inline-grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-background border border-outline">
                        {['top', 'center', 'bottom'].map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => setTextPosition(pos)}
                            className={`py-1 rounded text-[11px] font-semibold capitalize ${
                              textPosition === pos
                                ? 'bg-primary text-on-primary'
                                : 'bg-transparent text-on-surface-variant'
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={16}
                          max={48}
                          value={fontSize}
                          onChange={(e) => setFontSize(Number(e.target.value))}
                          aria-label="Font size"
                          className="w-full accent-primary h-1.5 bg-surface-container-high rounded-full cursor-pointer"
                        />
                        <span className="text-[11px] font-semibold text-on-surface tabular-nums shrink-0">
                          {fontSize}px
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={processing}
                      onClick={handleAddTextOverlay}
                      className="w-full py-2 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary border border-outline text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      Add Text Overlay
                    </button>
                  </div>

                  {/* Subtitles & Audio Summary */}
                  <div className="rounded-lg bg-surface-container-low border border-outline p-3 flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-on-success-container">
                      Subtitles: {selectedVideo.language} {selectedVideo.captionsEnabled ? 'Enabled' : 'Optional'}
                    </span>
                    <span className="text-[13px] text-on-surface-variant tabular-nums">
                      Audio Volume: {audioVolume}% (Voiceover + Mix)
                    </span>
                  </div>
                </div>
              )}

              {/* Tab 2: Text & Subtitles */}
              {activeTab === 'subtitles' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-on-surface">Subtitle Language</span>
                    <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline">
                      {['English', 'Telugu'].map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setSubtitleLang(lang)}
                          className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
                            subtitleLang === lang
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-on-surface">
                        Subtitle Script or SRT Content
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubtitleText(selectedVideo.narrationText || selectedVideo.prompt || '')}
                        className="text-[11px] font-semibold text-on-primary-container hover:text-on-surface"
                      >
                        Use Narration
                      </button>
                    </div>
                    <textarea
                      rows={5}
                      value={subtitleText}
                      onChange={(e) => setSubtitleText(e.target.value)}
                      placeholder="Enter subtitle lines or paste .srt timestamps..."
                      className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[13px] px-3 py-2.5 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>

                  <div>
                    <input
                      ref={subtitleInputRef}
                      type="file"
                      accept=".srt,.vtt"
                      className="hidden"
                      onChange={(e) => handleSubtitleUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => subtitleInputRef.current?.click()}
                      className="w-full py-2 px-3 rounded-lg border border-dashed border-outline-variant bg-background hover:border-primary text-xs text-on-surface-variant flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {uploadedSubtitleMedia
                          ? `Uploaded: ${uploadedSubtitleMedia.fileName}`
                          : 'Upload .SRT / .VTT Subtitle File (Optional)'}
                      </span>
                    </button>
                  </div>

                  <label className="rounded-lg bg-background border border-outline px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-semibold text-on-surface">Burn Subtitles Into Video</span>
                    <input
                      type="checkbox"
                      checked={burnSubtitles}
                      onChange={(e) => setBurnSubtitles(e.target.checked)}
                      className="sr-only peer"
                    />
                    <span className="relative w-10 h-5 rounded-full bg-surface-container-high peer-checked:bg-primary transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-on-primary after:transition-transform peer-checked:after:translate-x-5" />
                  </label>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleApplySubtitles}
                    className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Apply Subtitles
                  </button>
                </div>
              )}

              {/* Tab 3: Audio & Voiceover */}
              {activeTab === 'audio' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-on-surface">Audio Track Mode</span>
                    <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline">
                      {[
                        { id: 'background', label: 'Background Mix' },
                        { id: 'voiceover', label: 'Replace Voiceover' }
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAudioType(opt.id)}
                          className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
                            audioType === opt.id
                              ? 'bg-primary text-on-primary'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <input
                      ref={audioInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.aac,.m4a,.ogg"
                      className="hidden"
                      onChange={(e) => handleAudioUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="w-full py-3 px-3 rounded-lg border border-dashed border-outline-variant bg-background hover:border-primary text-xs text-on-surface-variant flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {uploadedAudioMedia
                          ? `Audio Ready: ${uploadedAudioMedia.fileName}`
                          : 'Upload MP3 / WAV Background Music or Voiceover'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-on-surface">
                      Or Generate Fresh {subtitleLang} Voiceover (Edge-TTS)
                    </span>
                    <textarea
                      rows={3}
                      value={ttsNarrationText}
                      onChange={(e) => setTtsNarrationText(e.target.value)}
                      placeholder="Enter narration text to synthesize..."
                      className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-[13px] px-3 py-2 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-on-surface">Track Volume</span>
                      <span className="font-semibold text-on-surface tabular-nums">{audioVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={150}
                      value={audioVolume}
                      onChange={(e) => setAudioVolume(Number(e.target.value))}
                      className="w-full accent-primary h-1.5 bg-surface-container-high rounded-full cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleApplyAudio}
                    className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Apply Audio
                  </button>
                </div>
              )}

              {/* Tab 4: Merge Scenes */}
              {activeTab === 'merge' && (
                <div className="flex flex-col gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                      <Layers className="w-4 h-4 text-primary" />
                      <span>Select Videos to Merge ({mergeVideoIds.length} selected)</span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant">
                      Concatenate multiple generated clips sequentially into a single Reels video.
                    </p>
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {videos.map((v) => {
                      const checked = mergeVideoIds.includes(v._id);
                      return (
                        <label
                          key={v._id}
                          className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            checked
                              ? 'bg-surface-container-low border-primary'
                              : 'bg-background border-outline hover:border-outline-variant'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMergeSelection(v._id)}
                              className="rounded bg-background border-outline-variant text-primary focus:ring-primary"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-on-surface truncate">{v.title}</p>
                              <p className="text-[11px] text-on-surface-variant tabular-nums">
                                {v.aspectRatio} &bull; {v.duration}s &bull; {v.language}
                              </p>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={processing || mergeVideoIds.length < 2}
                    onClick={handleMergeVideos}
                    className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Merge Selected Videos
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Bottom Full-Width Timeline Strip */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl text-on-surface">Scene &amp; Audio Timeline</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-[11px] font-semibold text-on-surface tabular-nums">
                {formatTime(totalDisplayDuration)}
              </span>
            </header>

            {/* Video Track */}
            <div className="flex items-center gap-3">
              <span className="w-16 shrink-0 text-[11px] font-semibold text-on-surface-variant">
                Video
              </span>
              <div
                className="flex-1 grid gap-2"
                style={{ gridTemplateColumns: `repeat(${sceneSlots.length}, minmax(0, 1fr))` }}
              >
                {sceneSlots.map((slot) => (
                  <button
                    key={slot.sceneNumber}
                    type="button"
                    onClick={() => seekTo(slot.startSec)}
                    title={`Jump to Scene ${slot.sceneNumber} (${Math.round(slot.startSec)}s)`}
                    className="rounded-lg bg-primary-container border border-primary px-2.5 py-2 flex items-center justify-between gap-1 text-on-primary-container hover:brightness-110 transition-all text-left"
                  >
                    <span className="w-1 h-4 rounded-full bg-on-primary-container/60 shrink-0" />
                    <span className="text-[11px] font-semibold tabular-nums truncate">
                      Scene {slot.sceneNumber} &bull; {Math.round(slot.startSec)}&ndash;{Math.round(slot.endSec)}s
                    </span>
                    <span className="w-1 h-4 rounded-full bg-on-primary-container/60 shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Audio Track */}
            <div className="flex items-center gap-3">
              <span className="w-16 shrink-0 text-[11px] font-semibold text-on-surface-variant">
                Audio
              </span>
              <div className="flex-1 rounded-lg bg-success-container border border-success/40 px-3 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AudioLines className="w-4 h-4 text-on-success-container" />
                  <span className="text-[11px] font-semibold text-on-success-container tabular-nums">
                    {selectedVideo.language} Voiceover (Edge-TTS) &bull; {audioVolume}%
                  </span>
                </div>
                <div aria-hidden="true" className="flex items-center gap-1 h-3">
                  <span className="w-0.5 h-2 bg-success rounded-full" />
                  <span className="w-0.5 h-3 bg-success rounded-full" />
                  <span className="w-0.5 h-1.5 bg-success rounded-full" />
                  <span className="w-0.5 h-3 bg-success rounded-full" />
                  <span className="w-0.5 h-2 bg-success rounded-full" />
                  <span className="w-0.5 h-3 bg-success rounded-full" />
                  <span className="w-0.5 h-1.5 bg-success rounded-full" />
                  <span className="w-0.5 h-2.5 bg-success rounded-full" />
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Export Video Modal */}
      <ExportVideoModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        video={selectedVideo}
        onExportComplete={(updatedVid) => {
          syncSelectedVideo(updatedVid);
          setStatusNotice('Exported final video ready for download or Instagram publishing.');
        }}
      />
    </div>
  );
};

export default VideoEditor;
