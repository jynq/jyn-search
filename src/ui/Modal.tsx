import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useT } from '../i18n';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // The close event is asynchronous: after a remount it can arrive when the dialog is open again.
  const handleClose = () => {
    if (!ref.current?.open) onClose();
  };

  // `closedby` adds closing on an outside click where it is supported; Esc and the button work everywhere.
  return (
    <dialog ref={ref} className="modal" aria-labelledby={titleId} onClose={handleClose} {...{ closedby: 'any' }}>
      <header className="modal-head">
        <h1 id={titleId}>{title}</h1>
        <button type="button" className="icon-btn" autoFocus onClick={() => ref.current?.close()} aria-label={t('dialog.close')}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
