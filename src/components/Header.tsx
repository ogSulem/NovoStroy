import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Cloud,
  Download,
  FolderOpen,
  Moon,
  MoreHorizontal,
  Printer,
  Redo2,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { useStore } from '../store';
import { money } from '../lib/cut';
import { encodeProject } from '../lib/link';
import { useModal } from '../lib/useModal';
import ConfirmDialog from './ConfirmDialog';

export function Header({
  computedTotal,
  onExport,
  onPrint,
  onHome,
  onGallery,
  onPalette,
  onCloud,
}: {
  computedTotal: number;
  onExport: () => void;
  onPrint: () => void;
  onHome: () => void;
  onGallery: () => void;
  onPalette: () => void;
  onCloud: () => void;
}) {
  const { project, theme, setTheme, setProject, reset, undo, redo, history, saveCurrent, toast, user, saveToCloud, cloudBusy, openCloudId, setTab } =
    useStore();
  const [copied, setCopied] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [mac, setMac] = useState(false);
  const [menu, setMenu] = useState(false);
  // сброс — только после подтверждения: одно нажатие не должно стирать конфигурацию
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);

  useEffect(() => {
    if (!savedFlash) return;
    const t = setTimeout(() => setSavedFlash(false), 1500);
    return () => clearTimeout(t);
  }, [savedFlash]);

  const copyLink = async () => {
    // ссылка работает и из подпапки (GitHub Pages), и с корня домена
    const url = `${location.origin}${location.pathname}#p=${encodeProject(project)}`;
    // прокси и мессенджеры режут длинные адреса: предупреждаем, а не отдаём битую ссылку
    if (url.length > 60000) {
      toast('Проект слишком большой для ссылки — сохраните его в облаке и отправьте /share/…', 'warn');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast('Ссылка на проект скопирована', 'ok');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Браузер не дал доступ к буферу обмена', 'warn');
    }
  };

  useModal(menu, () => setMenu(false));

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  return (
    <header
      className="no-print relative z-20 flex h-14 shrink-0 items-center gap-2 border-b px-2.5 sm:px-4"
      style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg-soft) 88%, transparent)', backdropFilter: 'blur(18px)' }}
    >
      {/* логотип: одна и та же плашка на телефоне и на десктопе */}
      <button
        onClick={onHome}
        title="На главный экран"
        aria-label="На главный экран — NovoStroy"
        className="flex h-9 shrink-0 items-center gap-2 rounded-[10px] px-1 transition-colors hover:bg-[var(--panel-2)] md:px-1.5"
      >
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white"
          style={{
            background: 'linear-gradient(160deg, color-mix(in oklab, var(--accent-2) 82%, white 18%), var(--accent-2))',
            boxShadow: '0 6px 14px -10px var(--accent-2), inset 0 1px 0 rgba(255,255,255,.28)',
          }}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            {/* двускатная кровля — знак конструктора, а не «иконка домика» */}
            <path d="M2.6 11.2 12 3.4l9.4 7.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 3.4v17.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
            <path d="M5.4 9.4v10.9M18.6 9.4v10.9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M3 20.6h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".8" />
          </svg>
        </span>
        <span className="hidden text-[14px] font-extrabold tracking-[-0.02em] sm:block">NovoStroy</span>
      </button>

      <div className="h-6 w-px shrink-0" style={{ background: 'var(--border)' }} />

      {/* название проекта — редактируется прямо здесь */}
      <label className="group flex min-w-0 flex-1 items-center gap-1.5 rounded-[10px] px-1 transition-colors hover:bg-[var(--panel-2)] focus-within:bg-[var(--panel-2)] md:max-w-[340px] md:flex-none">
        <span className="sr-only">Название проекта</span>
        <input
          className="min-w-0 flex-1 truncate border-0 bg-transparent px-1.5 py-1 text-[13.5px] font-extrabold tracking-tight outline-none"
          value={project.name}
          onChange={(e) => setProject((p) => void (p.name = e.target.value))}
          aria-label="Название проекта"
        />
        <Pencil size={12} className="mr-1 opacity-0 transition-opacity group-hover:opacity-60" />
      </label>

      <div className="ml-auto flex items-center gap-1">
        <button
          onClick={() => setTab('estimate')}
          className="hdr-cost mr-0.5 flex min-h-9 items-center gap-1.5 rounded-[10px] border px-2.5 transition-colors hover:border-[var(--border-strong)]"
          style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}
          title="Итого по смете — открыть расчёт"
          aria-label={`Итого по смете ${money(computedTotal)} — открыть расчёт`}
        >
          <span className="tnum text-[12.5px] font-extrabold tracking-[-0.01em]">{money(computedTotal)}</span>
          <span className="hidden text-[11px] font-semibold lg:inline" style={{ color: 'var(--text-mute)' }}>
            итого
          </span>
        </button>

        <div className="hidden items-center gap-0.5 rounded-[11px] border p-0.5 md:flex" style={{ borderColor: 'var(--border)' }}>
          <button className="btn btn-ghost btn-sm !p-2" onClick={undo} disabled={!canUndo} title={`Отменить ${mac ? '⌘Z' : 'Ctrl+Z'}`} aria-label="Отменить" style={{ opacity: canUndo ? 1 : 0.35 }}>
            <Undo2 size={15} />
          </button>
          <button className="btn btn-ghost btn-sm !p-2" onClick={redo} disabled={!canRedo} title={`Повторить ${mac ? '⇧⌘Z' : 'Ctrl+Shift+Z'}`} aria-label="Повторить" style={{ opacity: canRedo ? 1 : 0.35 }}>
            <Redo2 size={15} />
          </button>
        </div>

        {/* один поиск на всё приложение: иконка на телефоне, строка с ⌘K на десктопе —
            это один и тот же элемент, поэтому дублей в интерфейсе нет */}
        <button
          className="flex min-h-9 items-center gap-2 rounded-[10px] border px-2 text-[12px] font-medium transition-colors hover:border-[var(--border-strong)] md:min-h-8 md:px-2.5"
          style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text-mute)' }}
          onClick={onPalette}
          title={mac ? 'Найти и выполнить — ⌘K' : 'Найти и выполнить — Ctrl K'}
          aria-label="Найти и выполнить команду"
        >
          <Search size={16} className="md:h-3.5 md:w-3.5" />
          <span className="hidden md:inline">Поиск</span>
          <kbd
            className="ml-1 hidden rounded-[5px] border px-1 py-px text-[11px] font-semibold md:inline-block"
            style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
          >
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>

        {/* облако — отдельной кнопкой, чтобы поиск не открывал два разных окна */}
        <button
          className="btn btn-ghost btn-sm relative hidden !p-2 md:inline-flex"
          onClick={onCloud}
          title={user ? `Облако: ${user.org?.name ?? ''} · ${user.name}` : 'Облако и команда'}
          aria-label={user ? 'Облако и команда' : 'Облако'}
        >
          <Cloud size={16} />
          <span
            className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
            style={{ background: user ? (openCloudId ? 'var(--accent)' : 'var(--good)') : 'var(--text-mute)' }}
          />
        </button>

        <button className="btn btn-ghost btn-sm hidden sm:inline-flex" onClick={onGallery} title="Мои проекты (⌘O)" aria-label="Мои проекты">
          <FolderOpen size={16} />
        </button>

        <button
          className="btn btn-sm hidden sm:inline-flex"
          onClick={() => {
            if (user) {
              void saveToCloud().then((ok) => setSavedFlash(ok));
            } else {
              saveCurrent();
            }
            setSavedFlash(true);
          }}
          disabled={cloudBusy}
          title={user ? 'Сохранить в облако (⌘S)' : `Сохранить в браузере (${mac ? '⌘S' : 'Ctrl+S'})`}
          aria-label={user ? 'Сохранить в облако' : 'Сохранить проект'}
        >
          {savedFlash ? <Check size={15} /> : <Save size={15} />}
          <span className="hidden md:inline">{savedFlash ? 'Сохранено' : 'Сохранить'}</span>
        </button>

        <button className="btn btn-primary btn-sm hidden sm:inline-flex" onClick={onExport} aria-label="Экспорт проекта">
          <Download size={15} />
          <span className="hidden sm:inline">Экспорт</span>
        </button>

        <button
          className="btn btn-sm hidden sm:inline-flex"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title="Сменить тему"
          aria-label="Сменить тему"
          style={{ paddingInline: 9 }}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* на телефоне всё «редкое» прячем в меню: кнопка подписана,
            чтобы «три точки» не выглядели загадкой */}
        <button
          className="btn btn-sm sm:hidden !px-2.5"
          onClick={() => setMenu(true)}
          title="Ещё: сохранить, проекты, ссылка, печать"
          aria-label="Дополнительные действия"
        >
          <MoreHorizontal size={16} />
          <span className="text-[12px] font-bold">Ещё</span>
        </button>
      </div>

      {menu && createPortal(
        <div
          className="fixed inset-0 z-[70] sm:hidden"
          style={{ background: 'rgba(8,6,16,.6)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMenu(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Действия с проектом"
        >
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t p-4 pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-extrabold tracking-[-0.01em]">Действия</h2>
                <p className="mt-0.5 truncate text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                  {project.name || 'Без названия'} · {project.client || 'заказчик не указан'}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm !p-2" onClick={() => setMenu(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { icon: <Save size={15} />, label: savedFlash ? 'Сохранено' : 'Сохранить', run: () => { saveCurrent(); setSavedFlash(true); } },
                { icon: <FolderOpen size={15} />, label: 'Мои проекты', run: onGallery },
                { icon: <Cloud size={15} />, label: user ? 'Облако' : 'Войти в облако', run: onCloud },
                { icon: <Share2 size={15} />, label: copied ? 'Ссылка скопирована' : 'Ссылка', run: () => void copyLink() },
                { icon: <Printer size={15} />, label: 'Печать / PDF', run: onPrint },
                { icon: <Search size={15} />, label: 'Найти и выполнить', run: onPalette },
                { icon: <Undo2 size={15} />, label: 'Отменить', run: undo },
                { icon: <Redo2 size={15} />, label: 'Повторить', run: redo },
                { icon: <Sun size={15} />, label: theme === 'dark' ? 'Светлая тема' : 'Тёмная тема', run: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
                { icon: <RotateCcw size={15} />, label: 'Сбросить проект', run: () => setConfirmReset(true) },
              ].map((a) => (
                <button
                  key={a.label}
                  className="btn min-h-11 justify-start"
                  onClick={() => {
                    setMenu(false);
                    a.run();
                  }}
                >
                  {a.icon}
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Сбросить проект?"
        detail={`Текущая конфигурация «${project.name || 'без названия'}» вернётся к демо-проекту: габариты, проёмы, цены и смета. Отменить можно кнопкой «Отменить» в шапке или ⌘Z.`}
        confirmLabel="Сбросить"
        onConfirm={() => {
          reset();
          toast('Проект сброшен к демо — вернуть можно отменой', 'info');
        }}
        onClose={() => setConfirmReset(false)}
      />
    </header>
  );
}
