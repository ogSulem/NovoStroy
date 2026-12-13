import { Clock, Cloud, Copy, FolderOpen, Layers, Plus, Trash2, X, Search, FileJson, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useModal } from '../lib/useModal';
import { DEFAULT_PROJECT } from '../lib/calc';
import { HOUSE_TEMPLATES, templateSummary } from '../lib/templates';
import { fmt, money } from '../lib/cut';

export default function ProjectGallery({ open, onClose, onCloud }: { open: boolean; onClose: () => void; onCloud?: () => void }) {
  useModal(open, onClose);
  const { saved, trash, openSaved, deleteSaved, restoreSaved, purgeSaved, duplicateSaved, load, setTab, toast, pasteJson, applyTemplate } = useStore();
  const [q, setQ] = useState('');
  const [templates, setTemplates] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return saved.filter((x) => !s || x.name.toLowerCase().includes(s));
  }, [saved, q]);

  if (!open) return null;

  const openDemo = () => {
    const p = structuredClone(DEFAULT_PROJECT);
    p.name = `Новый проект ${saved.length + 1}`;
    load(p);
    toast('Создан новый проект', 'ok');
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-[55] flex items-end justify-center p-0 sm:grid sm:place-items-center sm:p-4"
      style={{ background: 'rgba(8,6,16,.6)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Мои проекты"
    >
      <div
        className="flex w-full max-w-[760px] flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
        style={{
          background: 'var(--panel-solid)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 40px 90px -30px rgba(0,0,0,.8)',
          maxHeight: '88dvh',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
          <div>
            <h2 className="text-[15px] font-extrabold tracking-tight">Мои проекты</h2>
            <p className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              Сохраняются в браузере · занято {saved.length} из 24 мест
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="btn btn-sm" title="Импорт JSON">
              <Upload size={14} /> <span className="hidden sm:inline">Импорт</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const ok = pasteJson(await f.text());
                  if (ok) onClose();
                  e.currentTarget.value = '';
                }}
              />
            </label>
            {onCloud && (
              <button className="btn btn-sm" onClick={onCloud} title="Облако и команда">
                <Cloud size={14} /> <span className="hidden sm:inline">Облако</span>
              </button>
            )}
            <button className="btn btn-sm" onClick={() => setTemplates((v) => !v)} title="Шаблоны домов">
              <Layers size={14} /> <span className="hidden sm:inline">Шаблоны</span>
            </button>
            <button className="btn btn-primary btn-sm" onClick={openDemo}>
              <Plus size={14} /> Новый
            </button>
            <button className="btn btn-ghost btn-sm !p-1.5" onClick={onClose} aria-label="Закрыть">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b px-4 py-2.5" style={{ borderColor: 'var(--border)' }}>
          <Search size={14} style={{ color: 'var(--text-mute)' }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по названию…"
            className="w-full bg-transparent text-[12.5px] outline-none"
          />
        </div>

        {templates && (
          <div className="border-b p-3" style={{ borderColor: 'var(--border)' }}>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-mute)' }}>
                Шаблоны домов
              </div>
              <button className="btn btn-ghost btn-sm !p-1" onClick={() => setTemplates(false)} aria-label="Скрыть шаблоны">
                <X size={13} />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {HOUSE_TEMPLATES.map((t) => {
                const s = templateSummary(t);
                return (
                  <button
                    key={t.id}
                    className="rounded-xl border p-2.5 text-left transition-colors hover:border-[var(--border-strong)]"
                    style={{ borderColor: 'var(--border)' }}
                    onClick={() => {
                      applyTemplate(t.make());
                      setTab('house');
                      onClose();
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12.5px] font-extrabold">{t.name}</span>
                      <span className="chip shrink-0" style={{ fontSize: 11 }}>{t.size}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-mute)' }}>{t.note}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span style={{ color: 'var(--text-mute)' }}>{fmt(s.area)} м²</span>
                      <span className="tnum font-bold">{money(s.total)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {trash.length > 0 && (
            <details className="mb-2.5 rounded-xl border p-2.5" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
              <summary className="cursor-pointer text-[11.5px] font-extrabold" style={{ color: 'var(--text-dim)' }}>
                Корзина · {trash.length}
              </summary>
              <div className="mt-1.5 space-y-1">
                {trash.map(({ entry: t }) => (
                  <div key={t.id} className="flex items-center gap-2 border-t pt-1.5" style={{ borderColor: 'var(--border)' }}>
                    <span className="min-w-0 flex-1 truncate text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                      {t.name}
                    </span>
                    <button className="btn btn-sm !px-1.5" onClick={() => restoreSaved(t.id)} aria-label={`Вернуть «${t.name}»`}>
                      Вернуть
                    </button>
                    <button
                      className="btn btn-ghost btn-sm !p-1"
                      title="Удалить окончательно"
                      aria-label={`Удалить «${t.name}» окончательно`}
                      onClick={() => {
                        if (confirm(`Стереть «${t.name}» навсегда?`)) {
                          purgeSaved(t.id);
                          toast('Удалено окончательно', 'info');
                        }
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}

          {list.length === 0 && (
            <div className="grid place-items-center py-14 text-center">
              <FolderOpen size={28} style={{ color: 'var(--text-mute)' }} />
              <p className="mt-2 text-[13px] font-bold">Пока пусто</p>
              <p className="mt-0.5 max-w-[280px] text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                Нажмите «Сохранить» в шапке — проект появится здесь и его можно будет открыть за секунду.
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                <FileJson size={11} /> Или импортируйте JSON проекта через кнопку «Импорт».
              </p>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {list.map((x) => (
              <div
                key={x.id}
                className="group rounded-xl border p-3.5 transition-colors hover:border-[var(--border-strong)]"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <button className="min-w-0 flex-1 text-left" onClick={() => { openSaved(x.id); onClose(); setTab('house'); }}>
                    <div className="truncate text-[13px] font-extrabold">{x.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                      <Clock size={10} />
                      {new Date(x.updated).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </button>
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button className="btn btn-ghost btn-sm !p-1" title="Дублировать" aria-label="Дублировать" onClick={() => duplicateSaved(x.id)}>
                      <Copy size={12} />
                    </button>
                    <button
                      className="btn btn-ghost btn-sm !p-1"
                      title="Удалить"
                      aria-label={`Удалить «${x.name}»`}
                      onClick={() => {
                        deleteSaved(x.id);
                        toast('Проект в корзине — вернуть можно из «Отменённых»', 'info');
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="chip">{fmt(x.area)} м²</span>
                  <span className="tnum text-[12px] font-extrabold">{money(x.total)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
