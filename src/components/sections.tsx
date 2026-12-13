import {
  Activity,
  Boxes,
  Calculator,
  Grid2x2,
  Home,
  Layers,
  PanelsTopLeft,
  Scissors,
  Sparkles,
  FileText,
  Hammer,
  SquareStack,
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
 * Единственный источник навигации: левое меню, нижнее меню на телефоне,
 * шторка «все разделы» и палитра команд собираются отсюда.
 * Разделы идут в том порядке, в котором их проходит проект:
 * габариты → конструкция → оболочка → материалы → деньги → проверки.
 */
export const SECTIONS: SectionGroup[] = [
  {
    id: 'project',
    label: 'Проект',
    items: [{ id: 'plan', label: 'Обзор проекта', hint: 'Планировка, площади и 3D-вид', icon: <Grid2x2 size={16} /> }],
  },
  {
    id: 'frame',
    label: 'Конструкция',
    items: [
      { id: 'house', label: 'Габариты дома', hint: 'Длина, ширина, высота и сечение доски', icon: <Home size={16} /> },
      { id: 'walls', label: 'Стены и проёмы', hint: 'Стойки, окна, двери, перемычки', icon: <Layers size={16} /> },
      { id: 'floor', label: 'Пол и фундамент', hint: 'Лаги, сваи, лента, УШП', icon: <SquareStack size={16} /> },
      { id: 'roof', label: 'Крыша', hint: 'Скаты, стропила, покрытие', icon: <Warehouse size={16} /> },
    ],
  },
  {
    id: 'shell',
    label: 'Оболочка',
    items: [
      { id: 'sheathing', label: 'Обшивка фасада', hint: 'Листы снаружи и схема раскладки', icon: <PanelsTopLeft size={16} /> },
      { id: 'inner', label: 'Утепление и отделка', hint: 'Минвата, мембрана, обшивка изнутри', icon: <Thermometer size={16} /> },
    ],
  },
  {
    id: 'materials',
    label: 'Материалы',
    items: [
      { id: 'materials', label: 'Ведомость материалов', hint: 'Сколько досок и листов купить', icon: <Boxes size={16} /> },
      { id: 'cuts', label: 'Раскрой', hint: 'Карта распила и отход', icon: <Scissors size={16} /> },
      { id: 'build', label: 'Лист сборки', hint: 'Порядок монтажа и детали по шагам', icon: <Hammer size={16} /> },
    ],
  },
  {
    id: 'money',
    label: 'Смета',
    items: [
      { id: 'estimate', label: 'Стоимость', hint: 'Цены, работы, наценка, бюджет', icon: <Calculator size={16} /> },
      { id: 'tiers', label: 'Варианты комплектации', hint: 'Эконом, стандарт, премиум', icon: <Sparkles size={16} /> },
    ],
  },
  {
    id: 'engineering',
    label: 'Проверки',
    items: [
      { id: 'physics', label: 'Тепло и прочность', hint: 'Тепло, снег, ветер и прогибы', icon: <Activity size={16} /> },
      { id: 'passport', label: 'Паспорт дома', hint: 'Сводка для заказчика и прораба', icon: <FileText size={16} /> },
    ],
  },
];

export const ALL_SECTIONS: Section[] = SECTIONS.flatMap((g) => g.items);

export const findSection = (id: TabId): Section | undefined => ALL_SECTIONS.find((s) => s.id === id);

export const findGroupOf = (id: TabId): SectionGroup | undefined => SECTIONS.find((g) => g.items.some((s) => s.id === id));

/** Номер шага этапа — для понятной навигации «1 → 6». */
export const stepOf = (id: TabId): number => SECTIONS.findIndex((g) => g.items.some((s) => s.id === id)) + 1;
