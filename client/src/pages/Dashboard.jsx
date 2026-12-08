import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderOpen,
  Film,
  Calendar,
  CheckCircle2,
  Send,
  Plus,
  PlayCircle,
  Hourglass
} from 'lucide-react';
import api from '../services/api';
import projectService from '../services/projectService';
import videoService from '../services/videoService';
import instagramService from '../services/instagramService';
import { useAuth } from '../context/AuthContext';

const formatScheduledTime = (isoDate) => {
  if (!isoDate) return 'Pending schedule';
  return new Date(isoDate).toLocaleString('en-IN', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const Dashboard = () => {
  const { user } = useAuth();

  const [stats, setStats] = useState({
    totalProjects: 0,
    generatedVideos: 0,
    scheduledVideos: 0,
    publishedVideos: 0
  });
  const [recentVideos, setRecentVideos] = useState([]);
  const [providers, setProviders] = useState([]);
  const [scheduledPosts, setScheduledPosts] = useState([]);
  const [systemStatus, setSystemStatus] = useState(null);
  const [igStatus, setIgStatus] = useState(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [
          statusRes,
          projectsRes,
          videosRes,
          jobsRes,
          providersRes,
          historyRes,
          scheduledRes,
          igRes
        ] = await Promise.allSettled([
          api.get('/system-status'),
          projectService.getProjects({ page: 1, limit: 1 }),
          videoService.getVideos({ page: 1, limit: 3 }),
          videoService.getGenerationJobs({ limit: 3 }),
          videoService.getProvidersStatus(),
          instagramService.getPublishingHistory({ page: 1, limit: 1 }),
          instagramService.getPublishingHistory({ status: 'scheduled', limit: 3 }),
          instagramService.getStatus()
        ]);

        if (statusRes.status === 'fulfilled' && statusRes.value?.success) {
          setSystemStatus(statusRes.value.data);
        }

        if (projectsRes.status === 'fulfilled' && projectsRes.value?.success) {
          setStats((prev) => ({
            ...prev,
            totalProjects: projectsRes.value.data?.pagination?.totalItems || 0
          }));
        }

        const loadedVideos =
          videosRes.status === 'fulfilled' && videosRes.value?.success
            ? videosRes.value.data?.items || []
            : [];
        const activeJobs =
          jobsRes.status === 'fulfilled' && jobsRes.value?.success
            ? (jobsRes.value.data?.items || []).filter(
                (j) => j.status === 'processing' || j.status === 'queued'
              )
            : [];

        if (videosRes.status === 'fulfilled' && videosRes.value?.success) {
          setStats((prev) => ({
            ...prev,
            generatedVideos: videosRes.value.data?.pagination?.totalItems || loadedVideos.length
          }));
        }

        const mergedRecent = [
          ...loadedVideos.slice(0, 3),
          ...activeJobs.map((j) => ({
            _id: j._id,
            title: j.inputPrompt ? j.inputPrompt.slice(0, 32) : 'Rendering AI Reel',
            status: 'processing',
            aspectRatio: '9:16',
            duration: 15,
            language: 'Telugu / English',
            progress: j.progress || 45,
            isJob: true
          }))
        ].slice(0, 3);
        setRecentVideos(mergedRecent);

        if (providersRes.status === 'fulfilled' && providersRes.value?.success) {
          setProviders(providersRes.value.data?.providers || []);
        }

        if (historyRes.status === 'fulfilled' && historyRes.value?.success) {
          const summary = historyRes.value.data?.summary || {};
          setStats((prev) => ({
            ...prev,
            scheduledVideos: summary.scheduled || 0,
            publishedVideos: summary.published || 0
          }));
        }

        if (scheduledRes.status === 'fulfilled' && scheduledRes.value?.success) {
          setScheduledPosts(scheduledRes.value.data?.items || []);
        }

        if (igRes.status === 'fulfilled' && igRes.value?.success) {
          setIgStatus(igRes.value.data);
        }
      } catch (err) {
        console.warn('Dashboard load warning:', err.message);
      }
    };

    fetchDashboardData();
  }, []);

  const kpiCards = [
    {
      label: 'Total Projects',
      value: stats.totalProjects,
      icon: FolderOpen,
      iconClass: 'bg-info-container text-on-info-container'
    },
    {
      label: 'Generated Videos',
      value: stats.generatedVideos,
      icon: Film,
      iconClass: 'bg-primary-container text-on-primary-container'
    },
    {
      label: 'Scheduled Posts',
      value: stats.scheduledVideos,
      icon: Calendar,
      iconClass: 'bg-warning-container text-on-warning-container'
    },
    {
      label: 'Published to IG',
      value: stats.publishedVideos,
      icon: CheckCircle2,
      iconClass: 'bg-success-container text-on-success-container'
    }
  ];

  const fallbackProviders = [
    { _id: 'p1', providerName: 'Pollinations.ai', quotaLabel: 'Unlimited Free', availabilityStatus: 'available' },
    { _id: 'p2', providerName: 'Hugging Face', quotaLabel: 'Inference Fallback', availabilityStatus: 'available' },
    { _id: 'p3', providerName: 'Google Gemini', quotaLabel: 'Captions & Telugu', availabilityStatus: 'available' },
    { _id: 'p4', providerName: 'Edge-TTS', quotaLabel: 'Telugu & English Voice', availabilityStatus: 'available' }
  ];
  const displayedProviders = providers.length > 0 ? providers.slice(0, 4) : fallbackProviders;

  return (
    <div className="p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Compact Hero Welcome Banner */}
      <section className="rounded-xl bg-gradient-to-r from-surface via-surface to-primary-container/30 border border-primary/30 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div>
            <span
              role="status"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold"
            >
              <span className="w-2 h-2 rounded-full bg-success shrink-0" />
              <span>Free-Tier Studio Ready • Phase 6</span>
            </span>
          </div>
          <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.3px] text-on-surface">
            Welcome back, {user?.name || 'Studio Creator'}
          </h1>
          <p className="text-sm text-on-surface-variant">
            Generate Telugu &amp; English Reels, edit with FFmpeg, and automate Instagram Creator publishing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/publishing"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-surface-container-high hover:bg-outline-variant border border-outline text-on-surface text-sm font-semibold transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>Publish Reel</span>
          </Link>

          <Link
            to="/studio"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-primary to-primary-hover hover:opacity-95 text-on-primary text-sm font-semibold transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>New AI Video</span>
          </Link>
        </div>
      </section>

      {/* Top 4-Card KPI Metrics Grid */}
      <section
        aria-label="Studio KPIs"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className="rounded-xl bg-surface border border-outline p-4 flex items-center justify-between gap-3"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] text-on-surface-variant">{card.label}</span>
                <span className="font-headline text-[28px] leading-[34px] text-on-surface tabular-nums">
                  {card.value}
                </span>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </article>
          );
        })}
      </section>

      {/* Main 2-Column Content Grid (Left 8 cols / Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Recent Generated Reels Card */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl text-on-surface">Recent Generated Reels</h2>
              <Link
                to="/projects"
                className="text-xs font-semibold text-on-primary-container hover:text-on-surface transition-colors"
              >
                View All →
              </Link>
            </header>

            {recentVideos.length === 0 ? (
              <div className="rounded-xl bg-surface-container-low border border-outline p-8 text-center flex flex-col items-center gap-3">
                <p className="text-sm text-on-surface-variant">
                  No AI videos generated yet. Launch AI Studio to render your first Reel.
                </p>
                <Link
                  to="/studio"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Open AI Studio</span>
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {recentVideos.map((vid) => {
                  const isProcessing = vid.status === 'processing' || vid.status === 'queued';
                  return (
                    <article
                      key={vid._id}
                      className="h-full rounded-xl bg-surface-container-low border border-outline p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="flex flex-col gap-2.5">
                        <div className="aspect-[9/16] max-h-40 w-full rounded-lg bg-background border border-outline flex items-center justify-center relative overflow-hidden">
                          {vid.videoUrl && !isProcessing ? (
                            <video
                              src={vid.videoUrl}
                              muted
                              className="w-full h-full object-cover opacity-80"
                            />
                          ) : null}
                          <div className="absolute inset-0 flex items-center justify-center">
                            {isProcessing ? (
                              <Hourglass className="w-7 h-7 text-on-primary-container animate-pulse" />
                            ) : (
                              <PlayCircle className="w-7 h-7 text-white/90 drop-shadow" />
                            )}
                          </div>
                          <span
                            className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              isProcessing
                                ? 'bg-primary-container text-on-primary-container'
                                : vid.status === 'failed'
                                  ? 'bg-error-container text-on-error-container'
                                  : 'bg-success-container text-on-success-container'
                            }`}
                          >
                            {vid.status}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <h3 className="text-xs font-semibold text-on-surface truncate">
                            {vid.title}
                          </h3>
                          <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                            {vid.aspectRatio || '9:16'} • {vid.duration || 15}s •{' '}
                            {vid.language || 'English'}
                          </span>
                        </div>
                      </div>

                      {isProcessing ? (
                        <footer className="pt-2 border-t border-outline flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-background overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${vid.progress || 50}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-on-surface tabular-nums">
                            {vid.progress || 50}%
                          </span>
                        </footer>
                      ) : (
                        <footer className="pt-2 border-t border-outline flex items-center gap-3">
                          <Link
                            to={`/editor?videoId=${vid._id}`}
                            className="text-[11px] font-semibold text-on-surface hover:text-on-primary-container"
                          >
                            Edit
                          </Link>
                          <Link
                            to={`/publishing?videoId=${vid._id}`}
                            className="text-[11px] font-semibold text-on-primary-container hover:text-on-surface"
                          >
                            Publish
                          </Link>
                        </footer>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Free-Tier AI Provider Health Card */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl text-on-surface">
                Free-Tier AI Provider Health
              </h2>
              <Link
                to="/settings"
                className="text-xs font-semibold text-on-primary-container hover:text-on-surface"
              >
                Diagnostics →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {displayedProviders.map((prov) => {
                const healthy = prov.availabilityStatus === 'available';
                return (
                  <div
                    key={prov._id || prov.providerName}
                    className="rounded-lg bg-surface-container-low border border-outline p-3 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-on-surface truncate">
                        {prov.providerName}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          healthy ? 'bg-success' : 'bg-warning'
                        }`}
                      />
                    </div>
                    <span className="text-xs text-on-surface-variant truncate">
                      {prov.quotaLabel || prov.taskLabel || 'Ready'} •{' '}
                      {healthy ? 'Ready' : 'Cooldown'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Upcoming Instagram Schedule Card */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-xl text-on-surface">
                Upcoming Instagram Schedule
              </h2>
            </header>

            {scheduledPosts.length === 0 ? (
              <div className="py-4 text-xs text-on-surface-variant">
                No scheduled Reels right now.{' '}
                <Link to="/publishing" className="text-on-primary-container underline">
                  Schedule one →
                </Link>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-outline">
                {scheduledPosts.map((job) => (
                  <div
                    key={job._id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-xs font-semibold text-on-surface truncate">
                        {job.videoTitle || 'Scheduled Reel'}
                      </span>
                      <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                        {formatScheduledTime(job.scheduledAt)}
                      </span>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-[11px] font-semibold shrink-0">
                      {job.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <footer className="pt-3 border-t border-outline">
              <Link
                to="/history"
                className="text-xs font-semibold text-on-primary-container hover:text-on-surface transition-colors"
              >
                Manage Queue →
              </Link>
            </footer>
          </section>

          {/* System Readiness Compact Status List */}
          <section className="rounded-xl bg-surface border border-outline p-6 flex flex-col gap-3">
            <h2 className="font-headline text-xl text-on-surface">System Readiness</h2>

            <dl className="divide-y divide-outline text-xs">
              <div className="py-2.5 first:pt-0 flex items-center justify-between gap-2">
                <dt className="text-on-surface-variant">Database</dt>
                <dd className="font-semibold text-on-success-container">
                  {systemStatus?.database?.connected
                    ? 'MongoDB Connected'
                    : 'Connected / Dev Fallback'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-on-surface-variant">FFmpeg Static</dt>
                <dd className="font-semibold text-on-success-container">
                  {systemStatus?.ffmpeg?.available !== false ? 'Ready' : 'Checking'}
                </dd>
              </div>
              <div className="py-2.5 last:pb-0 flex items-center justify-between gap-2">
                <dt className="text-on-surface-variant">
                  {igStatus?.mockMode ? 'Instagram Sandbox' : 'Instagram API'}
                </dt>
                <dd
                  className={`font-semibold ${
                    igStatus?.connected ? 'text-on-success-container' : 'text-on-warning-container'
                  }`}
                >
                  {igStatus?.connected ? 'Connected' : 'Not Connected'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
