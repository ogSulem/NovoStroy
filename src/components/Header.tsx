import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  FolderOpen,
  Moon,
  MoreVertical,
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

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);

  useEffect(() => {
    if (!savedFlash) return;
    const t = setTimeout(() => setSavedFlash(false), 1500);
    return () => clearTimeout(t);
  }, [savedFlash]);

  const copyLink = async () => {
    const data = btoa(unescape(encodeURIComponent(JSON.stringify(project))));
    // ссылка работает и из подпапки (GitHub Pages), и с корня домена
    const url = `${location.origin}${location.pathname}#p=${data}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast('Ссылка на проект скопирована', 'ok');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Браузер не дал доступ к буферу обмена', 'warn');
    }
  };

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  return (
    <header
      className="no-print relative z-20 flex h-14 shrink-0 items-center gap-2 border-b px-2.5 sm:px-4"
      style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg-soft) 88%, transparent)', backdropFilter: 'blur(18px)' }}
    >
      {/* на телефоне лого не нужно — там нижняя навигация; оставляем только название проекта */}
      <button
        onClick={onHome}
        title="На главный экран"
        aria-label="На главный экран"
        className="hidden h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white transition-opacity hover:opacity-90 md:grid"
        style={{ background: 'var(--accent-2)' }}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
          <path d="M3.5 10.5 12 3.5l8.5 7" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.8 9.6V20h12.4V9.6" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
          <path d="M9.8 20v-5.6h4.4V20" stroke="white" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="hidden h-6 w-px md:block" style={{ background: 'var(--border)' }} />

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
          className="hdr-cost mr-0.5 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors hover:border-[var(--border-strong)]"
          style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}
          title="Итого по смете — открыть расчёт"
          aria-label={`Итого по смете ${money(computedTotal)} — открыть расчёт`}
        >
          <span className="tnum text-[12.5px] font-extrabold">{money(computedTotal)}</span>
          <span className="hidden text-[11px] font-semibold lg:inline" style={{ color: 'var(--text-mute)' }}>
            итого
          </span>
        </button>

        <button
          className="btn btn-ghost btn-sm !p-2 md:hidden"
          onClick={onPalette}
          title="Найти и выполнить"
          aria-label="Найти и выполнить команду"
        >
          <Search size={17} />
        </button>

        <div className="hidden items-center gap-0.5 rounded-[11px] border p-0.5 md:flex" style={{ borderColor: 'var(--border)' }}>
          <button className="btn btn-ghost btn-sm !px-1.5 !py-1" onClick={undo} disabled={!canUndo} title={`Отменить ${mac ? '⌘Z' : 'Ctrl+Z'}`} aria-label="Отменить" style={{ opacity: canUndo ? 1 : 0.35 }}>
            <Undo2 size={14} />
          </button>
          <button className="btn btn-ghost btn-sm !px-1.5 !py-1" onClick={redo} disabled={!canRedo} title={`Повторить ${mac ? '⇧⌘Z' : 'Ctrl+Shift+Z'}`} aria-label="Повторить" style={{ opacity: canRedo ? 1 : 0.35 }}>
            <Redo2 size={14} />
          </button>
        </div>

        <button
          className="btn btn-ghost btn-sm relative !px-2"
          onClick={user ? onCloud : onPalette}
          title={user ? `Облако: ${user.org?.name ?? ''} · ${user.name}` : 'Найти и выполнить команду'}
          aria-label={user ? 'Облако и команда' : 'Команды'}
        >
          <Search size={16} />
          {user && (
            <span
              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
              style={{ background: openCloudId ? 'var(--accent)' : 'var(--good)' }}
            />
          )}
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

        <button className="btn btn-primary btn-sm" onClick={onExport} aria-label="Экспорт проекта">
          <Download size={15} />
          <span className="hidden sm:inline">Экспорт</span>
        </button>

        <button
          className="btn btn-sm"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title="Сменить тему"
          aria-label="Сменить тему"
          style={{ paddingInline: 9 }}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* на телефоне всё «редкое» прячем в меню */}
        <button
          className="btn btn-sm sm:hidden"
          onClick={() => setMenu(true)}
          title="Ещё"
          aria-label="Дополнительные действия"
          style={{ paddingInline: 9 }}
        >
          <MoreVertical size={16} />
        </button>
      </div>

      {menu && (
        <div
          className="fixed inset-0 z-[70] sm:hidden"
          style={{ background: 'rgba(8,6,16,.6)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMenu(false)}
          role="dialog"
          aria-label="Действия с проектом"
        >
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t p-4 pb-[calc(18px+env(safe-area-inset-bottom,0px))]"
            style={{ background: 'var(--bg-soft)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-extrabold tracking-tight">{project.name || 'Без названия'}</h2>
                <p className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                  {project.client || 'Заказчик не указан'}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm !p-2" onClick={() => setMenu(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <input
              className="field mb-2"
              value={project.name}
              onChange={(e) => setProject((p) => void (p.name = e.target.value))}
              aria-label="Название проекта"
              placeholder="Название проекта"
            />
            <div className="grid grid-cols-2 gap-2">
              {[
                { icon: <Save size={15} />, label: savedFlash ? 'Сохранено' : 'Сохранить', run: () => { saveCurrent(); setSavedFlash(true); } },
                { icon: <FolderOpen size={15} />, label: 'Мои проекты', run: onGallery },
                { icon: <Search size={15} />, label: 'Найти и выполнить', run: onPalette },
                { icon: <Cloud size={15} />, label: user ? 'Облако' : 'Войти в облако', run: onCloud },
                { icon: <Search size={15} />, label: 'Команды', run: onPalette },
                { icon: <Share2 size={15} />, label: copied ? 'Ссылка ок' : 'Ссылка', run: () => void copyLink() },
                { icon: <Printer size={15} />, label: 'Печать / PDF', run: onPrint },
                { icon: <Undo2 size={15} />, label: 'Отменить', run: undo },
                { icon: <Redo2 size={15} />, label: 'Повторить', run: redo },
                { icon: <RotateCcw size={15} />, label: 'Сбросить проект', run: reset },
              ].map((a) => (
                <button
                  key={a.label}
                  className="btn justify-start"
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
        </div>
      )}
    </header>
  );
}
