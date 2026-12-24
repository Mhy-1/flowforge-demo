'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type ModalProps = { title: string; onClose: () => void; children: ReactNode; sheet?: boolean };
export function Modal({ title, onClose, children, sheet = false }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = previous;
    };
  }, []);
  useEffect(() => {
    if (!sheet) return;
    const media = matchMedia('(min-width:1024px)');
    const resize = () => {
      if (media.matches) onClose();
    };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, [sheet, onClose]);
  return (
    <dialog
      ref={dialog}
      dir="rtl"
      aria-labelledby={label}
      className={'libraryModal' + (sheet ? ' mobileSheet' : '')}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section>
        <div className="modalHead">
          <h2 id={label}>{title}</h2>
          <button onClick={onClose} aria-label="إغلاق">
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
