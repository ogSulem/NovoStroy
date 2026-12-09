import clsx from 'clsx';
import { CheckCircle2, ChevronsLeft, ChevronsRight, TriangleAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { TabId } from '../store';
import { SECTIONS, findGroupOf, findSection, stepOf } from './sections';

export type AuditState = { errors: number; warns: number };

/**
 * Левое меню приложения: этапы проекта с подписями, а не безымянные иконки.
 * Сворачивается в узкую полосу (иконки + подсказки), состояние запоминается.
 */
export default function Sidebar({
  active,
  onChange,
  projectName,
  area,
  total,
  audit,
  onAudit,
  onHome,
}: {
  active: TabId;
  onChange: (t: TabId) => void;
  projectName: string;
  area: string;
  total: string;
  audit: AuditState;
  onAudit: () => void;
  onHome: () => void;
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('novostroy-nav') === 'mini';
    } catch {
      return false; // хранилище закрыто — просто обычная ширина
    }
  });
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('novostroy-nav', next ? 'mini' : 'full');
    } catch {
      /* настройка не сохранится — не критично */
    }
  };
  const group = findGroupOf(active);
  const ok = audit.errors === 0 && audit.warns === 0;

  return (
    <aside
      className={clsx(
        'no-print hidden shrink-0 flex-col border-r transition-[width] duration-200 md:flex print:hidden',
        collapsed ? 'w-[68px]' : 'w-[248px]',
      )}
      style={{ borderColor: 'var(--border)', background: 'var(--bg-soft)' }}
      aria-label="Разделы проекта"
    >
      <div className={clsx('flex h-14 shrink-0 items-center gap-2 border-b px-3', collapsed && 'justify-center px-0')} style={{ borderColor: 'var(--border)' }}>
        <button
          onClick={onHome}
          className="flex min-w-0 items-center gap-2.5 text-left"
          title="На главный экран"
          aria-label="На главный экран"
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px]"
            style={{ background: 'var(--accent-2)', color: '#fff', boxShadow: '0 6px 16px -10px var(--accent-2)' }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
              <path d="M3.5 10.5 12 3.5l8.5 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.8 9.6V20h12.4V9.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
              <path d="M9.8 20v-5.6h4.4V20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-extrabold tracking-tight">NovoStroy</span>
              <span className="block truncate text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                каркасный конструктор
              </span>
            </span>
          )}
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {SECTIONS.map((g, gi) => (
          <div key={g.id} className={gi ? 'mt-4' : ''}>
            {!collapsed ? (
              <div className="mb-1.5 flex items-center gap-2 px-2">
                <span className="lbl" style={{ letterSpacing: '0.08em' }}>{gi + 1}. {g.label}</span>
                <span className="h-px flex-1" style={{ background: 'var(--border)' }} />
              </div>
            ) : (
              gi > 0 && <div className="mx-2 my-2 h-px" style={{ background: 'var(--border)' }} />
            )}
            <div className="space-y-0.5">
              {g.items.map((s) => {
                const on = active === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => onChange(s.id)}
                    aria-current={on ? 'page' : undefined}
                    title={collapsed ? `${s.label} — ${s.hint}` : undefined}
                    className={clsx(
                      'group relative flex min-h-9 w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition-colors',
                      collapsed && 'justify-center px-0',
                    )}
                    style={{
                      background: on ? 'var(--accent-soft)' : 'transparent',
                      color: on ? 'var(--accent)' : 'var(--text-dim)',
                    }}
                    onMouseEnter={(e) => {
                      if (!on) e.currentTarget.style.background = 'color-mix(in oklab, var(--panel-2) 70%, transparent)';
                    }}
                    onMouseLeave={(e) => {
                      if (!on) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <span className="shrink-0 [&>svg]:h-[17px] [&>svg]:w-[17px]">{s.icon}</span>
                    {!collapsed && (
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold" style={{ color: on ? 'var(--accent)' : 'var(--text)' }}>
                          {s.label}
                        </span>
                      </span>
                    )}
                    {collapsed && (
                      <span
                        className="pointer-events-none absolute left-[58px] z-40 hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold shadow-lg group-hover:block"
                        style={{ background: 'var(--panel-3)', border: '1px solid var(--border-strong)', color: 'var(--text)' }}
                      >
                        {s.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t p-2" style={{ borderColor: 'var(--border)' }}>
        {!collapsed && (
          <div className="mb-2 rounded-[10px] px-2.5 py-2" style={{ background: 'var(--panel-2)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11.5px] font-bold" style={{ color: 'var(--text-dim)' }}>
                {stepOf(active)} / 6 · {group?.label}
              </span>
              <span className="tnum shrink-0 text-[11.5px] font-extrabold">{total}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-mute)' }}>
              <span className="truncate">{projectName}</span>
              <span className="tnum shrink-0">{area}</span>
            </div>
          </div>
        )}
        <button
          onClick={onAudit}
          className={clsx('mb-1 flex min-h-9 w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--panel-2)]', collapsed && 'justify-center px-0')}
          title="Проверки проекта"
          aria-label="Проверки проекта"
        >
          <span className="shrink-0" style={{ color: ok ? 'var(--good)' : audit.errors ? 'var(--bad)' : 'var(--warn)' }}>
            {ok ? <CheckCircle2 size={16} /> : audit.errors ? <XCircle size={16} /> : <TriangleAlert size={16} />}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate text-[12px] font-bold" style={{ color: ok ? 'var(--good)' : 'var(--text-dim)' }}>
              {ok ? 'Проверки пройдены' : `${audit.errors + audit.warns} замечани${audit.errors + audit.warns === 1 ? 'е' : 'я'}`}
            </span>
          )}
        </button>
        <button
          onClick={toggle}
          className={clsx('flex min-h-9 w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--panel-2)]', collapsed && 'justify-center px-0')}
          aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
          title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
        >
          <span className="shrink-0" style={{ color: 'var(--text-mute)' }}>
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </span>
          {!collapsed && (
            <span className="truncate text-[12px] font-semibold" style={{ color: 'var(--text-mute)' }}>
              Свернуть меню
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}

export { findSection };
