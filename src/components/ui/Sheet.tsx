import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CloseIcon } from '@/components/icons';
import Button from './Button';

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
}

// Panel geser dari bawah di HP, dialog di tengah pada layar lebar. <dialog> bawaan browser sudah
// mengurus fokus, tombol Esc, dan menutup akses ke halaman di belakangnya.
export default function Sheet({ open, title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      class="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl bg-surface p-0 text-ink shadow-card-hover backdrop:bg-ink/50 sm:m-auto sm:max-w-lg sm:rounded-2xl"
    >
      {open && (
        <>
          <div class="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface py-2 pl-4 pr-2">
            <h2 class="text-base font-semibold">{title}</h2>
            <Button variant="ghost" size="sm" aria-label="Tutup" onClick={onClose}>
              <CloseIcon class="size-5" />
            </Button>
          </div>
          <div class="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
        </>
      )}
    </dialog>
  );
}
