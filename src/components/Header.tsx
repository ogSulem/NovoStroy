import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  FolderOpen,
  Moon,
  Printer,
  Redo2,
  MoreVertical,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sparkles,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { useStore } from '../store';
import type { Project } from '../lib/types';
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
  const { project, theme, setTheme, setProject, reset, undo, redo, history, saveCurrent, toast, user, saveToCloud, cloudBusy, openCloudId } =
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
      className="no-print relative z-20 flex h-14 shrink-0 items-center gap-2 border-b px-2 sm:px-3.5"
      style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg) 78%, transparent)', backdropFilter: 'blur(20px)' }}
    >
      <button
        onClick={onHome}
        title="К проектам"
        className="relative grid h-9 w-9 shrink-0 place-items-center rounded-[11px] text-white transition-transform hover:scale-[1.04]"
        style={{
          background: 'linear-gradient(140deg,#a880ff,#7c2ef5 55%,#48168f)',
          boxShadow: '0 8px 22px -10px #7c2ef5, inset 0 1px 0 rgba(255,255,255,.35)',
        }}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none">
          <path d="M3 10.5 12 3l9 7.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.5 9.5V21h13V9.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
          <path d="M9.5 21v-6h5v6" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="hidden leading-none lg:block">
        <div className="flex items-center gap-1.5">
          <span className="text-[14px] font-extrabold tracking-tight">NovoStroy</span>
          <span className="chip" style={{ padding: '1px 6px', fontSize: 9 }}>PRO</span>
        </div>
        <div className="mt-0.5 text-[9.5px] font-semibold" style={{ color: 'var(--text-mute)' }}>Каркасный конструктор</div>
      </div>

      <div className="mx-0.5 hidden h-6 w-px lg:block" style={{ background: 'var(--border)' }} />

      <input
        className="hidden min-w-0 max-w-[300px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13px] font-bold outline-none transition-colors focus:border-[var(--border-strong)] focus:bg-[var(--panel-2)] sm:block"
        value={project.name}
        onChange={(e) => setProject((p) => void (p.name = e.target.value))}
        aria-label="Название проекта"
      />

      <div className="ml-auto flex items-center gap-1">
        <div className="mr-1 hidden items-center gap-2 rounded-xl border px-2.5 py-1.5 xl:flex" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
          <Sparkles size={13} style={{ color: 'var(--accent)' }} />
          <span className="lbl" style={{ fontSize: 9 }}>Смета</span>
          <span className="tnum text-[12.5px] font-extrabold">{money(computedTotal)}</span>
        </div>

        {/* compact смета для телефона */}
        <div className="hdr-cost mr-0.5 flex items-center gap-1.5 rounded-xl border px-2 py-1 xl:hidden" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
          <Sparkles size={12} style={{ color: 'var(--accent)' }} />
          <span className="tnum text-[11.5px] font-extrabold">{money(computedTotal)}</span>
        </div>

        <div className="hidden items-center gap-0.5 rounded-xl border p-0.5 sm:flex" style={{ borderColor: 'var(--border)' }}>
          <button className="btn btn-ghost btn-sm !px-1.5 !py-1" onClick={undo} disabled={!canUndo} title={`Отменить ${mac ? '⌘Z' : 'Ctrl+Z'}`} style={{ opacity: canUndo ? 1 : 0.35 }}>
            <Undo2 size={14} />
          </button>
          <button className="btn btn-ghost btn-sm !px-1.5 !py-1" onClick={redo} disabled={!canRedo} title={`Повторить ${mac ? '⇧⌘Z' : 'Ctrl+Shift+Z'}`} style={{ opacity: canRedo ? 1 : 0.35 }}>
            <Redo2 size={14} />
          </button>
        </div>

        <button className="btn btn-ghost btn-sm hidden md:inline-flex" onClick={onPalette} title="Команды (⌘K)">
          <Search size={15} />
          <span className="hidden rounded px-1 py-0.5 text-[9.5px] font-bold xl:inline" style={{ background: 'var(--panel-2)', color: 'var(--text-mute)' }}>
            {mac ? '⌘' : 'Ctrl'} K
          </span>
        </button>

        <button className="btn btn-ghost btn-sm hidden sm:inline-flex" onClick={onGallery} title="Мои проекты (⌘O)">
          <FolderOpen size={15} />
        </button>

        <button
          className="btn btn-sm inline-flex !px-2 sm:!px-3"
          onClick={onCloud}
          title={user ? `Облако: ${user.org?.name ?? ''} · ${user.name}` : 'Облако и команда'}
          aria-label="Облако и команда"
          style={{
            borderColor: user ? 'color-mix(in oklab, var(--good) 45%, transparent)' : 'var(--border)',
            color: user ? 'var(--good)' : 'var(--text-dim)',
          }}
        >
          <Cloud size={15} />
          {openCloudId && <span className="hidden lg:inline text-[11px]">облако</span>}
        </button>

        <button className="btn btn-ghost btn-sm hidden lg:inline-flex" onClick={reset} title="Сбросить проект">
          <RotateCcw size={15} />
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

        <button className="btn btn-sm hidden xl:inline-flex" onClick={copyLink} title="Скопировать ссылку на проект">
          {copied ? <Check size={15} /> : <Share2 size={15} />}
        </button>

        <button className="btn btn-sm hidden xl:inline-flex" onClick={onPrint} title="Печать / PDF">
          <Printer size={15} />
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
                { icon: <Cloud size={15} />, label: user ? 'Облако' : 'Войти в облако', run: onCloud },
                { icon: <Search size={15} />, label: 'Команды', run: onPalette },
                { icon: <Share2 size={15} />, label: copied ? 'Ссылка ок' : 'Ссылка', run: () => void copyLink() },
                { icon: <Printer size={15} />, label: 'Печать / PDF', run: onPrint },
                { icon: <Undo2 size={15} />, label: 'Отменить', run: undo },
                { icon: <Redo2 size={15} />, label: 'Повторить', run: redo },
                { icon: <RotateCcw size={15} />, label: 'Сбросить', run: reset },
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

export function Breadcrumbs({ onBack }: { onBack: () => void }) {
  return (
    <button className="btn btn-ghost btn-sm" onClick={onBack}>
      <RotateCcw size={15} /> Проекты
    </button>
  );
}

export function ProjectMeta({ project }: { project: Project }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
      <span className="font-semibold">{project.client || 'Заказчик не указан'}</span>
      <span>·</span>
      <span>{project.address || 'Адрес не указан'}</span>
      <span>·</span>
      <span className="flex items-center gap-1">
        <Copy size={11} />
        {project.house.lengthX} × {project.house.widthY} мм
      </span>
      <span className="flex items-center gap-1">
        <Cloud size={11} /> локально
      </span>
    </div>
  );
}
