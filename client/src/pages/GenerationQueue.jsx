import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Eye, RefreshCw, X, AlertCircle, Cpu } from 'lucide-react';
import videoService from '../services/videoService';

const getStatusBadgeClass = (status) => {
  switch (status) {
    case 'completed':
      return 'bg-success-container text-on-success-container';
    case 'paused':
      return 'bg-warning-container text-on-warning-container';
    case 'failed':
    case 'cancelled':
      return 'bg-error-container text-on-error-container';
    default:
      return 'bg-primary-container text-on-primary-container';
  }
};

const getProgressBarClass = (status) => {
  switch (status) {
    case 'completed':
      return 'bg-success';
    case 'paused':
      return 'bg-warning';
    case 'failed':
    case 'cancelled':
      return 'bg-error';
    default:
      return 'bg-primary';
  }
};

const GenerationQueue = () => {
  const navigate = useNavigate();

  const [providers, setProviders] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [provRes, jobsRes] = await Promise.all([
        videoService.getProvidersStatus(),
        videoService.getGenerationJobs({
          page: 1,
          limit: 25,
          status: statusFilter !== 'All' ? statusFilter : undefined
        })
      ]);

      if (provRes.success && provRes.data?.providers) {
        setProviders(provRes.data.providers);
      }
      if (jobsRes.success && jobsRes.data) {
        setJobs(jobsRes.data.items || []);
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load generation queue.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-poll while any job is active
  useEffect(() => {
    const hasActive = jobs.some((j) => ['queued', 'processing', 'pending'].includes(j.status));
    if (!hasActive) return;

    const timer = setInterval(fetchData, 1500);
    return () => clearInterval(timer);
  }, [jobs, fetchData]);

  const handleCancel = async (jobId) => {
    try {
      await videoService.cancelGenerationJob(jobId);
      await fetchData();
    } catch (err) {
      setError(err.message || 'Failed to cancel job.');
    }
  };

  const handleRetry = async (jobId) => {
    try {
      await videoService.retryGenerationJob(jobId);
      await fetchData();
    } catch (err) {
      setError(err.message || 'Failed to retry job.');
    }
  };

  const filterPills = [
    { id: 'All', label: 'All' },
    { id: 'processing', label: 'Processing' },
    { id: 'completed', label: 'Completed' },
    { id: 'paused', label: 'Paused' },
    { id: 'failed', label: 'Failed' }
  ];

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <h1 className="font-headline text-[28px] leading-[34px] tracking-tight text-on-background">
          Generation Queue &amp; Free AI Providers
        </h1>
        <p className="text-sm text-on-surface-variant">
          Monitor zero-cost cloud AI provider health and active rendering jobs
        </p>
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

      {/* Top Section: Free AI Provider Health Grid (4 Cards) */}
      <section aria-label="Free AI Provider Health" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {providers.map((provider) => (
          <article
            key={provider._id || provider.providerName}
            className="h-full rounded-xl bg-surface border border-outline p-4 flex flex-col justify-between gap-3.5"
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-on-surface">{provider.providerName}</h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-success-container">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      provider.availabilityStatus === 'available' ? 'bg-success' : 'bg-warning'
                    }`}
                  />
                  <span className="capitalize">{provider.availabilityStatus}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[11px] font-medium">
                  {provider.taskLabel || provider.providerType}
                </span>
                {provider.freeTierEligible && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-medium">
                    Free Tier Verified
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-outline">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-on-surface-variant">Quota</span>
                <span className="text-[11px] font-semibold text-on-surface">
                  {provider.quotaLabel || 'Available'}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-background overflow-hidden">
                <div
                  className="h-full rounded-full bg-success"
                  style={{ width: `${provider.quotaPercent ?? 100}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5 text-on-surface-variant pt-0.5">
                <Lock className="w-3.5 h-3.5" />
                <span className="text-[11px] font-medium">Paid fallback: Disabled</span>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* Bottom Section: Generation Jobs Table Card */}
      <section className="rounded-xl bg-surface border border-outline overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-outline flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-headline text-xl text-on-surface">Recent Generation Jobs</h2>

          <div role="tablist" aria-label="Filter jobs by status" className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-background border border-outline text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-on-surface-variant">Loading generation jobs...</div>
          ) : jobs.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <Cpu className="w-9 h-9 text-on-surface-variant mx-auto" />
              <p className="text-sm font-semibold text-on-surface">No Generation Jobs Found</p>
              <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                Start a Text-to-Video, Image-to-Video, or Long Video job in AI Studio to monitor live progress here.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline bg-surface-container-low">
                  <th className="px-6 py-3 text-xs font-semibold text-on-surface-variant">Project &amp; Prompt</th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant">Method</th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant">Language</th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant">Provider</th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant">Progress</th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant">Status</th>
                  <th className="px-6 py-3 text-xs font-semibold text-on-surface-variant text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {jobs.map((job) => (
                  <tr key={job._id} className="hover:bg-surface-container-low transition-colors">
                    <td className="px-6 py-3.5 max-w-xs">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-on-surface truncate">
                          {job.projectTitle || job.title}
                        </span>
                        <span className="text-xs text-on-surface-variant truncate">
                          {job.prompt}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          job.jobType === 'image-to-video'
                            ? 'bg-surface-container-high text-on-surface'
                            : 'bg-info-container text-on-info-container'
                        }`}
                      >
                        {job.jobType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          job.language === 'Telugu'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-info-container text-on-info-container'
                        }`}
                      >
                        {job.language}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[13px] text-on-surface">{job.providerName}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5 min-w-[120px]">
                        <div className="flex-1 h-1.5 rounded-full bg-background overflow-hidden">
                          <div
                            className={`h-full rounded-full ${getProgressBarClass(job.status)}`}
                            style={{ width: `${job.progress}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-on-surface tabular-nums">
                          {job.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getStatusBadgeClass(
                          job.status
                        )}`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/studio?jobId=${job._id}`)}
                          title="Preview in Studio"
                          aria-label={`Preview ${job.title}`}
                          className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {['failed', 'paused', 'cancelled'].includes(job.status) && (
                          <button
                            type="button"
                            onClick={() => handleRetry(job._id)}
                            title="Retry Job"
                            aria-label={`Retry ${job.title}`}
                            className="w-8 h-8 rounded-lg bg-surface-container hover:bg-primary text-on-surface-variant hover:text-on-primary inline-flex items-center justify-center transition-colors"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        )}
                        {['queued', 'processing', 'pending'].includes(job.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancel(job._id)}
                            title="Cancel Job"
                            aria-label={`Cancel ${job.title}`}
                            className="w-8 h-8 rounded-lg bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-on-error-container inline-flex items-center justify-center transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};

export default GenerationQueue;
