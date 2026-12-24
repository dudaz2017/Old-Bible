import { useEffect, useState } from 'react';
import { ConfirmRequest } from '../types';

interface ConfirmDialogProps {
  request: ConfirmRequest | null;
  onClose: () => void;
}

export function ConfirmDialog({ request, onClose }: ConfirmDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setIsSubmitting(false);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [request, isSubmitting, onClose]);

  if (!request) return null;

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await request.onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete this action.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#3A404B] bg-[#262A31] p-6 shadow-2xl">
        <h2
          id="confirm-dialog-title"
          className="font-display text-lg font-semibold tracking-tight text-[#F3F5F7]"
        >
          {request.title}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#B5BDC9]">
          {request.description}
        </p>

        {error && (
          <p role="alert" className="mt-3 text-sm text-[#FCA5A5]">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[#454C59] bg-[#202328] px-4 text-sm font-medium text-[#E5E8ED] transition-colors hover:border-[#7B8494] hover:bg-[#2F343D] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
              request.tone === 'danger'
                ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                : 'bg-[#F3F5F7] text-[#16191D] hover:bg-white'
            }`}
          >
            {isSubmitting ? 'Saving...' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
