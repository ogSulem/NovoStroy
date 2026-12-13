import { AlertTriangle } from 'lucide-react';
import { useModal } from '../lib/useModal';

/**
 * Подтверждение опасного действия.
 *
 * Раньше «Сбросить проект» срабатывал сразу: одно случайное нажатие в меню —
 * и конфигурация заказчика потеряна (отмена есть, но никто про неё не помнит).
 * Теперь перед сбросом — диалог с явным последствием и кнопкой «Отмена».
 */
export default function ConfirmDialog({
  open,
  title,
  detail,
  confirmLabel = 'Продолжить',
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  detail: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useModal(open, onClose);
  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[75] flex items-end justify-center p-0 sm:grid sm:place-items-center sm:p-4"
      style={{ background: 'rgba(8,6,16,.62)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="card w-full max-w-[400px] overflow-hidden rounded-b-none sm:rounded-3xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2.5 p-4 pb-2">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px]"
            style={{ background: 'color-mix(in oklab, var(--warn) 14%, transparent)', color: 'var(--warn)' }}
          >
            <AlertTriangle size={16} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-extrabold tracking-tight">{title}</h2>
            <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              {detail}
            </p>
          </div>
        </div>
        <div className="flex gap-2 p-3 pt-1.5">
          <button className="btn btn-sm min-h-10 flex-1" onClick={onClose} autoFocus>
            Отмена
          </button>
          <button
            className="btn btn-sm min-h-10 flex-1"
            style={{ background: 'var(--warn)', color: '#231a05', borderColor: 'transparent' }}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
