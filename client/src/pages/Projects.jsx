import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderOpen,
  Plus,
  Search,
  Film,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import projectService from '../services/projectService';
import ProjectModal from '../components/ProjectModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return 'Just now';
  const date = new Date(dateValue);
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSeconds) || diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} min${diffMinutes === 1 ? '' : 's'} ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString();
};

const getLanguageBadgeClass = (language) => {
  if (language === 'Telugu') {
    return 'bg-warning-container text-on-warning-container';
  }
  return 'bg-info-container text-on-info-container';
};

const getTypeBadgeClass = (projectType) => {
  if (projectType === 'image-to-video') {
    return 'bg-surface-container-high text-on-surface';
  }
  return 'bg-info-container text-on-info-container';
};

const getStatusBadgeClass = (status) => {
  if (status === 'completed') {
    return 'bg-success-container text-on-success-container';
  }
  if (status === 'archived') {
    return 'bg-surface-container-high text-on-surface-variant';
  }
  return 'bg-primary-container text-on-primary-container';
};

const Projects = () => {
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 6,
    totalItems: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [languageFilter, setLanguageFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await projectService.getProjects({
        page: pagination.page,
        limit: pagination.limit,
        search: debouncedSearch || undefined,
        language: languageFilter !== 'All' ? languageFilter : undefined,
        projectType: typeFilter !== 'All' ? typeFilter : undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      });

      if (res.success && res.data) {
        setProjects(res.data.items || []);
        if (res.data.pagination) {
          setPagination((prev) => ({ ...prev, ...res.data.pagination }));
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, debouncedSearch, languageFilter, typeFilter, statusFilter]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleOpenCreate = () => {
    setEditingProject(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (project) => {
    setEditingProject(project);
    setModalOpen(true);
  };

  const handleSaveProject = async (payload) => {
    setSaving(true);
    try {
      if (editingProject) {
        await projectService.updateProject(editingProject._id, payload);
      } else {
        await projectService.createProject(payload);
      }
      setModalOpen(false);
      setEditingProject(null);
      await fetchProjects();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await projectService.deleteProject(deleteTarget._id);
      setDeleteTarget(null);
      if (projects.length === 1 && pagination.page > 1) {
        setPagination((prev) => ({ ...prev, page: prev.page - 1 }));
      } else {
        await fetchProjects();
      }
    } catch (err) {
      setError(err.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const handleFilterChange = (setter) => (e) => {
    setter(e.target.value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const startItem = pagination.totalItems === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.page * pagination.limit, pagination.totalItems);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    languageFilter !== 'All' ||
    typeFilter !== 'All' ||
    statusFilter !== 'All';

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setLanguageFilter('All');
    setTypeFilter('All');
    setStatusFilter('All');
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  return (
    <div className="p-8 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[34px] tracking-tight text-on-background">
            Project Library
          </h1>
          <p className="text-sm text-on-surface-variant">
            Manage your video creation projects and generated clips
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors shadow-lg shadow-primary/20 shrink-0"
        >
          <Plus className="w-[18px] h-[18px]" />
          <span>New Project</span>
        </button>
      </section>

      {/* Filter & Search Bar */}
      <section
        aria-label="Filter projects"
        className="rounded-xl bg-surface border border-outline p-4 flex flex-wrap items-center justify-between gap-4"
      >
        <label className="relative flex items-center flex-1 min-w-[260px] max-w-md">
          <span className="sr-only">Search projects by title</span>
          <Search className="w-[18px] h-[18px] text-on-surface-variant absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by title..."
            className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm pl-9 pr-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
          />
        </label>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold text-on-surface-variant">Language</span>
            <select
              value={languageFilter}
              onChange={handleFilterChange(setLanguageFilter)}
              className="rounded-lg bg-background border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="All">All</option>
              <option value="English">English</option>
              <option value="Telugu">Telugu</option>
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold text-on-surface-variant">Type</span>
            <select
              value={typeFilter}
              onChange={handleFilterChange(setTypeFilter)}
              className="rounded-lg bg-background border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="All">All</option>
              <option value="text-to-video">Text-to-Video</option>
              <option value="image-to-video">Image-to-Video</option>
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold text-on-surface-variant">Status</span>
            <select
              value={statusFilter}
              onChange={handleFilterChange(setStatusFilter)}
              className="rounded-lg bg-background border border-outline text-on-surface text-[13px] py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="All">All</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-error-container border border-error/40 px-4 py-3 flex items-center gap-3 text-on-error-container text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-48 rounded-xl bg-surface border border-outline p-5 flex flex-col justify-between animate-pulse"
            >
              <div className="space-y-3">
                <div className="h-5 w-2/3 rounded bg-surface-container-high" />
                <div className="h-3.5 w-full rounded bg-surface-container-high" />
                <div className="h-3.5 w-4/5 rounded bg-surface-container-high" />
              </div>
              <div className="h-8 border-t border-outline pt-3 flex justify-between items-center">
                <div className="h-3 w-20 rounded bg-surface-container-high" />
                <div className="h-6 w-24 rounded bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        /* Empty State */
        <div className="p-12 rounded-2xl bg-surface border border-outline text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-surface-container-high text-on-surface-variant flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-on-surface">
              {hasActiveFilters ? 'No Matching Projects' : 'No Projects Yet'}
            </h3>
            <p className="text-xs text-on-surface-variant max-w-md mx-auto">
              {hasActiveFilters
                ? 'Try clearing your search or filter criteria to view all video projects.'
                : 'Create your first video project to organize prompts, Telugu or English narration, and generated clips.'}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-container-high hover:bg-outline-variant text-on-surface text-xs font-semibold transition-colors"
            >
              Clear Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Project</span>
            </button>
          )}
        </div>
      ) : (
        /* 3-Column Project Card Grid */
        <section
          aria-label="Projects"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch"
        >
          {projects.map((project) => (
            <article
              key={project._id}
              className="h-full rounded-xl bg-surface border border-outline hover:border-outline-variant p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="flex flex-col gap-3">
                <header className="flex flex-col gap-1.5">
                  <h2 className="text-base font-semibold text-on-surface truncate" title={project.title}>
                    {project.title}
                  </h2>
                  <p className="text-[13px] text-on-surface-variant line-clamp-2 min-h-[38px]">
                    {project.description || 'No description added yet.'}
                  </p>
                </header>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getLanguageBadgeClass(
                      project.language
                    )}`}
                  >
                    {project.language}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getTypeBadgeClass(
                      project.projectType
                    )}`}
                  >
                    {project.projectType}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getStatusBadgeClass(
                      project.status
                    )}`}
                  >
                    {project.status}
                  </span>
                </div>
              </div>

              <footer className="pt-3 border-t border-outline flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                  {formatRelativeTime(project.updatedAt || project.createdAt)}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/studio?projectId=${project._id}`)}
                    aria-label={`Open ${project.title} in Studio`}
                    title="Open in Studio"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container-high hover:bg-primary text-on-surface hover:text-on-primary transition-colors"
                  >
                    <Film className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(project)}
                    aria-label={`Edit ${project.title}`}
                    title="Edit Project"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(project)}
                    aria-label={`Delete ${project.title}`}
                    title="Delete Project"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-on-error-container transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </section>
      )}

      {/* Bottom Pagination Bar */}
      {pagination.totalItems > 0 && (
        <nav
          aria-label="Pagination"
          className="pt-2 flex flex-wrap items-center justify-between gap-4"
        >
          <p className="text-[13px] text-on-surface-variant tabular-nums">
            Showing {startItem}&ndash;{endItem} of {pagination.totalItems} project
            {pagination.totalItems === 1 ? '' : 's'}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline text-xs font-semibold transition-colors ${
                pagination.page <= 1
                  ? 'bg-surface text-on-surface-variant opacity-50 cursor-not-allowed'
                  : 'bg-surface hover:bg-surface-container-high text-on-surface'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {Array.from({ length: pagination.totalPages }, (_, idx) => idx + 1).map((pageNum) => {
              const current = pageNum === pagination.page;
              return (
                <button
                  key={pageNum}
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => setPagination((prev) => ({ ...prev, page: pageNum }))}
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    current
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface hover:bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}

            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline text-xs font-semibold transition-colors ${
                pagination.page >= pagination.totalPages
                  ? 'bg-surface text-on-surface-variant opacity-50 cursor-not-allowed'
                  : 'bg-surface hover:bg-surface-container-high text-on-surface'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}

      {/* Create / Edit Project Modal */}
      <ProjectModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleSaveProject}
        initialProject={editingProject}
        saving={saving}
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        project={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        deleting={deleting}
      />
    </div>
  );
};

export default Projects;
