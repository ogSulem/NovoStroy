import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useStore } from '../store';

export default function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismissToast = useStore((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div className="no-print pointer-events-none fixed bottom-4 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => {
        const color = t.tone === 'ok' ? 'var(--good)' : t.tone === 'warn' ? 'var(--warn)' : 'var(--accent)';
        const icon = t.tone === 'ok' ? <CheckCircle2 size={14} /> : t.tone === 'warn' ? <AlertTriangle size={14} /> : <Info size={14} />;
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
            style={{
              background: 'var(--panel-solid)',
              border: `1px solid ${color}`,
              boxShadow: '0 18px 40px -20px rgba(0,0,0,.7)',
              animation: 'toastIn .22s cubic-bezier(.4,1.3,.6,1)',
            }}
          >
            <span style={{ color }}>{icon}</span>
            <span className="text-[12px] font-semibold">{t.text}</span>
            <button onClick={() => dismissToast(t.id)} style={{ color: 'var(--text-mute)' }}>
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
