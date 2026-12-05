import React from 'react';
import { Trash2, X } from 'lucide-react';

const DeleteConfirmModal = ({ isOpen, project, onClose, onConfirm, deleting = false }) => {
  if (!isOpen || !project) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-surface border border-outline overflow-hidden shadow-2xl"
      >
        <header className="px-6 py-4 border-b border-outline flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-error-container text-on-error-container flex items-center justify-center">
              <Trash2 className="w-[18px] h-[18px]" />
            </div>
            <h2 id="delete-modal-title" className="font-headline text-lg text-on-surface">
              Delete Project
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-6 space-y-2">
          <p className="text-sm text-on-surface">
            Are you sure you want to delete <span className="font-semibold">&ldquo;{project.title}&rdquo;</span>?
          </p>
          <p className="text-xs text-on-surface-variant">
            This action will permanently remove the project metadata from your library.
          </p>
        </div>

        <footer className="px-6 py-4 bg-surface-container-low border-t border-outline flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 rounded-lg bg-surface hover:bg-surface-container-high border border-outline text-on-surface text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="px-4 py-2 rounded-lg bg-error hover:opacity-90 text-white text-sm font-semibold transition-opacity disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete Project'}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default DeleteConfirmModal;
