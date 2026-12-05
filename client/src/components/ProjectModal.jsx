import React, { useState, useEffect } from 'react';
import { Video, X, Wand2, Image as ImageIcon, AlertCircle } from 'lucide-react';

const ProjectModal = ({ isOpen, onClose, onSubmit, initialProject = null, saving = false }) => {
  const isEditing = Boolean(initialProject);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('English');
  const [projectType, setProjectType] = useState('text-to-video');
  const [status, setStatus] = useState('active');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialProject) {
      setTitle(initialProject.title || '');
      setDescription(initialProject.description || '');
      setLanguage(initialProject.language || 'English');
      setProjectType(initialProject.projectType || 'text-to-video');
      setStatus(initialProject.status || 'active');
    } else {
      setTitle('');
      setDescription('');
      setLanguage('English');
      setProjectType('text-to-video');
      setStatus('active');
    }
    setError('');
  }, [isOpen, initialProject]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Project title is required.');
      return;
    }

    setError('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        language,
        projectType,
        ...(isEditing ? { status } : {}),
      };
      await onSubmit(payload);
    } catch (err) {
      setError(err.message || 'Unable to save project. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-surface border border-outline flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Modal Header */}
        <header className="px-6 py-5 border-b border-outline flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <h2 id="project-modal-title" className="font-headline text-xl text-on-surface">
                {isEditing ? 'Edit Video Project' : 'Create New Video Project'}
              </h2>
              <span className="text-[13px] text-on-surface-variant">AI Video Studio</span>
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
        <form id="project-modal-form" onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-error-container border border-error/40 px-3.5 py-2.5 flex items-start gap-2.5 text-on-error-container text-[13px]"
            >
              <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Project Title */}
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1 text-xs font-semibold text-on-surface">
              Project Title
              <span className="text-on-primary-container" aria-hidden="true">*</span>
            </span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Shiva Devotional Reel"
              className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm px-3.5 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
            />
          </label>

          {/* Description */}
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">Description</span>
              <span className="text-xs text-on-surface-variant">Optional</span>
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of your video concept..."
              className="w-full rounded-lg bg-background border border-outline text-on-surface placeholder-on-surface-variant text-sm px-3.5 py-2.5 resize-none focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors"
            />
          </label>

          {/* Content Language (Segmented Pill Toggle) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">Content Language</span>
            <div
              role="radiogroup"
              aria-label="Content Language"
              className="inline-grid grid-cols-2 gap-1 p-1 rounded-full bg-background border border-outline w-full"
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
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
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

          {/* Generation Method (Two Selectable Icon Cards) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">Generation Method</span>
            <div role="radiogroup" aria-label="Generation Method" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                role="radio"
                aria-checked={projectType === 'text-to-video'}
                onClick={() => setProjectType('text-to-video')}
                className={`text-left rounded-xl p-4 flex items-start gap-3 border transition-colors ${
                  projectType === 'text-to-video'
                    ? 'bg-surface-container-low border-primary'
                    : 'bg-background border-outline hover:border-outline-variant'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    projectType === 'text-to-video'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  <Wand2 className="w-5 h-5" />
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-sm font-semibold text-on-surface">Text-to-Video</span>
                  <span className="text-xs text-on-surface-variant">
                    Generate scenes directly from a prompt.
                  </span>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={projectType === 'image-to-video'}
                onClick={() => setProjectType('image-to-video')}
                className={`text-left rounded-xl p-4 flex items-start gap-3 border transition-colors ${
                  projectType === 'image-to-video'
                    ? 'bg-surface-container-low border-primary'
                    : 'bg-background border-outline hover:border-outline-variant'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    projectType === 'image-to-video'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-sm font-semibold text-on-surface">Image-to-Video</span>
                  <span className="text-xs text-on-surface-variant">
                    Animate uploaded stills into motion clips.
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Status Dropdown (Shown when editing) */}
          {isEditing && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg bg-background border border-outline text-on-surface text-sm px-3.5 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="active">active</option>
                <option value="completed">completed</option>
                <option value="archived">archived</option>
              </select>
            </label>
          )}
        </form>

        {/* Modal Footer */}
        <footer className="px-6 py-4 bg-surface-container-low border-t border-outline flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-surface hover:bg-surface-container-high border border-outline text-on-surface text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="project-modal-form"
            disabled={saving}
            className="inline-flex items-center justify-center px-5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {saving
              ? isEditing
                ? 'Saving...'
                : 'Creating...'
              : isEditing
              ? 'Save Changes'
              : 'Create Project'}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default ProjectModal;
