import { useState } from 'react';
import {
  ChevronLeft,
  Copy,
  Download,
  Moon,
  Sun,
  Printer,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Check,
} from 'lucide-react';
import { useStore } from '../store';
import type { Project } from '../lib/types';
import { money } from '../lib/cut';

export function Header({
  computedTotal,
  onExport,
  onPrint,
  onHome,
}: {
  computedTotal: number;
  onExport: () => void;
  onPrint: () => void;
  onHome: () => void;
}) {
  const { project, theme, setTheme, setProject, reset } = useStore();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const data = btoa(unescape(encodeURIComponent(JSON.stringify(project))));
    const url = `${location.origin}${location.pathname}#p=${data}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <header className="no-print relative z-20 flex h-14 shrink-0 items-center gap-3 border-b px-3 sm:px-4" style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg) 78%, transparent)', backdropFilter: 'blur(20px)' }}>
      <div className="flex items-center gap-2.5">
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
        <div className="hidden leading-none sm:block">
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-extrabold tracking-tight">NovoStroy</span>
            <span className="chip" style={{ padding: '1px 6px', fontSize: 9 }}>PRO</span>
          </div>
          <div className="mt-0.5 text-[10px] font-semibold" style={{ color: 'var(--text-mute)' }}>
            Каркасный конструктор
          </div>
        </div>
      </div>

      <div className="mx-1 hidden h-6 w-px sm:block" style={{ background: 'var(--border)' }} />

      <input
        className="min-w-0 max-w-[320px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13px] font-bold outline-none transition-colors focus:border-[var(--border-strong)] focus:bg-[var(--panel-2)]"
        value={project.name}
        onChange={(e) => setProject((p) => void (p.name = e.target.value))}
        aria-label="Название проекта"
      />

      <div className="ml-auto flex items-center gap-1.5">
        <div className="mr-1 hidden items-center gap-2 rounded-xl border px-2.5 py-1.5 lg:flex" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
          <Sparkles size={13} style={{ color: 'var(--accent)' }} />
          <span className="lbl" style={{ fontSize: 9 }}>Смета</span>
          <span className="tnum text-[12.5px] font-extrabold">{money(computedTotal)}</span>
        </div>

        <button className="btn btn-ghost btn-sm" onClick={reset} title="Сбросить проект">
          <RotateCcw size={15} />
        </button>
        <button
          className="btn btn-sm"
          onClick={() => {
            localStorage.setItem('novostroy-manual', JSON.stringify(project));
            setSaved(true);
            setTimeout(() => setSaved(false), 1600);
          }}
          title="Сохранить в браузере"
        >
          {saved ? <Check size={15} /> : <Save size={15} />}
          <span className="hidden sm:inline">{saved ? 'Сохранено' : 'Сохранить'}</span>
        </button>
        <button className="btn btn-sm hidden md:inline-flex" onClick={copyLink} title="Скопировать ссылку на проект">
          {copied ? <Check size={15} /> : <Share2 size={15} />}
          <span className="hidden lg:inline">{copied ? 'Ссылка скопирована' : 'Ссылка'}</span>
        </button>
        <button className="btn btn-sm hidden xl:inline-flex" onClick={onPrint} title="Печать / PDF">
          <Printer size={15} />
        </button>
        <button className="btn btn-primary btn-sm" onClick={onExport}>
          <Download size={15} />
          <span className="hidden sm:inline">Экспорт</span>
        </button>
        <button
          className="btn btn-sm"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          title="Сменить тему"
          style={{ paddingInline: 10 }}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}

export function Breadcrumbs({ onBack }: { onBack: () => void }) {
  return (
    <button className="btn btn-ghost btn-sm" onClick={onBack}>
      <ChevronLeft size={15} /> Проекты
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
    </div>
  );
}
