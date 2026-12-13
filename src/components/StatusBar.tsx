import { useEffect, useState } from 'react';
import { Cloud, CloudOff, HardDrive, Layers, Ruler, Timer, Undo2, Weight } from 'lucide-react';
import { useStore } from '../store';
import type { Computed } from '../lib/calc';
import { plural } from '../lib/plural';
import { fmt } from '../lib/cut';

/** Нижняя строка: всегда видно, что считается и всё ли сохранено. */
export default function StatusBar({ c, ms }: { c: Computed; ms: number }) {
  const { lastSavedAt, history, saved, user, openCloudId, cloudRev, cloudBusy } = useStore();
  // Date.now() в начальном состоянии — нестабильное значение при повторном рендере:
  // ставим часы в эффекте, чтобы рендер оставался чистым
  const [now, setNow] = useState(0);
  // офлайн: на площадке связи нет, и «сохранено в браузере» должно честно
  // говорить, что данные локальные до появления сети
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine !== false);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const ago = (() => {
    if (!lastSavedAt) return '—';
    const s = Math.round((now - lastSavedAt) / 1000);
    if (s < 10) return 'только что';
    if (s < 60) return `${s} с назад`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m} ${plural(m, 'минуту', 'минуты', 'минут')} назад`;
    const h = Math.round(m / 60);
    return `${h} ${plural(h, 'час', 'часа', 'часов')} назад`;
  })();

  const items = [
    { icon: <Layers size={11} />, v: `${c.totals.lumber} ${plural(c.totals.lumber, 'доска', 'доски', 'досок')} · ${c.totals.sheets} ${plural(c.totals.sheets, 'лист', 'листа', 'листов')}` },
    { icon: <Ruler size={11} />, v: `${fmt(c.totals.volumeWithWaste, 2)} м³` },
    { icon: <Weight size={11} />, v: `${fmt(c.totals.weight / 1000, 2)} т` },
    { icon: <Timer size={11} />, v: `${ms} мс`, title: 'Время пересчёта' },
    ...(openCloudId ? [{ icon: <Cloud size={11} />, v: `облако v${cloudRev}`, title: 'Версия проекта в облаке' }] : []),
  ];

  return (
    <footer
      className="no-print hidden h-7 shrink-0 items-center gap-3 overflow-hidden border-t px-3 text-[11px] font-semibold sm:flex"
      style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg) 90%, transparent)', color: 'var(--text-mute)' }}
    >
      {!online ? (
        <span className="flex items-center gap-1" style={{ color: 'var(--warn)' }} title="Нет сети — проект хранится в браузере">
          <CloudOff size={11} /> Офлайн · в браузере
        </span>
      ) : (
        <span className="flex items-center gap-1" style={{ color: openCloudId ? 'var(--accent)' : 'var(--good)' }}>
          <Cloud size={11} /> {cloudBusy ? 'Сохраняем…' : openCloudId ? 'В облаке' : 'Сохранено в браузере'}
        </span>
      )}
      {user && (
        <span className="hidden items-center gap-1 sm:flex" title={`${user.name} · ${user.org?.name ?? ''}`}>
          {user.name.split(' ')[0]}
        </span>
      )}
      <span className="hidden items-center gap-1 sm:flex">
        <HardDrive size={11} /> {saved.length} {saved.length === 1 ? 'проект' : 'проектов'}
      </span>
      {history.past.length > 0 && (
        <span className="hidden items-center gap-1 md:flex">
          <Undo2 size={11} /> {history.past.length} шагов назад
        </span>
      )}
      {items.map((i) => (
        <span key={i.v} className="hidden items-center gap-1 lg:flex tnum" title={i.title}>
          {i.icon}
          {i.v}
        </span>
      ))}
      <span className="ml-auto flex items-center gap-2">
        <span className="hidden sm:inline">Сохранено {ago}</span>
        <span className="chip" style={{ padding: '0 6px', fontSize: 11 }}>{fmt(c.cost.perM2)} ₽/м²</span>
      </span>
    </footer>
  );
}
