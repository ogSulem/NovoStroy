import { useEffect, useState } from 'react';
import { useModal } from '../lib/useModal';
import { ArrowDown, CheckCircle2, Command, Grid2x2, Keyboard, Undo2, X } from 'lucide-react';

const KEY = 'novostroy-hints-v1';

/** localStorage в приватном режиме бросает исключения — приложение не должно падать из-за подсказки */
const readFlag = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const writeFlag = () => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* приватный режим: подсказку просто покажем в следующий раз */
  }
};

/** Короткий онбординг: что можно делать и как ускориться. */
export default function Hints() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!readFlag()) {
      const t = setTimeout(() => setOpen(true), 1600);
      return () => clearTimeout(t);
    }
  }, []);

  const close = () => {
    writeFlag();
    setOpen(false);
  };
  // подсказки тоже модальны: Esc закрывает и отмечает, что их видели
  useModal(open, close);

  if (!open) return null;

  const touch = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
  const items = touch
    ? [
        { icon: <ArrowDown size={14} />, t: 'Разделы — внизу', s: 'План, Стены, Раскрой и Смета под рукой; «Ещё» — остальные.' },
        { icon: <Grid2x2 size={14} />, t: '3D — это модель', s: 'Дом вращается под пальцем; «свернуть» отдаёт место параметрам.' },
        { icon: <Undo2 size={14} />, t: 'Свайпы и зум', s: 'Один палец — вращение, два — масштаб и сдвиг.' },
        { icon: <Command size={14} />, t: 'Меню «⋮»', s: 'Проекты, ссылка, печать и тема — в правом верхнем углу.' },
      ]
    : [
        { icon: <ArrowDown size={14} />, t: 'Меняйте параметры справа', s: '3D, раскрой и смета пересчитываются мгновенно — без кнопки «Рассчитать».' },
        { icon: <Grid2x2 size={14} />, t: 'Смотрите режимы 3D', s: 'Дом / Каркас / Обшивка / Крыша — каждая деталь видна отдельно.' },
        { icon: <Undo2 size={14} />, t: 'Ошиблись — отмените', s: '⌘Z / Ctrl+Z на любое изменение, ⇧⌘Z вернёт обратно.' },
        { icon: <Command size={14} />, t: 'Команды по ⌘K или /', s: 'Перейти в раздел, сохранить, распечатать, экспортировать — без мышки.' },
        { icon: <Keyboard size={14} />, t: 'Цифры 1…9', s: 'Быстрое переключение между разделами.' },
      ];

  return (
    <div className="no-print fixed inset-0 z-[65] flex items-end justify-center p-0 sm:grid sm:place-items-center sm:p-4" style={{ background: 'rgba(8,6,16,.55)', backdropFilter: 'blur(7px)' }} onClick={close} role="dialog" aria-modal="true" aria-label="Подсказки">
      <div className="card w-full max-w-[420px] overflow-hidden rounded-b-none sm:rounded-3xl" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between px-4 pb-1 pt-4">
          <div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={15} style={{ color: 'var(--accent)' }} />
              <h2 className="text-[15px] font-bold tracking-tight">Как этим пользоваться</h2>
            </div>
            <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-mute)' }}>Коротко о главном</p>
          </div>
          <button className="btn btn-ghost btn-sm min-h-9 min-w-9 !p-0" onClick={close} aria-label="Закрыть подсказки">
            <X size={15} />
          </button>
        </div>
        <div className="space-y-2.5 px-4 py-3">
          {items.map((i) => (
            <div key={i.t} className="flex gap-2.5">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>{i.icon}</span>
              <div>
                <div className="text-[12px] font-bold">{i.t}</div>
                <div className="text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>{i.s}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="px-4 pb-4">
          <button className="btn btn-primary w-full" onClick={close}>Начать работу</button>
        </div>
      </div>
    </div>
  );
}
