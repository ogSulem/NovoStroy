import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Project } from './lib/types';
import { DEFAULT_PROJECT, SCHEMA_VERSION, computeProject, normalizeProject } from './lib/calc';
import { cloud, type CloudUser } from './lib/cloud';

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
  | 'build'
  | 'estimate'
  | 'tiers'
  | 'physics'
  | 'passport';

export interface SavedProject {
  id: string;
  name: string;
  total: number;
  area: number;
  updated: number;
  project: Project;
  /** id проекта в облаке (если он там сохранён) */
  cloudId?: string;
  cloudRev?: number;
}

export interface Toast {
  id: number;
  text: string;
  tone?: 'ok' | 'warn' | 'info';
}

interface State {
  project: Project;
  /** опорная конфигурация для «Эконом / Стандарт / Премиум»: снимается при открытии проекта */
  tierBase: Project | null;
  theme: Theme;
  tab: TabId;
  selectedOpening: string | null;
  showLabels: boolean;
  showDimensions: boolean;
  history: { past: Project[]; future: Project[] };
  saved: SavedProject[];
  /** корзина локальных проектов: удаление в браузере тоже обратимо */
  trash: { entry: SavedProject; deletedAt: number }[];
  toasts: Toast[];
  lastSavedAt: number;
  /** запись в браузере, с которой сейчас работаем (чтобы «Сохранить» обновлял её) */
  savedId: string | null;
  /** облачная сессия: null — гость/локальный режим */
  user: CloudUser | null;
  cloudChecked: boolean;
  cloudBusy: boolean;
  cloudRev: number;
  openCloudId: string | null;
  set: (p: Partial<State>) => void;
  initCloud: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (p: { email: string; password: string; name: string; org: string }) => Promise<boolean>;
  logout: () => Promise<void>;
  saveToCloud: (name?: string, opts?: { silent?: boolean }) => Promise<boolean>;
  pushCurrent: () => Promise<boolean>;
  openCloud: (id: string) => Promise<boolean>;
  newCloud: (name?: string) => Promise<boolean>;
  deleteCloud: (id: string, purge?: boolean) => Promise<boolean>;
  restoreCloud: (id: string) => Promise<boolean>;
  duplicateCloud: (id: string) => Promise<boolean>;
  syncCloudList: () => Promise<void>;
  setProject: (updater: (p: Project) => void, opts?: { silent?: boolean }) => void;
  patch: <K extends keyof Project>(key: K, value: Partial<Project[K]>) => void;
  setTab: (t: TabId) => void;
  setTheme: (t: Theme) => void;
  reset: () => void;
  load: (p: Project) => void;
  /** применить вариант комплектации: опорная конфигурация сравнения не сбрасывается */
  applyTier: (p: Project) => void;
  pasteJson: (text: string) => boolean;
  undo: () => void;
  redo: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  /** применить готовый проект-шаблон */
  applyTemplate: (preset: Project) => void;
  saveCurrent: (name?: string) => void;
  deleteSaved: (id: string) => void;
  restoreSaved: (id: string) => void;
  purgeSaved: (id: string) => void;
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
      tierBase: DEFAULT_PROJECT,
      theme: 'dark',
      tab: 'house',
      selectedOpening: null,
      showLabels: true,
      showDimensions: true,
      history: { past: [], future: [] },
      saved: [],
      trash: [],
      toasts: [],
      lastSavedAt: 0,
      savedId: null,
      user: null,
      cloudChecked: false,
      cloudBusy: false,
      cloudRev: 0,
      openCloudId: null,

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
          tierBase: structuredClone(DEFAULT_PROJECT),
          history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: [] },
          // сброс — это новый документ: иначе следующее «Сохранить» перезапишет
          // облачный проект, который пользователь сбрасывать не собирался
          openCloudId: null,
          cloudRev: 0,
          savedId: null,
        })),

      // смена открытого документа: облачная привязка сбрасывается, иначе автосейв
      // запишет локальный/чужой проект поверх облачного
      applyTier: (project) =>
        set((state) => ({
          project: normalizeProject(structuredClone(project)),
          history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: [] },
          lastSavedAt: Date.now(),
        })),

      load: (project) =>
        set((state) => ({
          project: normalizeProject(structuredClone(project)),
          tierBase: normalizeProject(structuredClone(project)),
          history: { past: [...state.history.past, state.project].slice(-HISTORY_LIMIT), future: [] },
          openCloudId: null,
          cloudRev: 0,
          // загруженный проект ещё не сохранён в браузере: первое «Сохранить» создаст запись
          savedId: null,
        })),

      pasteJson: (text) => {
        try {
          const parsed = JSON.parse(text);
          const proj: Project | undefined = parsed?.project ?? parsed;
          if (!proj?.house) {
            get().toast('В файле нет проекта — нужен JSON с полем house', 'warn');
            return false;
          }
          // старый файл не отвергаем: доводим до текущей схемы и говорим, что изменилось
          const oldSchema = typeof proj.schema === 'number' && proj.schema < SCHEMA_VERSION;
          get().load(proj);
          get().toast(
            oldSchema ? `Проект из файла схемы ${proj.schema} обновлён до ${SCHEMA_VERSION}` : 'Проект загружен из JSON',
            'ok',
          );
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


      initCloud: async () => {
        try {
          const { user } = await cloud.me();
          set({ user, cloudChecked: true });
        } catch {
          set({ user: null, cloudChecked: true });
        }
      },
      login: async (email, password) => {
        set({ cloudBusy: true });
        try {
          const { user } = await cloud.login(email, password);
          set({ user, cloudChecked: true, cloudBusy: false });
          get().toast(`С возвращением, ${user.name.split(' ')[0]}`, 'ok');
          return true;
        } catch (e) {
          set({ cloudBusy: false });
          get().toast(e instanceof Error ? e.message : 'Не удалось войти', 'warn');
          return false;
        }
      },
      register: async (payload) => {
        set({ cloudBusy: true });
        try {
          const { user } = await cloud.register(payload);
          set({ user, cloudChecked: true, cloudBusy: false });
          get().toast('Аккаунт создан — проекты теперь в облаке', 'ok');
          return true;
        } catch (e) {
          set({ cloudBusy: false });
          get().toast(e instanceof Error ? e.message : 'Не удалось зарегистрироваться', 'warn');
          return false;
        }
      },
      logout: async () => {
        await cloud.logout().catch(() => undefined);
        set({ user: null, openCloudId: null, cloudRev: 0 });
        get().toast('Вы вышли из облака, проекты остаются в браузере', 'info');
      },
      saveToCloud: async (name, opts) => {
        const { project, openCloudId } = get();
        const c = computeProject(project);
        const payload = { name: name ?? project.name, client: project.client, data: project, total: c.cost.total, area: c.totals.floorArea };
        set({ cloudBusy: true });
        try {
          if (openCloudId) {
            const res = await cloud.save(openCloudId, payload, get().cloudRev);
            set({ cloudRev: res.rev, lastSavedAt: Date.now(), cloudBusy: false });
          } else {
            const { id } = await cloud.create(payload);
            const listed = await cloud.list().catch(() => ({ projects: [] }));
            const found = listed.projects.find((x) => x.id === id);
            set({ openCloudId: id, cloudRev: found?.rev ?? 1, lastSavedAt: Date.now(), cloudBusy: false });
          }
          if (!opts?.silent) get().toast('Сохранено в облако', 'ok');
          return true;
        } catch (e) {
          set({ cloudBusy: false });
          if (e && typeof e === 'object' && 'status' in e && (e as { status: number }).status === 409) {
            get().toast('Проект изменён в другом месте — откройте заново из облака', 'warn');
          } else {
            get().toast(e instanceof Error ? e.message : 'Не удалось сохранить в облако', 'warn');
          }
          return false;
        }
      },
      pushCurrent: async () => (get().openCloudId ? get().saveToCloud() : Promise.resolve(false)),
      openCloud: async (id) => {
        set({ cloudBusy: true });
        try {
          const { project } = await cloud.get(id);
          if (!project.data) throw new Error('В проекте нет данных');
          get().load(project.data);
          set({ openCloudId: get().user ? id : null, cloudRev: project.rev, cloudBusy: false });
          get().toast(`Открыт «${project.name}» из облака`, 'ok');
          return true;
        } catch (e) {
          set({ cloudBusy: false });
          get().toast(e instanceof Error ? e.message : 'Не удалось открыть проект', 'warn');
          return false;
        }
      },
      newCloud: async (name) => {
        const p = structuredClone(DEFAULT_PROJECT);
        p.name = name || `Новый проект ${new Date().toLocaleDateString('ru-RU')}`;
        get().load(p);
        set({ openCloudId: null, cloudRev: 0 });
        return get().saveToCloud(p.name);
      },
      restoreCloud: async (id) => {
        try {
          await cloud.restore(id);
          get().toast('Проект восстановлен из корзины', 'ok');
          return true;
        } catch (e) {
          get().toast(e instanceof Error ? e.message : 'Не удалось восстановить', 'warn');
          return false;
        }
      },
      deleteCloud: async (id, purge = false) => {
        try {
          await cloud.remove(id, purge);
          if (get().openCloudId === id) set({ openCloudId: null, cloudRev: 0 });
          get().toast(purge ? 'Проект стёрт навсегда' : 'Проект в корзине — можно вернуть', 'info');
          return true;
        } catch (e) {
          get().toast(e instanceof Error ? e.message : 'Не удалось удалить', 'warn');
          return false;
        }
      },
      duplicateCloud: async (id) => {
        try {
          await cloud.duplicate(id);
          get().toast('Создана копия в облаке', 'ok');
          return true;
        } catch (e) {
          get().toast(e instanceof Error ? e.message : 'Не удалось скопировать', 'warn');
          return false;
        }
      },
      syncCloudList: async () => {
        await cloud.list().catch(() => undefined);
      },

      applyTemplate: (preset: Project) => {
        const p = normalizeProject(structuredClone(preset));
        get().load(p);
        get().toast(`Применён шаблон «${p.name}»`, 'ok');
      },

      saveCurrent: (name) => {
        const { project, saved, savedId } = get();
        const c = computeProject(project);
        const entry: SavedProject = {
          id: savedId ?? uid(),
          name: name ?? project.name,
          total: c.cost.total,
          area: c.totals.floorArea,
          updated: Date.now(),
          project: structuredClone(project),
        };
        // сохранение поверх своей же записи вместо бесконечных копий
        const rest = saved.filter((x) => x.id !== entry.id);
        const existed = rest.length !== saved.length;
        // при переполнении теряется самая старая запись — говорим об этом,
        // иначе проект молча исчезает из рабочего пространства
        const dropped = rest.length >= 24 ? rest[rest.length - 1] : null;
        set({ saved: [entry, ...rest].slice(0, 24), savedId: entry.id, lastSavedAt: Date.now() });
        get().toast(
          existed
            ? 'Проект обновлён в браузере'
            : dropped
              ? `Проект сохранён · вместо самой старой записи «${dropped.name}» — в рабочем пространстве не больше 24 проектов`
              : 'Проект сохранён в браузере',
          'ok',
        );
      },

      deleteSaved: (id) =>
        set((s) => {
          const removed = s.saved.find((x) => x.id === id);
          return {
            saved: s.saved.filter((x) => x.id !== id),
            savedId: s.savedId === id ? null : s.savedId,
            // удаление в браузере больше не безвозвратно: запись лежит в корзине
            trash: removed ? [{ entry: removed, deletedAt: Date.now() }, ...s.trash].slice(0, 24) : s.trash,
          };
        }),

      restoreSaved: (id) => {
        const item = get().trash.find((x) => x.entry.id === id);
        if (!item) return;
        set((s) => ({
          saved: [item.entry, ...s.saved].slice(0, 24),
          trash: s.trash.filter((x) => x.entry.id !== id),
        }));
        get().toast(`«${item.entry.name}» вернулся в проекты`, 'ok');
      },

      purgeSaved: (id) =>
        set((s) => ({
          trash: s.trash.filter((x) => x.entry.id !== id),
        })),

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
        set({ savedId: src.id });
        get().toast(`Открыт «${src.name}»`, 'ok');
      },
    }),
    {
      name: 'novostroy-v1',
      // 4: из состояния убраны неиспользуемые selectedWall/selectedMember,
      // из проекта — board.stockLength и roof.sheathing (устаревшие ключи
      // в хранилище больше не нужны)
      version: 4,
      // страховка от повреждённого хранилища: проект всегда есть, история и списки — массивы
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return {
          ...current,
          ...p,
          project: p.project ? normalizeProject(p.project as Project) : DEFAULT_PROJECT,
          // опорная конфигурация вариантов: если её нет (старое хранилище),
          // берём текущий проект — панель просто пересоберёт сравнение от него
          tierBase: p.tierBase
            ? normalizeProject(p.tierBase as Project)
            : p.project
              ? normalizeProject(p.project as Project)
              : DEFAULT_PROJECT,
          saved: Array.isArray(p.saved) ? p.saved : [],
          tab: p.tab ?? current.tab,
          theme: p.theme === 'light' ? 'light' : 'dark',
        } as State;
      },
      migrate: (persisted: unknown) => {
        const state = (persisted ?? {}) as Partial<State>;
        // повреждённое или пустое хранилище не должно ронять приложение
        state.project = state.project ? normalizeProject(state.project as Project) : DEFAULT_PROJECT;
        if (!Array.isArray(state.saved)) state.saved = [];
        return state as State;
      },
      partialize: (s) => ({
        project: s.project,
        tierBase: s.tierBase,
        theme: s.theme,
        saved: s.saved,
        trash: s.trash,
        savedId: s.savedId,
        openCloudId: s.openCloudId,
        cloudRev: s.cloudRev,
      }),
    },
  ),
);
