import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Project } from './lib/types';
import { DEFAULT_PROJECT } from './lib/calc';

export type Theme = 'dark' | 'light';
export type TabId = 'house' | 'walls' | 'sheathing' | 'inner' | 'roof' | 'materials' | 'estimate' | 'cuts';

interface State {
  project: Project;
  theme: Theme;
  tab: TabId;
  selectedWall: string | null;
  selectedOpening: string | null;
  view: '3d' | 'walls' | 'cuts' | 'sheets';
  showSheathing: boolean;
  showRoof: boolean;
  showLabels: boolean;
  explode: number;
  setProject: (updater: (p: Project) => void) => void;
  patch: <K extends keyof Project>(key: K, value: Partial<Project[K]>) => void;
  setTab: (t: TabId) => void;
  setTheme: (t: Theme) => void;
  set: (p: Partial<State>) => void;
  reset: () => void;
  load: (p: Project) => void;
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      project: DEFAULT_PROJECT,
      theme: 'dark',
      tab: 'house',
      selectedWall: null,
      selectedOpening: null,
      view: '3d',
      showSheathing: true,
      showRoof: true,
      showLabels: true,
      explode: 0,
      setProject: (updater) =>
        set((state) => {
          const next = structuredClone(state.project);
          updater(next);
          return { project: next };
        }),
      patch: (key, value) =>
        set((state) => ({ project: { ...state.project, [key]: { ...(state.project[key] as object), ...value } } })),
      setTab: (tab) => set({ tab }),
      setTheme: (theme) => set({ theme }),
      set: (p) => set(p),
      reset: () => set({ project: structuredClone(DEFAULT_PROJECT) }),
      load: (project) => set({ project }),
    }),
    {
      name: 'novostroy-v1',
      version: 1,
      partialize: (s) => ({ project: s.project, theme: s.theme }),
    },
  ),
);
