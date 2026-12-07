import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertTriangle,
  Eye,
  X,
  RotateCcw,
  Loader2,
  AlertCircle
} from 'lucide-react';
import instagramService from '../services/instagramService';

const STATUS_FILTERS = [
  { key: 'All', label: 'All' },
  { key: 'published', label: 'Published' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'processing', label: 'Processing' },
  { key: 'failed', label: 'Failed' },
  { key: 'cancelled', label: 'Cancelled' }
];

const PUBLISH_TYPE_BADGE = {
  scheduled: 'bg-info-container text-on-info-container',
  automatic: 'bg-primary-container text-on-primary-container',
  manual: 'bg-surface-container-high text-on-surface'
};

const STATUS_BADGE = {
  published: 'bg-success-container text-on-success-container',
  scheduled: 'bg-warning-container text-on-warning-container',
  processing: 'bg-primary-container text-on-primary-container',
  failed: 'bg-error-container text-on-error-container',
  cancelled: 'bg-surface-container-high text-on-surface-variant',
  draft: 'bg-surface-container-high text-on-surface-variant'
};

const formatTimestamp = (job) => {
  const dateVal = job.publishedAt || job.scheduledAt || job.createdAt;
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleString('en-IN', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const History = () => {
  const [activeFilter, setActiveFilter] = useState('All');
  const [jobs, setJobs] = useState([]);
  const [summary, setSummary] = useState({
    published: 0,
    scheduled: 0,
    processing: 0,
    failed: 0
  });
  const [loading, setLoading] = useState(true);
  const [busyJobId, setBusyJobId] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadHistory = useCallback(async (filter = activeFilter) => {
    try {
      setLoading(true);
      const res = await instagramService.getPublishingHistory({
        status: filter === 'All' ? undefined : filter,
        limit: 50
      });
      if (res?.success && res.data) {
        setJobs(res.data.items || []);
        if (res.data.summary) {
          setSummary(res.data.summary);
        }
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load publishing history.' });
    } finally {
      setLoading(false);
    }
  }, [activeFilter]);

  useEffect(() => {
    loadHistory(activeFilter);
  }, [activeFilter, loadHistory]);

  const handleCancel = async (jobId) => {
    try {
      setBusyJobId(jobId);
      setFeedback(null);
      await instagramService.cancelPublishJob(jobId);
      setFeedback({ type: 'success', text: 'Scheduled publish job cancelled.' });
      await loadHistory(activeFilter);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to cancel scheduled post.' });
    } finally {
      setBusyJobId(null);
    }
  };

  const handleRetry = async (jobId) => {
    try {
      setBusyJobId(jobId);
      setFeedback(null);
      await instagramService.retryPublishJob(jobId);
      setFeedback({ type: 'success', text: 'Retry initiated. Refreshing job status...' });
      setTimeout(() => loadHistory(activeFilter), 500);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to retry publish job.' });
    } finally {
      setBusyJobId(null);
    }
  };

  const kpiCards = [
    {
      label: 'Published',
      value: summary.published || 0,
      icon: CheckCircle2,
      iconClass: 'bg-success-container text-on-success-container'
    },
    {
      label: 'Scheduled',
      value: summary.scheduled || 0,
      icon: Clock,
      iconClass: 'bg-warning-container text-on-warning-container'
    },
    {
      label: 'Processing',
      value: summary.processing || 0,
      icon: RefreshCw,
      iconClass: 'bg-primary-container text-on-primary-container'
    },
    {
      label: 'Failed',
      value: summary.failed || 0,
      icon: AlertTriangle,
      iconClass: 'bg-error-container text-on-error-container'
    }
  ];

  return (
    <div className="p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-[-0.3px] text-on-background">
            Publishing History
          </h1>
          <p className="text-sm text-on-surface-variant">
            Track published Instagram Reels, upcoming scheduled posts, and delivery retries
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadHistory(activeFilter)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant border border-outline text-on-surface text-xs font-semibold transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Log</span>
        </button>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 border flex items-center gap-2.5 text-sm ${
            feedback.type === 'success'
              ? 'bg-success-container/60 border-success/40 text-on-success-container'
              : 'bg-error-container/60 border-error/40 text-on-error-container'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Top 4-Card Summary Strip */}
      <section
        aria-label="Publishing Summary"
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

      {/* Main Card: Publishing & Schedule Log */}
      <section className="rounded-xl bg-surface border border-outline overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-outline flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-headline text-xl text-on-surface">
            Publishing &amp; Schedule Log
          </h2>

          <div
            role="tablist"
            aria-label="Filter publishing log by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {STATUS_FILTERS.map((filter) => {
              const active = activeFilter === filter.key;
              return (
                <button
                  key={filter.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(filter.key)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-background border border-outline text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="p-12 flex items-center justify-center gap-3 text-on-surface-variant">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span className="text-sm">Loading publishing history...</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center gap-3">
            <p className="text-sm text-on-surface-variant">
              No {activeFilter === 'All' ? '' : `${activeFilter} `}publishing jobs found yet.
            </p>
            <Link
              to="/publishing"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors"
            >
              Publish or Schedule a Reel →
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline bg-surface-container-low">
                  <th className="px-6 py-3 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                    Video &amp; Caption
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                    Publish Type
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                    Scheduled / Published Time
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                    IG Media ID
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-on-surface-variant whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-6 py-3 text-xs font-semibold text-on-surface-variant text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {jobs.map((job) => (
                  <tr
                    key={job._id}
                    className="hover:bg-surface-container-low transition-colors"
                  >
                    <td className="px-6 py-3.5 max-w-xs">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-sm text-on-surface truncate">
                          {job.videoTitle || 'Untitled Reel'}
                        </span>
                        <span className="text-xs text-on-surface-variant truncate">
                          {job.caption || 'No caption provided'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          PUBLISH_TYPE_BADGE[job.publishType] || PUBLISH_TYPE_BADGE.manual
                        }`}
                      >
                        {job.publishType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs font-medium text-on-surface whitespace-nowrap tabular-nums">
                        {formatTimestamp(job)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                        {job.instagramMediaId || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          STATUS_BADGE[job.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="View Details"
                          aria-label={`View ${job.videoTitle}`}
                          onClick={() => setSelectedJob(job)}
                          className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {job.status === 'scheduled' && (
                          <button
                            type="button"
                            title="Cancel Scheduled Post"
                            disabled={busyJobId === job._id}
                            aria-label={`Cancel ${job.videoTitle}`}
                            onClick={() => handleCancel(job._id)}
                            className="w-8 h-8 rounded-lg bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-on-error-container inline-flex items-center justify-center transition-colors disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}

                        {job.status === 'failed' && (
                          <button
                            type="button"
                            title="Retry Publish"
                            disabled={busyJobId === job._id}
                            aria-label={`Retry ${job.videoTitle}`}
                            onClick={() => handleRetry(job._id)}
                            className="w-8 h-8 rounded-lg bg-surface-container hover:bg-primary text-on-surface-variant hover:text-on-primary inline-flex items-center justify-center transition-colors disabled:opacity-50"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Job Details Modal */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-surface border border-outline p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-lg text-on-surface">
                {selectedJob.videoTitle || 'Publish Job Details'}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="w-8 h-8 rounded-lg bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline p-4 flex flex-col gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Status</span>
                <span className="font-semibold text-on-surface capitalize">{selectedJob.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Publish Type</span>
                <span className="font-semibold text-on-surface capitalize">
                  {selectedJob.publishType}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">IG Media ID</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {selectedJob.instagramMediaId || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Attempts</span>
                <span className="font-semibold text-on-surface tabular-nums">
                  {selectedJob.attemptCount || 0} / 3
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface-variant">Caption</span>
              <p className="text-sm text-on-surface bg-background rounded-lg border border-outline p-3 whitespace-pre-wrap">
                {selectedJob.caption || 'No caption'}
              </p>
            </div>

            {selectedJob.hashtags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedJob.hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container text-[11px] font-medium"
                  >
                    {tag.startsWith('#') ? tag : `#${tag}`}
                  </span>
                ))}
              </div>
            )}

            {selectedJob.errorMessage && (
              <div className="rounded-lg bg-error-container/60 border border-error/40 p-3 text-xs text-on-error-container">
                <strong>Error:</strong> {selectedJob.errorMessage}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default History;
