import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Calculator,
  CornerDownLeft,
  Grid2x2,
  Layers,
  PanelsTopLeft,
  Scissors,
  Search,
  Sparkles,
  Thermometer,
  Undo2,
  Redo2,
  Warehouse,
  SunMoon,
  FileText,
  Boxes,
  Activity,
  ArrowDownToLine,
} from 'lucide-react';
import { useStore, type TabId } from '../store';

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  group: string;
  run: () => void;
  keys?: string;
}

export default function CommandPalette({
  open,
  onClose,
  onPrint,
  onExport,
}: {
  open: boolean;
  onClose: () => void;
  onPrint: () => void;
  onExport: () => void;
}) {
  const { setTab, theme, setTheme, undo, redo, reset, saveCurrent, toast } = useStore();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const nav = (t: TabId, label: string, icon: React.ReactNode): Cmd => ({
    id: `nav-${t}`,
    label,
    group: 'Разделы',
    icon,
    run: () => {
      setTab(t);
      onClose();
    },
  });

  const cmds = useMemo<Cmd[]>(
    () => [
      nav('plan', 'План и чертёж', <Grid2x2 size={15} />),
      nav('house', 'Дом — габариты и каркас', <Box size={15} />),
      nav('walls', 'Стены и проёмы', <Layers size={15} />),
      nav('sheathing', 'Обшивка снаружи', <PanelsTopLeft size={15} />),
      nav('inner', 'Внутри: утепление', <Thermometer size={15} />),
      nav('floor', 'Пол и фундамент', <ArrowDownToLine size={15} />),
      nav('roof', 'Крыша', <Warehouse size={15} />),
      nav('materials', 'Материалы', <Boxes size={15} />),
      nav('cuts', 'Раскрой доски', <Scissors size={15} />),
      nav('estimate', 'Смета', <Calculator size={15} />),
      nav('tiers', 'Варианты: эконом / стандарт / премиум', <Sparkles size={15} />),
      nav('physics', 'Теплотехника и нагрузки', <Activity size={15} />),
      { id: 'undo', label: 'Отменить изменение', group: 'Действия', icon: <Undo2 size={15} />, keys: '⌘Z', run: () => { undo(); onClose(); } },
      { id: 'redo', label: 'Повторить изменение', group: 'Действия', icon: <Redo2 size={15} />, keys: '⇧⌘Z', run: () => { redo(); onClose(); } },
      { id: 'theme', label: theme === 'dark' ? 'Светлая тема' : 'Тёмная тема', group: 'Действия', icon: <SunMoon size={15} />, run: () => { setTheme(theme === 'dark' ? 'light' : 'dark'); onClose(); } },
      { id: 'save', label: 'Сохранить проект в браузере', group: 'Действия', icon: <FileText size={15} />, run: () => { saveCurrent(); onClose(); } },
      { id: 'print', label: 'Печать / PDF отчёта', group: 'Экспорт', icon: <FileText size={15} />, run: () => { onClose(); onPrint(); } },
      { id: 'export', label: 'Экспорт: CSV, JSON, GLB, ссылка', group: 'Экспорт', icon: <ArrowRight size={15} />, run: () => { onClose(); onExport(); } },
      { id: 'reset', label: 'Сбросить к демо-проекту', group: 'Опасное', icon: <Undo2 size={15} />, run: () => { reset(); toast('Проект сброшен к демо', 'info'); onClose(); } },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme, onClose],
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return cmds;
    return cmds.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(s));
  }, [cmds, q]);

  useEffect(() => {
    if (open) {
      setQ('');
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        filtered[idx]?.run();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, idx, onClose]);

  if (!open) return null;

  let lastGroup = '';

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-start justify-center p-2 pt-[8vh] sm:p-4 sm:pt-[12vh]"
      style={{ background: 'rgba(8,6,16,.55)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Команды и переходы"
    >
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-2xl"
        style={{ background: 'var(--panel-solid)', border: '1px solid var(--border-strong)', boxShadow: '0 40px 90px -30px rgba(0,0,0,.8)', maxHeight: '84dvh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
          <Search size={16} style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            placeholder="Перейти, отменить, экспортировать…" aria-label="Команда или запрос"
            className="w-full bg-transparent text-[13.5px] font-medium outline-none"
          />
          <span className="rounded-md px-1.5 py-0.5 text-[11px] font-bold" style={{ background: 'var(--panel-2)', color: 'var(--text-mute)' }}>esc</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <div className="px-3 py-6 text-center text-[12px]" style={{ color: 'var(--text-mute)' }}>Ничего не нашлось</div>
          )}
          {filtered.map((c, i) => {
            const showGroup = c.group !== lastGroup;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {showGroup && (
                  <div className="lbl px-2.5 pb-1 pt-2" style={{ fontSize: 10.5 }}>{c.group}</div>
                )}
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={c.run}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left"
                  style={{ background: i === idx ? 'var(--accent-soft)' : 'transparent' }}
                >
                  <span style={{ color: i === idx ? 'var(--accent)' : 'var(--text-mute)' }}>{c.icon}</span>
                  <span className="flex-1 text-[12.5px] font-semibold">{c.label}</span>
                  {c.keys && (
                    <span className="rounded px-1.5 py-0.5 text-[11px] font-bold" style={{ background: 'var(--panel-2)', color: 'var(--text-mute)' }}>{c.keys}</span>
                  )}
                  {i === idx && <CornerDownLeft size={13} style={{ color: 'var(--accent)' }} />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t px-3 py-2 text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--text-mute)' }}>
          <span>↑↓ выбрать · Enter выполнить</span>
          <span>NovoStroy · ⌘K или /</span>
        </div>
      </div>
    </div>
  );
}
