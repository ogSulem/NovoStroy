import { Suspense, lazy, useEffect, useState } from 'react';
import {
  Box,
  Layers,
  Maximize2,
  Minimize2,
  RotateCw,
  RotateCcw,
  Tag,
  Triangle,
  PanelsTopLeft,
  Camera,
  Grid3x3,
} from 'lucide-react';
// 3D-движок грузим отдельным чанком: на телефоне интерфейс открывается сразу
const HouseModel = lazy(() => import('./HouseModel'));
import ErrorBoundary from './ErrorBoundary';
import StageFallback from './StageFallback';
import type { Computed } from '../lib/calc';
import { useStore } from '../store';
import { fmt } from '../lib/cut';
import clsx from 'clsx';

type ViewMode = 'house' | 'walls' | 'roof' | 'sheathing';

export default function Viewport({ c }: { c: Computed }) {
  const { project, theme, showLabels, showDimensions, set, toast } = useStore();
  const [mode, setMode] = useState<ViewMode>('house');
  const [full, setFull] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  // сброс камеры: пересоздаём сцену — FitCamera заново вписывает дом в кадр
  const [viewKey, setViewKey] = useState(0);
  const [isTouch, setIsTouch] = useState(false);
  // ранняя проверка WebGL: иначе на части мобильных WebView сцена остаётся пустой
  const [noWebgl, setNoWebgl] = useState(false);

  useEffect(() => {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
      setNoWebgl(!gl);
    } catch {
      setNoWebgl(true);
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const apply = () => setIsTouch(mq.matches);
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  const modes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'house', label: 'Дом', icon: <Box size={13} /> },
    { id: 'walls', label: 'Каркас', icon: <Layers size={13} /> },
    { id: 'sheathing', label: 'Обшивка', icon: <PanelsTopLeft size={13} /> },
    { id: 'roof', label: 'Крыша', icon: <Triangle size={13} /> },
  ];

  const takeShot = () => {
    const canvas = document.querySelector('canvas');
    // без WebGL сцена не рисуется: вместо тихого «ничего не произошло» говорим прямо
    if (!canvas || noWebgl) {
      toast(noWebgl ? 'Снимок недоступен: браузер не дал WebGL. Схема дома есть на экране.' : 'Сцена ещё не готова — подождите секунду', 'warn');
      return;
    }
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name}-3d.png`;
      a.click();
      toast('Снимок сохранён', 'ok');
    } catch {
      toast('Браузер не отдал изображение сцены', 'warn');
    }
  };

  return (
    <div
      // absolute inset-0 обязателен: сцена живёт внутри main.app-stage и не имеет
      // собственного содержимого в потоке — без этого высота была нулевой
      // и canvas оставался 300×150, то есть дом не был виден нигде
      title="Вращение — левая кнопка мыши, зум — колесо, панорама — правая кнопка"
      className={clsx(
        'absolute inset-0 overflow-hidden',
        full && 'fixed inset-0 z-[70] rounded-none sm:inset-3 sm:rounded-2xl',
      )}
      style={{
        background: theme === 'dark' ? 'radial-gradient(135% 110% at 50% 0%, #201e2e 0%, #16141f 58%, #131120 100%)' : 'radial-gradient(135% 110% at 50% 0%, #fbf9ff 0%, #eee9fb 55%, #e3ddf3 100%)',
        border: full ? '1px solid var(--border-strong)' : 'none',
        boxShadow: full ? '0 40px 90px -30px rgba(0,0,0,.7)' : 'none',
      }}
    >
      <ErrorBoundary label="Не удалось отрисовать 3D" fallback={<StageFallback project={project} c={c} />}>
        {noWebgl ? <StageFallback project={project} c={c} /> : (
        <Suspense
          fallback={
            <div className="absolute inset-0 grid place-items-center">
              <div className="flex flex-col items-center gap-2">
                <div className="skeleton h-16 w-16 rounded-2xl" />
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                  Загружаем 3D…
                </span>
              </div>
            </div>
          }
        >
        <HouseModel
          key={viewKey}
          project={project}
          members={c.members}
          theme={theme}
          view={mode}
          showLabels={showLabels}
          showDimensions={showDimensions}
          showRoofSkin={project.roof.enabled}
          autoRotate={autoRotate}
          className="absolute inset-0"
        />
        </Suspense>
        )}
      </ErrorBoundary>

      {/* top-left stage switcher */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-col gap-2">
        <div
          className="glass flex items-center gap-0.5 rounded-[12px] p-1"
          style={{ borderColor: 'var(--border)' }}
        >
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className="flex min-h-8 items-center gap-1.5 rounded-[9px] px-2 text-[11.5px] font-semibold transition-colors"
              aria-label={m.label}
              aria-pressed={mode === m.id}
              style={{
                background: mode === m.id ? 'var(--panel-3)' : 'transparent',
                color: mode === m.id ? 'var(--text)' : 'var(--text-mute)',
                boxShadow: mode === m.id ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
              }}
            >
              {m.icon}
              <span className="hidden min-[420px]:inline sm:inline">{m.label}</span>
            </button>
          ))}
        </div>

        <div
          className="glass flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold"
          style={{ borderColor: 'var(--border)' }}
          title="Габариты дома: длина × ширина × высота стен, мм"
        >
          <Grid3x3 size={11} style={{ color: 'var(--accent)' }} />
          <span className="tnum">
            {project.house.lengthX} × {project.house.widthY} × {project.house.wallHeight}
          </span>
        </div>
      </div>

      {/* right controls */}
      <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-2">
        {/* на телефоне модель перекрывается меньше: только «на весь экран» и меню */}
        <div className="glass flex overflow-hidden rounded-xl sm:hidden" style={{ borderColor: 'var(--border-strong)' }}>
          <button
            className="grid h-9 w-9 place-items-center"
            title="Вернуть исходный вид"
            aria-label="Вернуть исходный вид модели"
            onClick={() => setViewKey((k) => k + 1)}
            style={{ color: 'var(--text-dim)' }}
          >
            <RotateCcw size={15} />
          </button>
          <div className="w-px" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-9 w-9 place-items-center"
            title={full ? 'Свернуть' : 'На весь экран'}
            aria-label={full ? 'Свернуть 3D-сцену' : 'Развернуть 3D-сцену на весь экран'}
            onClick={() => setFull(!full)}
            style={{ color: 'var(--text-dim)' }}
          >
            {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <div className="w-px" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-9 w-9 place-items-center"
            title={autoRotate ? 'Остановить вращение' : 'Автоповорот'}
            aria-label={autoRotate ? 'Остановить автоматическое вращение' : 'Включить автоповорот'}
            aria-pressed={autoRotate}
            onClick={() => setAutoRotate(!autoRotate)}
            style={{ color: autoRotate ? 'var(--accent)' : 'var(--text-dim)' }}
          >
            <RotateCw size={15} />
          </button>
        </div>

        <div className="glass hidden flex-col overflow-hidden rounded-xl sm:flex" style={{ borderColor: 'var(--border-strong)' }}>
          <button
            className="grid h-10 w-10 place-items-center transition-colors hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
            title={showLabels ? 'Скрыть подписи' : 'Показать подписи'}
            aria-label={showLabels ? 'Скрыть подписи размеров' : 'Показать подписи размеров'}
            aria-pressed={showLabels}
            onClick={() => set({ showLabels: !showLabels })}
            style={{ color: showLabels ? 'var(--accent)' : 'var(--text-dim)' }}
          >
            <Tag size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-10 w-10 place-items-center transition-colors hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
            title="Снимок 3D"
            aria-label="Снимок 3D"
            onClick={takeShot}
            style={{ color: 'var(--text-dim)' }}
          >
            <Camera size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-10 w-10 place-items-center transition-colors hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
            title={autoRotate ? 'Остановить вращение' : 'Автоповорот'}
            aria-label={autoRotate ? 'Остановить автоматическое вращение' : 'Включить автоповорот'}
            aria-pressed={autoRotate}
            onClick={() => setAutoRotate(!autoRotate)}
            style={{ color: autoRotate ? 'var(--accent)' : 'var(--text-dim)' }}
          >
            <RotateCw size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-10 w-10 place-items-center transition-colors hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
            title="Вернуть исходный вид"
            aria-label="Вернуть исходный вид модели"
            onClick={() => setViewKey((k) => k + 1)}
            style={{ color: 'var(--text-dim)' }}
          >
            <RotateCcw size={15} />
          </button>
          <div className="h-px w-full" style={{ background: 'var(--border)' }} />
          <button
            className="grid h-10 w-10 place-items-center transition-colors hover:bg-[var(--accent-soft)] sm:h-9 sm:w-9"
            title={full ? 'Свернуть' : 'На весь экран'}
            aria-label={full ? 'Свернуть 3D-сцену' : 'Развернуть 3D-сцену на весь экран'}
            onClick={() => setFull(!full)}
            style={{ color: 'var(--text-dim)' }}
          >
            {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* на телефоне сцена подписана: видно, что это 3D-модель дома, а не картинка */}
      <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center sm:hidden">
        <span
          className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{ background: 'color-mix(in oklab, var(--panel-solid) 72%, transparent)', color: 'var(--text-dim)', backdropFilter: 'blur(10px)' }}
        >
          {modes.find((m) => m.id === mode)?.label} · 3D
        </span>
      </div>

      {/* bottom stats: на телефоне не мешаем модели — цифры есть в панели */}
      <div className={clsx('pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2', isTouch && 'hidden')}>
        {[
          { k: 'Стоек', v: String(c.totals.studs) },
          { k: 'Деталей', v: String(c.totals.pieces) },
          { k: 'Доска', v: `${fmt(c.totals.volumeWithWaste, 2)} м³` },
          { k: 'Площадь', v: `${fmt(c.totals.floorArea, 1)} м²` },
        ]
          .map((s) => (
          <div key={s.k} className="glass rounded-[10px] px-2 py-1 sm:px-2.5 sm:py-1.5" style={{ borderColor: 'var(--border)' }}>
            <div className="lbl" style={{ fontSize: 11 }}>{s.k}</div>
            <div className="tnum text-[12px] font-extrabold leading-tight">{s.v}</div>
          </div>
        ))}
      </div>

      {full && (
        <button
          onClick={() => setFull(false)}
          className="glass absolute left-1/2 bottom-16 -translate-x-1/2 rounded-xl px-4 py-2 text-[12px] font-bold"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          Выйти из полноэкранного
        </button>
      )}
    </div>
  );
}
