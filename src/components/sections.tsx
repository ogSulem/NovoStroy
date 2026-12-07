import {
  Activity,
  ArrowDownToLine,
  Boxes,
  Calculator,
  Grid2x2,
  Home,
  Layers,
  PanelsTopLeft,
  Scissors,
  Sparkles,
  Thermometer,
  Warehouse,
} from 'lucide-react';
import type { TabId } from '../store';

export interface Section {
  id: TabId;
  label: string;
  /** что человек увидит внутри — одной строкой */
  hint: string;
  icon: React.ReactNode;
}

export interface SectionGroup {
  id: string;
  label: string;
  items: Section[];
}

/**
 * Единственный источник навигации: из него собираются левый рейл, нижнее меню
 * на телефоне, шторка «все разделы» и палитра команд.
 * 12 разделов сгруппированы в 6 смысловых блоков — так их проще найти.
 */
export const SECTIONS: SectionGroup[] = [
  {
    id: 'overview',
    label: 'Обзор',
    items: [{ id: 'plan', label: 'План', hint: 'Чертёж, оси и 3D-сцена', icon: <Grid2x2 size={16} /> }],
  },
  {
    id: 'frame',
    label: 'Каркас',
    items: [
      { id: 'house', label: 'Габариты', hint: 'Размеры дома и сечение доски', icon: <Home size={16} /> },
      { id: 'walls', label: 'Стены', hint: 'Стойки, проёмы и перемычки', icon: <Layers size={16} /> },
      { id: 'floor', label: 'Пол и фундамент', hint: 'Лаги, сваи, лента, УШП', icon: <ArrowDownToLine size={16} /> },
      { id: 'roof', label: 'Крыша', hint: 'Стропила, скат, покрытие', icon: <Warehouse size={16} /> },
    ],
  },
  {
    id: 'shell',
    label: 'Оболочка',
    items: [
      { id: 'sheathing', label: 'Обшивка', hint: 'Листы снаружи и раскладка', icon: <PanelsTopLeft size={16} /> },
      { id: 'inner', label: 'Внутри', hint: 'Утепление, мембрана, отделка', icon: <Thermometer size={16} /> },
    ],
  },
  {
    id: 'materials',
    label: 'Материалы',
    items: [
      { id: 'materials', label: 'Спецификация', hint: 'Сколько и чего нужно', icon: <Boxes size={16} /> },
      { id: 'cuts', label: 'Раскрой', hint: 'Карта распила без отхода', icon: <Scissors size={16} /> },
    ],
  },
  {
    id: 'money',
    label: 'Смета',
    items: [
      { id: 'estimate', label: 'Стоимость', hint: 'Цены, работы, наценка, бюджет', icon: <Calculator size={16} /> },
      { id: 'tiers', label: 'Варианты', hint: 'Эконом / стандарт / премиум', icon: <Sparkles size={16} /> },
    ],
  },
  {
    id: 'engineering',
    label: 'Инженерия',
    items: [{ id: 'physics', label: 'Тепло и нагрузки', hint: 'R-стены, снег, ветер, прогибы', icon: <Activity size={16} /> }],
  },
];

export const ALL_SECTIONS: Section[] = SECTIONS.flatMap((g) => g.items);

export const findSection = (id: TabId): Section | undefined => ALL_SECTIONS.find((s) => s.id === id);

export const findGroupOf = (id: TabId): SectionGroup | undefined => SECTIONS.find((g) => g.items.some((s) => s.id === id));
