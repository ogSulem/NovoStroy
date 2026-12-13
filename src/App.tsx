import { useEffect, useMemo, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, FileText, Link2, X, Box } from 'lucide-react';
import { useStore } from './store';
import { computeProject } from './lib/calc';
import { audit as auditIssues } from './lib/audit';
import { fmt, money } from './lib/cut';
import { Header } from './components/Header';
import PanelHeader from './components/Tabs';
import { ALL_SECTIONS, findSection, findGroupOf } from './components/sections';
import Sidebar from './components/Sidebar';
import Viewport from './components/Viewport';
import HousePanel from './components/panels/HousePanel';
import WallsPanel from './components/panels/WallsPanel';
import SheathingPanel, { SheathingCard } from './components/panels/SheathingPanel';
import RoofPanel from './components/panels/RoofPanel';
import MaterialsPanel from './components/panels/MaterialsPanel';
import CutsPanel from './components/panels/CutsPanel';
import BuildPanel from './components/panels/BuildPanel';
import EstimatePanel from './components/panels/EstimatePanel';
import FloorPanel from './components/panels/FloorPanel';
import PhysicsPanel from './components/panels/PhysicsPanel';
import TiersPanel from './components/panels/TiersPanel';
import PlanPanel from './components/panels/PlanPanel';
import PassportPanel from './components/panels/PassportPanel';
import CommandPalette from './components/CommandPalette';
import AuditPanel from './components/AuditPanel';
import ProjectGallery from './components/ProjectGallery';
import CloudPanel from './components/CloudPanel';
import OrgSettings from './components/OrgSettings';
import Toasts from './components/Toasts';
import Hints from './components/Hints';
import StatusBar from './components/StatusBar';
import MobileNav from './components/MobileNav';
import { downloadBlob, printReport, toCsv, toJson } from './lib/report';
import type { exportGlb as ExportGlbFn } from './lib/glb';

import type { Project } from './lib/types';
import Welcome from './components/Welcome';

import { cloud, cloudAvailable } from './lib/cloud';
import { decodeProject, encodeProject } from './lib/link';
import { useModal } from './lib/useModal';

async function loadFromShare(): Promise<Project | null> {
  const m = location.pathname.match(/\/share\/([\w-]+)$/);
  if (!m) return null;
  try {
    const res = await cloud.shared(m[1]);
    return res.data ?? null;
  } catch {
    return null;
  }
}

function loadFromHash(): Project | null {
  const m = location.hash.match(/#p=([^&]+)$/);
  if (!m) return null;
  const data = decodeProject(m[1]);
  return data && typeof data === 'object' ? (data as Project) : null;
}

export default function App() {
  const { project, theme, tab, setTab, load, undo, redo, initCloud } = useStore();
  const [exportOpen, setExportOpen] = useState(false);
  const [stageCollapsed, setStageCollapsed] = useState(false);
  const [started, setStarted] = useState(false);
  const [palette, setPalette] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [orgOpen, setOrgOpen] = useState(false);
  const [cloudOn, setCloudOn] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);

  const start = (p: Project | null) => {
    if (p) load(p);
    setStarted(true);
  };

  useEffect(() => {
    const fromHash = loadFromHash();
    if (fromHash) {
      load(fromHash);
      setStarted(true);
      return;
    }
    // localStorage может быть недоступен (приватный режим, запрет cookies) —
    // это не повод падать на старте: просто начинаем с нового проекта
    let manual: string | null = null;
    try {
      manual = localStorage.getItem('novostroy-manual') ?? localStorage.getItem('novostroy-v1');
    } catch {
      /* хранилище закрыто браузером */
    }
    if (manual) {
      try {
        const parsed = JSON.parse(manual);
        const proj: Project | undefined = parsed?.project ?? parsed?.state?.project;
        if (proj?.house) {
          load(proj);
          setStarted(true);
        }
      } catch {
        /* ignore */
      }
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // облако: кто вошёл и нет ли проекта в ссылке /share/<token>
  useEffect(() => {
    cloudAvailable().then(setCloudOn);
    initCloud().catch(() => undefined);
    loadFromShare().then((p) => {
      if (!p) return;
      load(p);
      setStarted(true);
      useStore.getState().toast('Проект открыт по ссылке — можно смотреть и копировать', 'info');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // автосохранение в облако: через 8 с после последней правки, если проект уже открыт из облака
  const { openCloudId, user } = useStore();
  useEffect(() => {
    if (!openCloudId || !user) return;
    // при закрытии вкладки не теряем правки
    const flush = () => useStore.getState().saveToCloud(undefined, { silent: true }).catch(() => undefined);
    const t = setTimeout(() => void flush(), 8000);
    window.addEventListener('pagehide', flush);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pagehide', flush);
    };
  }, [project, openCloudId, user]);

  // при смене раздела на телефоне возвращаемся к началу панели
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>('.app-shell');
    if (!shell || window.innerWidth > 767) return;
    const stage = document.querySelector<HTMLElement>('.app-stage');
    shell.scrollTo({ top: stage ? stage.offsetHeight - 8 : 0, behavior: 'smooth' });
  }, [tab]);

  // офлайн-режим и установка на телефон
  useEffect(() => {
    if (!('serviceWorker' in navigator) || location.protocol === 'about:') return;
    const t = setTimeout(() => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const isLight = theme === 'light';
    root.classList.toggle('light', isLight);
    root.classList.toggle('dark', !isLight);
    root.style.colorScheme = isLight ? 'light' : 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    // совпадает с --bg, иначе на телефоне адресная строка выбивается из фона
    if (meta) meta.setAttribute('content', isLight ? '#f6f4fb' : '#0b0a14');
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        setExportOpen(false);
        setGallery(false);
        setPalette(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        useStore.getState().saveCurrent();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setGallery(true);
        return;
      }
      // по «/» и «?» открываем палитру команд — так обещает подсказка на экране
      if (!typing && (e.key === '/' || e.key === '?')) {
        e.preventDefault();
        setPalette((v) => !v);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey) return;
      // цифры 1…9 — первые девять разделов; список берём из единственного
      // источника навигации, чтобы новый раздел не выпал из горячих клавиш
      const ids = ALL_SECTIONS.slice(0, 9).map((s) => s.id);
      const idx = Number(e.key);
      if (idx >= 1 && idx <= ids.length) setTab(ids[idx - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setTab, undo, redo]);

  // время расчёта снимаем в эффекте: замер в useMemo делает рендер «нечистым»
  // (значение меняется от прогона к прогону при одинаковом project)
  const { c, audit } = useMemo(() => {
    const out = computeProject(project);
    return { c: out, audit: auditIssues(project, out) };
  }, [project]);
  const [ms, setMs] = useState(1);
  useEffect(() => {
    const t0 = performance.now();
    computeProject(project);
    setMs(Math.max(1, Math.round(performance.now() - t0)));
  }, [project]);

  const auditErrors = audit.filter((a) => a.level === 'error').length;
  const auditWarns = audit.filter((a) => a.level === 'warn').length;


  // общий с панелью материалов способ печати: отдельное окно, при блокировке — iframe
  const print = () => printReport(project, c);

  // окно экспорта закрывается по Esc, фон не прокручивается
  useModal(exportOpen, () => setExportOpen(false));

  const Panel = () => {
    switch (tab) {
      case 'house':
        return <HousePanel c={c} />;
      case 'walls':
        return <WallsPanel c={c} />;
      case 'plan':
        return <PlanPanel c={c} />;
      case 'sheathing':
        return <SheathingPanel c={c} />;
      case 'inner':
        return <SheathingCard inner c={c} />;
      case 'floor':
        return <FloorPanel c={c} />;
      case 'roof':
        return <RoofPanel c={c} />;
      case 'materials':
        return <MaterialsPanel c={c} />;
      case 'cuts':
        return <CutsPanel c={c} />;
      case 'build':
        return <BuildPanel c={c} />;
      case 'estimate':
        return <EstimatePanel c={c} />;
      case 'tiers':
        return <TiersPanel c={c} />;
      case 'physics':
        return <PhysicsPanel c={c} />;
      case 'passport':
        return <PassportPanel c={c} />;
    }
  };

  if (!started) {
    return (
      <div className="relative h-full" style={{ height: '100dvh' }}>
        <Welcome onStart={start} />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ height: '100dvh' }}>
      {/* структурный h1 для скринридеров: на экране его роль играет заголовок раздела */}
      <h1 className="sr-only">NovoStroy — конструктор каркасного дома: {project.name}</h1>
      <Header
        computedTotal={c.cost.total}
        onExport={() => setExportOpen(true)}
        onPrint={print}
        onHome={() => setStarted(false)}
        onGallery={() => setGallery(true)}
        onPalette={() => setPalette(true)}
        onCloud={() => setCloudOpen(true)}
      />

      <div className="app-shell relative flex min-h-0 flex-1">
        <Sidebar
          active={tab}
          onChange={setTab}
          projectName={project.name}
          area={`${fmt(c.totals.floorArea, 0)} м²`}
          total={money(c.cost.total)}
          audit={{ errors: auditErrors, warns: auditWarns }}
          onAudit={() => {
            setAuditOpen(true);
            requestAnimationFrame(() => {
              document.getElementById('audit-panel')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            });
          }}
          onHome={() => setStarted(false)}
        />

        {/* 3D stage */}
        <main className="app-stage relative min-w-0 flex-1" data-collapsed={stageCollapsed}>
          <Viewport c={c} />
          <button
            className="stage-handle no-print absolute bottom-0 left-1/2 z-20 flex -translate-x-1/2 items-center"
            style={{ background: 'color-mix(in oklab, var(--panel-2) 92%, transparent)', border: '1px solid var(--border)', color: 'var(--text-mute)' }}
            onClick={() => setStageCollapsed((v) => !v)}
            aria-label={stageCollapsed ? 'Развернуть 3D' : 'Свернуть 3D'}
          >
            <span className="block h-[2px] w-6 rounded-full" style={{ background: 'currentColor' }} />
            {stageCollapsed ? 'развернуть' : 'свернуть'}
          </button>
        </main>

        {/* Right panel */}
        <section
          className="app-panel no-print flex w-[min(100%,400px)] shrink-0 flex-col border-l"
          style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--bg-soft) 88%, transparent)', backdropFilter: 'blur(18px)' }}
        >
          <PanelHeader active={tab} onChange={setTab} />

          {/* на телефоне — компактная шапка раздела вместо сетки вкладок */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5 md:hidden"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-soft)' }}
          >
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold tracking-[-0.015em]">{findSection(tab)?.label}</h2>
              <p className="truncate text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                {findSection(tab)?.hint}
              </p>
            </div>
            <span className="chip shrink-0">{findGroupOf(tab)?.label}</span>
          </div>
          <div className="app-panel-scroll min-h-0 flex-1 overflow-y-auto p-3.5">
            <div className="space-y-3">
              {Panel()}
              <AuditPanel project={project} c={c} open={auditOpen} onOpenChange={setAuditOpen} />
            </div>
          </div>
        </section>
      </div>

      <StatusBar c={c} ms={ms} />
      <MobileNav active={tab} onChange={setTab} />
      <Toasts />
      <Hints />
      <CommandPalette open={palette} onClose={() => setPalette(false)} onPrint={print} onExport={() => setExportOpen(true)} />
      <ProjectGallery open={gallery} onClose={() => setGallery(false)} onCloud={() => { setGallery(false); setCloudOpen(true); }} />
      <CloudPanel open={cloudOpen} onClose={() => setCloudOpen(false)} onOrgSettings={() => setOrgOpen(true)} />
      <OrgSettings open={orgOpen} onClose={() => setOrgOpen(false)} />

      {exportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 no-print sm:grid sm:place-items-center sm:p-4"
          style={{ background: 'rgba(8,6,16,.62)', backdropFilter: 'blur(6px)' }}
          onClick={() => setExportOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Экспорт проекта"
        >
          <div
            className="card w-full max-w-[440px] overflow-hidden rounded-b-none sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: '88vh', overflowY: 'auto', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="flex items-center justify-between border-b px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h2 className="text-[15px] font-extrabold tracking-tight">Экспорт проекта</h2>
                <p className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>Спецификация, смета и карта раскроя</p>
              </div>
              <button className="btn btn-ghost btn-sm !p-1.5" onClick={() => setExportOpen(false)} aria-label="Закрыть">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1.5 p-3">
              {[
                {
                  icon: <FileText size={16} />,
                  title: 'PDF / печать',
                  desc: 'Полный отчёт с раскроем и сметой',
                  run: () => {
                    setExportOpen(false);
                    print();
                  },
                },
                {
                  icon: <FileSpreadsheet size={16} />,
                  title: 'CSV для Excel',
                  desc: 'Спецификация материалов',
                  run: () => {
                    downloadBlob(`${project.name}.csv`, toCsv(project, c), 'text/csv;charset=utf-8');
                    setExportOpen(false);
                  },
                },
                {
                  icon: <FileJson size={16} />,
                  title: 'JSON проекта',
                  desc: 'Резервная копия всех параметров',
                  run: () => {
                    downloadBlob(`${project.name}.json`, toJson(project), 'application/json');
                    setExportOpen(false);
                  },
                },
                {
                  icon: <Box size={16} />,
                  title: '3D-модель GLB',
                  desc: 'Для SketchUp, Blender, Revit',
                  run: async () => {
                    setExportOpen(false);
                    try {
                      const { exportGlb } = await import('./lib/glb');
                      // сборка модели может занять секунду — показываем, что идёт работа
                      await (exportGlb as typeof ExportGlbFn)(project, c.members, `${project.name}.glb`);
                      useStore.getState().toast('3D-модель сохранена в GLB', 'ok');
                    } catch {
                      useStore.getState().toast('Не удалось собрать GLB — попробуйте на компьютере', 'warn');
                    }
                  },
                },
                {
                  icon: <Download size={16} />,
                  title: 'Ссылка на проект',
                  desc: 'Поделиться конфигурацией',
                  run: async () => {
                    // весь проект целиком может не влезть в адресную строку —
                    // тогда честно предлагаем облачную ссылку вместо битой
                    const url = `${location.origin}${location.pathname}#p=${encodeProject(project)}`;
                    if (url.length > 60000) {
                      useStore.getState().toast('Проект слишком большой для ссылки — сохраните в облаке и отправьте /share/…', 'warn');
                      setExportOpen(false);
                      return;
                    }
                    try {
                      await navigator.clipboard.writeText(url);
                      useStore.getState().toast('Ссылка скопирована — откройте на телефоне или отправьте заказчику', 'ok');
                    } catch {
                      useStore.getState().toast('Браузер не дал доступ к буферу — скопируйте из адресной строки', 'warn');
                      window.prompt('Ссылка на проект:', url);
                    }
                    setExportOpen(false);
                  },
                },
                ...(cloudOn
                  ? [
                      {
                        icon: <Link2 size={16} />,
                        title: 'Открыть проект заказчику',
                        desc: 'Стабильная ссылка /share/… с живым проектом',
                        run: async () => {
                          const st = useStore.getState();
                          if (st.openCloudId) {
                            try {
                              const { url } = await cloud.share(st.openCloudId, 0);
                              const abs = url.startsWith('http') ? url : `${location.origin}${url}`;
                              // закрываем окно экспорта сразу: иначе оно перекрывает
                              // и подсказку с адресом, и вызов буфера в Safari
                              setExportOpen(false);
                              try {
                                await navigator.clipboard.writeText(abs);
                                st.toast('Ссылка для заказчика скопирована', 'ok');
                              } catch {
                                st.toast('Ссылка создана — скопируйте адрес из подсказки', 'info');
                                window.prompt('Ссылка для заказчика:', abs);
                              }
                              return;
                            } catch {
                              /* ниже предложим войти */
                            }
                          }
                          setExportOpen(false);
                          setCloudOpen(true);
                        },
                      },
                    ]
                  : []),
              ].map((o) => (
                <button key={o.title} onClick={o.run} className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:bg-[var(--accent-soft)]" style={{ borderColor: 'var(--border)' }}>
                  <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    {o.icon}
                  </span>
                  <span>
                    <span className="block text-[13px] font-bold">{o.title}</span>
                    <span className="block text-[11px]" style={{ color: 'var(--text-mute)' }}>{o.desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
