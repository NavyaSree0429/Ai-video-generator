import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Video,
  Calendar,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Server,
} from 'lucide-react';
import api from '../services/api';
import projectService from '../services/projectService';
import videoService from '../services/videoService';
import instagramService from '../services/instagramService';

const Dashboard = () => {
  const [stats, setStats] = useState({
    totalProjects: 0,
    generatedVideos: 0,
    draftVideos: 0,
    publishedVideos: 0,
    scheduledVideos: 0,
  });

  const [systemStatus, setSystemStatus] = useState(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [statusRes, projectsRes, videosRes, historyRes] = await Promise.allSettled([
          api.get('/system-status'),
          projectService.getProjects({ page: 1, limit: 1 }),
          videoService.getVideos({ page: 1, limit: 1 }),
          instagramService.getPublishingHistory({ page: 1, limit: 1 }),
        ]);

        if (statusRes.status === 'fulfilled' && statusRes.value?.success) {
          setSystemStatus(statusRes.value.data);
        }

        if (projectsRes.status === 'fulfilled' && projectsRes.value?.success) {
          const totalProjects = projectsRes.value.data?.pagination?.totalItems || 0;
          setStats((prev) => ({ ...prev, totalProjects }));
        }

        if (videosRes.status === 'fulfilled' && videosRes.value?.success) {
          const generatedVideos = videosRes.value.data?.pagination?.totalItems || 0;
          setStats((prev) => ({ ...prev, generatedVideos }));
        }

        if (historyRes.status === 'fulfilled' && historyRes.value?.success) {
          const summary = historyRes.value.data?.summary || {};
          setStats((prev) => ({
            ...prev,
            scheduledVideos: summary.scheduled || 0,
            publishedVideos: summary.published || 0,
          }));
        }
      } catch (err) {
        console.warn('Dashboard load warning:', err.message);
      }
    };

    fetchDashboardData();
  }, []);

  const statCards = [
    { label: 'Total Projects', value: stats.totalProjects, icon: FolderKanban, color: 'from-blue-500 to-cyan-500' },
    { label: 'Generated Videos', value: stats.generatedVideos, icon: Video, color: 'from-purple-500 to-indigo-500' },
    { label: 'Scheduled Posts', value: stats.scheduledVideos, icon: Calendar, color: 'from-amber-500 to-orange-500' },
    { label: 'Published to IG', value: stats.publishedVideos, icon: CheckCircle2, color: 'from-emerald-500 to-teal-500' },
  ];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary-container/50 via-surface to-surface border border-primary/20 p-8">
        <div className="relative z-10 space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Phase 2 Active — Auth &amp; Project Library Ready</span>
          </div>
          <h2 className="font-headline text-3xl tracking-tight text-on-surface">
            AI Video Studio &amp; Instagram Auto Publisher
          </h2>
          <p className="text-on-surface-variant text-sm leading-relaxed">
            Create AI short &amp; long-form videos with Telugu &amp; English narration, edit scenes with FFmpeg, and auto-publish or schedule directly to your Instagram Creator account without incurring any paid API costs.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors shadow-lg shadow-primary/20"
            >
              <span>Open Project Library</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container-high hover:bg-outline-variant text-on-surface text-sm font-semibold transition-colors border border-outline"
            >
              Launch AI Studio
            </Link>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="rounded-xl bg-surface border border-outline p-5 flex items-center justify-between"
            >
              <div className="space-y-1">
                <p className="text-xs font-semibold text-on-surface-variant">{card.label}</p>
                <p className="text-2xl font-bold text-on-surface tabular-nums">{card.value}</p>
              </div>
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-tr ${card.color} flex items-center justify-center text-white shadow-md`}>
                <Icon className="w-6 h-6" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Architecture & System Status Card */}
      <div className="rounded-2xl bg-surface border border-outline p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-outline">
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-on-surface text-base">
              Backend &amp; Service Integration Status
            </h3>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-semibold">
            Strictly Free Tier
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-background border border-outline space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-on-surface-variant">Database Engine</span>
              <span className="text-[11px] font-semibold text-on-primary-container">
                MongoDB Atlas / Mongoose
              </span>
            </div>
            <p className="text-sm font-medium text-on-surface">
              {systemStatus?.database?.connected ? 'Connected' : 'Dev Fallback Active (Atlas M0 Ready)'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-background border border-outline space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-on-surface-variant">AI Inference Service</span>
              <span className="text-[11px] font-semibold text-success">FastAPI + Free Providers</span>
            </div>
            <p className="text-sm font-medium text-on-surface">
              Pollinations + Edge-TTS + Gemini
            </p>
          </div>

          <div className="p-4 rounded-xl bg-background border border-outline space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-on-surface-variant">Video Processing</span>
              <span className="text-[11px] font-semibold text-info">FFmpeg (Static)</span>
            </div>
            <p className="text-sm font-medium text-on-surface">
              Reels 9:16 + Scene Stitching
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
