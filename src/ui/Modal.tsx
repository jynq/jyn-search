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

  // The close event is async and may arrive after the dialog is reopened.
  const handleClose = () => {
    if (!ref.current?.open) onClose();
  };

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
