import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Project } from './lib/types';
import { DEFAULT_PROJECT, computeProject, normalizeProject } from './lib/calc';

export type Theme = 'dark' | 'light';
export type TabId =
  | 'plan'
  | 'house'
  | 'walls'
  | 'sheathing'
  | 'inner'
  | 'floor'
  | 'roof'
  | 'materials'
  | 'cuts'
  | 'estimate'
  | 'tiers'
  | 'physics';

export interface SavedProject {
  id: string;
  name: string;
  total: number;
  area: number;
  updated: number;
  project: Project;
}

export interface Toast {
  id: number;
  text: string;
  tone?: 'ok' | 'warn' | 'info';
}

interface State {
  project: Project;
  theme: Theme;
  tab: TabId;
  selectedWall: string | null;
  selectedOpening: string | null;
  selectedMember: string | null;
  showLabels: boolean;
  showDimensions: boolean;
  history: { past: Project[]; future: Project[] };
  saved: SavedProject[];
  toasts: Toast[];
  lastSavedAt: number;
  setProject: (updater: (p: Project) => void, opts?: { silent?: boolean }) => void;
  patch: <K extends keyof Project>(key: K, value: Partial<Project[K]>) => void;
  setTab: (t: TabId) => void;
  setTheme: (t: Theme) => void;
  set: (p: Partial<State>) => void;
  reset: () => void;
  load: (p: Project) => void;
  pasteJson: (text: string) => boolean;
  undo: () => void;
  redo: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  saveCurrent: (name?: string) => void;
  deleteSaved: (id: string) => void;
  duplicateSaved: (id: string) => void;
  openSaved: (id: string) => void;
}

const HISTORY_LIMIT = 60;
let toastSeq = 0;

const uid = () => Math.random().toString(36).slice(2, 9);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      project: DEFAULT_PROJECT,
      theme: 'dark',
      tab: 'house',
      selectedWall: null,
      selectedOpening: null,
      selectedMember: null,
      showLabels: true,
      showDimensions: true,
      history: { past: [], future: [] },
      saved: [],
      toasts: [],
      lastSavedAt: 0,

      setProject: (updater, opts) =>
        set((state) => {
          const prev = state.project;
          const next = structuredClone(prev);
          updater(next);
          if (JSON.stringify(next) === JSON.stringify(prev)) return {};
          const past = [...state.history.past, prev].slice(-HISTORY_LIMIT);
          return {
            project: next,
            history: { past, future: [] },
            lastSavedAt: opts?.silent ? state.lastSavedAt : Date.now(),
          };
        }),

      patch: (key, value) =>
        get().setProject((p) => {
          (p[key] as object) = { ...(p[key] as object), ...value };
        }),

      setTab: (tab) => set({ tab }),
      setTheme: (theme) => set({ theme }),
      set: (p) => set(p),

      reset: () =>
        set((state) => ({
          project: structuredClone(DEFAULT_PROJECT),
          history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: [] },
        })),

      load: (project) =>
        set((state) => ({
          project: normalizeProject(structuredClone(project)),
          history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: [] },
        })),

      pasteJson: (text) => {
        try {
          const parsed = JSON.parse(text);
          const proj: Project | undefined = parsed?.project ?? parsed;
          if (!proj?.house) return false;
          get().load(proj);
          get().toast('Проект загружен из JSON', 'ok');
          return true;
        } catch {
          get().toast('Не удалось прочитать JSON', 'warn');
          return false;
        }
      },

      undo: () =>
        set((state) => {
          const past = [...state.history.past];
          const prev = past.pop();
          if (!prev) return {};
          return {
            project: prev,
            history: { past, future: [state.project, ...state.history.future].slice(0, HISTORY_LIMIT) },
          };
        }),

      redo: () =>
        set((state) => {
          const [next, ...rest] = state.history.future;
          if (!next) return {};
          return {
            project: next,
            history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: rest },
          };
        }),

      toast: (text, tone = 'info') => {
        const id = ++toastSeq;
        set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, 3200);
      },

      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      saveCurrent: (name) => {
        const { project, saved } = get();
        const c = computeProject(project);
        const id = uid();
        const entry: SavedProject = {
          id,
          name: name ?? project.name,
          total: c.cost.total,
          area: c.totals.floorArea,
          updated: Date.now(),
          project: structuredClone(project),
        };
        set({ saved: [entry, ...saved].slice(0, 24), lastSavedAt: Date.now() });
        get().toast('Проект сохранён в браузере', 'ok');
      },

      deleteSaved: (id) =>
        set((s) => {
          const removed = s.saved.find((x) => x.id === id);
          if (removed) get().toast(`«${removed.name}» удалён`, 'info');
          return { saved: s.saved.filter((x) => x.id !== id) };
        }),

      duplicateSaved: (id) =>
        set((s) => {
          const src = s.saved.find((x) => x.id === id);
          if (!src) return {};
          const copy: SavedProject = {
            ...structuredClone(src),
            id: uid(),
            name: `${src.name} — копия`,
            updated: Date.now(),
          };
          get().toast('Создана копия проекта', 'ok');
          return { saved: [copy, ...s.saved].slice(0, 24) };
        }),

      openSaved: (id) => {
        const src = get().saved.find((x) => x.id === id);
        if (!src) return;
        get().load(src.project);
        get().toast(`Открыт «${src.name}»`, 'ok');
      },
    }),
    {
      name: 'novostroy-v1',
      version: 2,
      migrate: (persisted: unknown) => {
        const state = (persisted ?? {}) as Partial<State>;
        if (state.project) state.project = normalizeProject(state.project as Project);
        return state as State;
      },
      partialize: (s) => ({ project: s.project, theme: s.theme, saved: s.saved }),
    },
  ),
);
