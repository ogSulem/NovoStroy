import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  Copy,
  Download,
  FolderOpen,
  History,
  Link2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Upload,
  X,
} from 'lucide-react';
import { useStore } from '../store';
import { useModal } from '../lib/useModal';
import { cloud, cloudAvailable, type CloudProject, type Snapshot } from '../lib/cloud';
import { fmt, money } from '../lib/cut';

type Tab = 'projects' | 'team' | 'history';

/**
 * Облачные проекты, команда и история версий.
 * Если бэкенда нет (статическая сборка) — панель честно об этом говорит.
 */
export default function CloudPanel({
  open,
  onClose,
  onOrgSettings,
}: {
  open: boolean;
  onClose: () => void;
  onOrgSettings?: () => void;
}) {
  const { user, cloudBusy, login, register, logout, openCloud, newCloud, deleteCloud, restoreCloud, duplicateCloud, openCloudId, pushCurrent, toast, project } =
    useStore();
  // setState — ссылка на уровне модуля: в зависимостях эффекта она не меняется
  // и писать её в useMemo-массив незачем
  const set = useStore.setState;
  const [tab, setTab] = useState<Tab>('projects');
  const [hasCloud, setHasCloud] = useState<boolean | null>(null);
  const [list, setList] = useState<CloudProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  const [team, setTeam] = useState<{ id: string; name: string; email: string; role: string; initials: string; last_seen: number | null }[]>([]);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ email: '', name: '', password: '' });
  const [shareUrl, setShareUrl] = useState('');
  const [trash, setTrash] = useState<CloudProject[]>([]);
  const [showTrash, setShowTrash] = useState(false);

  useEffect(() => {
    if (!open) return;
    cloudAvailable().then(setHasCloud);
  }, [open]);

  const refresh = useMemo(
    () => async () => {
      if (!user) return;
      setLoading(true);
      try {
        const { projects } = await cloud.list();
        setList(projects ?? []);
        // текущий проект мог быть изменён в другом окне — обновляем и версию
        const current = (projects ?? []).find((x) => x.id === useStore.getState().openCloudId);
        if (current && current.rev !== useStore.getState().cloudRev) set({ cloudRev: current.rev });
        if (tab === 'team') setTeam((await cloud.team()).team ?? []);
      } catch {
        /* тост уже покажет стор */
      } finally {
        setLoading(false);
      }
    },
    [set, user, tab],
  );

  useEffect(() => {
    if (open && user) void refresh();
  }, [open, user, refresh]);

  useEffect(() => {
    if (!open || !user || tab !== 'history' || !openCloudId) return;
    cloud
      .snapshots(openCloudId)
      .then((r) => setSnaps(r.snapshots ?? []))
      .catch(() => setSnaps([]));
  }, [open, user, tab, openCloudId]);

  // хук обязателен до раннего return — вынесен выше проверки open
  useModal(open, onClose);

  if (!open) return null;

  const filtered = (list ?? []).filter((x) => !q.trim() || `${x.name} ${x.client ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  const submitAuth = async () => {
    const ok = mode === 'login' ? await login(email.trim(), password) : await register({ email: email.trim(), password, name: name.trim() || email, org: org.trim() || 'Моя бригада' });
    if (ok) void refresh();
  };

  const doShare = async () => {
    if (!openCloudId) {
      toast('Сначала сохраните проект в облако', 'warn');
      return;
    }
    try {
      const { url } = await cloud.share(openCloudId, 0);
      const abs = url.startsWith('http') ? url : `${location.origin}${url}`;
      setShareUrl(abs);
      await navigator.clipboard?.writeText(abs).catch(() => undefined);
      toast('Ссылка скопирована — открывается без входа', 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось создать ссылку', 'warn');
    }
  };

  /** корзина: список удалённых и возврат — удаление больше не «навсегда» */
  const loadTrash = async () => {
    try {
      const { projects } = await cloud.trash();
      setTrash(projects ?? []);
    } catch {
      setTrash([]);
    }
  };

  const restoreProject = async (id: string, name: string) => {
    const ok = await restoreCloud(id);
    if (ok) {
      await loadTrash();
      void refresh();
      toast(`«${name}» вернулся в проекты`, 'ok');
    }
  };

  const purgeProject = async (id: string, name: string) => {
    if (!confirm(`Стереть «${name}» навсегда? Вернуть будет нельзя.`)) return;
    const ok = await deleteCloud(id, true);
    if (ok) await loadTrash();
  };

  const restore = async (snap: Snapshot) => {
    if (!openCloudId) return;
    try {
      const { snapshot } = await cloud.snapshot(openCloudId, snap.id);
      useStore.getState().load(snapshot.data);
      toast(`Восстановлена версия от ${new Date(snap.created_at).toLocaleString('ru-RU')}`, 'ok');
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось восстановить', 'warn');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[58] flex items-end justify-center p-0 sm:grid sm:place-items-center sm:p-4"
      style={{ background: 'rgba(8,6,16,.62)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Облако и команда"
    >
      <div
        className="flex w-full max-w-[820px] flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
        style={{
          background: 'var(--panel-solid)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 40px 90px -30px rgba(0,0,0,.8)',
          maxHeight: '90dvh',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold tracking-tight">
              <Cloud size={16} style={{ color: 'var(--accent)' }} /> Облако NovoStroy
            </h2>
            <p className="mt-0.5 truncate text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              {hasCloud === false
                ? 'Синхронизация и команда'
                : user
                  ? `${user.org?.name ?? '—'} · ${user.name} · ${user.role === 'owner' ? 'владелец' : 'участник'}`
                  : 'Проекты, команда и история версий на вашем сервере'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {user && (
              <button className="btn btn-ghost btn-sm !p-1.5" title="Выйти" onClick={() => void logout()} aria-label="Выйти">
                <LogOut size={15} />
              </button>
            )}
            {user && onOrgSettings && (
              <button className="btn btn-ghost btn-sm !p-1.5" title="Настройки организации" onClick={onOrgSettings} aria-label="Настройки организации">
                <Settings size={15} />
              </button>
            )}
            <button className="btn btn-ghost btn-sm !p-1.5" onClick={onClose} aria-label="Закрыть">
              <X size={16} />
            </button>
          </div>
        </div>

        {hasCloud === null && (
          <div className="grid place-items-center p-10 text-[12px]" style={{ color: 'var(--text-mute)' }}>
            Проверяем сервер…
          </div>
        )}

        {hasCloud === false && (
          <div className="space-y-3 p-4">
            <div className="flex items-start gap-2.5 rounded-[14px] border p-3.5 text-[12px] leading-relaxed" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
              <Cloud size={16} style={{ color: 'var(--accent)' }} className="mt-0.5 shrink-0" />
              <div>
                <b className="text-[12.5px]">Проект работает в этом браузере</b>
                <p className="mt-1" style={{ color: 'var(--text-dim)' }}>
                  Расчёты, раскрой и документы доступны полностью. Совместная работа, история версий и ссылки для заказчика
                  открываются при подключении сервера — на отдельном адресе или в корпоративной сети.
                </p>
              </div>
            </div>
            <div className="rounded-[14px] border p-3.5" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold">
                <ShieldCheck size={14} style={{ color: 'var(--good)' }} /> Что остаётся доступно
              </div>
              <ul className="mt-2 space-y-1 text-[11.5px] leading-snug" style={{ color: 'var(--text-dim)' }}>
                <li>• Смета, ведомость и карта раскроя</li>
                <li>• Ссылка на проект и печать комплекта документов</li>
                <li>• Сохранение проектов в рабочем пространстве</li>
              </ul>
            </div>
          </div>
        )}

        {hasCloud && !user && (
          <div className="grid gap-4 p-4 sm:grid-cols-[1.1fr_.9fr]">
            <div className="space-y-2.5">
              <div className="seg w-full">
                <button data-on={mode === 'login'} className="flex-1" onClick={() => setMode('login')}>
                  Вход
                </button>
                <button data-on={mode === 'register'} className="flex-1" onClick={() => setMode('register')}>
                  Регистрация
                </button>
              </div>
              <label className="block">
                <div className="lbl mb-1.5">E-mail</div>
                <input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ivan@example.ru" />
              </label>
              <label className="block">
                <div className="lbl mb-1.5">Пароль</div>
                <input
                  className="field"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="минимум 8 символов"
                  onKeyDown={(e) => e.key === 'Enter' && void submitAuth()}
                />
              </label>
              {mode === 'register' && (
                <>
                  <label className="block">
                    <div className="lbl mb-1.5">Как вас зовут</div>
                    <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Иван Петров" />
                  </label>
                  <label className="block">
                    <div className="lbl mb-1.5">Компания / бригада</div>
                    <input className="field" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Бригада Ивана" />
                  </label>
                </>
              )}
              <button className="btn btn-primary w-full" onClick={() => void submitAuth()} disabled={cloudBusy}>
                {mode === 'login' ? <LogIn size={15} /> : <UserPlus size={15} />}
                {cloudBusy ? 'Секунду…' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
              </button>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                Пароли хранятся как scrypt-хеши, сессия — в HttpOnly-cookie. Данные ваши: сервер и база ваши.
              </p>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 text-[12px] font-extrabold">
                <ShieldCheck size={14} style={{ color: 'var(--good)' }} /> Что даёт облако
              </div>
              <ul className="mt-2 space-y-1.5 text-[11.5px] leading-snug" style={{ color: 'var(--text-dim)' }}>
                <li>• Проекты на сервере, а не только в браузере</li>
                <li>• Команда: у каждого свой вход, общая база объектов</li>
                <li>• История версий и восстановление одним нажатием</li>
                <li>• Ссылки на проект для заказчика без входа</li>
                <li>• Защита от перезаписи чужих правок (версии + 409)</li>
              </ul>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-[11px]" style={{ background: 'var(--panel-2)', color: 'var(--text-mute)' }}>
                <span>Демо-доступ</span>
                <button
                  className="font-bold"
                  style={{ color: 'var(--accent)' }}
                  onClick={() => {
                    setEmail('demo@novostroy.local');
                    setPassword('demo12345');
                    setMode('login');
                  }}
                >
                  заполнить
                </button>
              </div>
            </div>
          </div>
        )}

        {hasCloud && user && (
          <>
            <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: 'var(--border)' }}>
              {(
                [
                  ['projects', 'Проекты', <FolderOpen size={13} key="p" />],
                  ['team', 'Команда', <Users size={13} key="t" />],
                  ['history', 'Версии', <History size={13} key="h" />],
                ] as const
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  className="btn btn-sm"
                  onClick={() => setTab(id)}
                  style={{
                    background: tab === id ? 'var(--accent-soft)' : 'transparent',
                    color: tab === id ? 'var(--accent)' : 'var(--text-dim)',
                    borderColor: tab === id ? 'color-mix(in oklab, var(--accent) 40%, transparent)' : 'transparent',
                  }}
                >
                  {icon} {label}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-1.5">
                <button className="btn btn-ghost btn-sm !p-1.5" onClick={() => void refresh()} title="Обновить" aria-label="Обновить">
                  <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {tab === 'projects' && (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-mute)' }} />
                      <input className="field pl-7" placeholder="Поиск по проектам и заказчикам" value={q} onChange={(e) => setQ(e.target.value)} />
                    </div>
                    <button
                      className="btn btn-sm min-h-9 min-w-9 !px-0"
                      title="Корзина"
                      aria-label="Корзина"
                      aria-pressed={showTrash}
                      onClick={() => {
                        const next = !showTrash;
                        setShowTrash(next);
                        if (next) void loadTrash();
                      }}
                      style={{ color: showTrash ? 'var(--accent)' : 'var(--text-dim)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const ok = await newCloud();
                        if (ok) {
                          onClose();
                          void refresh();
                        }
                      }}
                      disabled={cloudBusy}
                    >
                      <Plus size={14} /> Новый
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button className="btn btn-sm" onClick={() => void pushCurrent()} disabled={cloudBusy || !openCloudId} title="Сохранить текущий проект">
                      <Upload size={13} /> {openCloudId ? 'Сохранить текущий' : 'Текущий не в облаке'}
                    </button>
                    <button className="btn btn-sm" onClick={() => void doShare()} disabled={!openCloudId}>
                      <Link2 size={13} /> Ссылка заказчику
                    </button>
                    {shareUrl && (
                      <button
                        className="btn btn-sm"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(shareUrl);
                            toast('Ссылка скопирована', 'ok');
                          } catch {
                            toast('Браузер не дал доступ к буферу — выделите ссылку вручную', 'warn');
                          }
                        }}
                      >
                        <Copy size={13} /> скопировать
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      onClick={async () => {
                        // копирование в буфер может быть запрещено (http, политика) —
                        // «в буфере» говорить нельзя, не проверив
                        try {
                          await navigator.clipboard.writeText(JSON.stringify({ app: 'NovoStroy', project }, null, 2));
                          toast('JSON проекта в буфере', 'ok');
                        } catch {
                          toast('Браузер не дал доступ к буферу — скачайте JSON кнопкой в «Мои проекты»', 'warn');
                        }
                      }}
                    >
                      <Download size={13} /> JSON
                    </button>
                  </div>

                  {showTrash && (
                    <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)', background: 'var(--panel-2)' }}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11.5px] font-extrabold">Корзина</span>
                        <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                          {trash.length ? `${trash.length} удалённых` : 'пусто'}
                        </span>
                      </div>
                      {trash.length === 0 && (
                        <p className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                          Удалённые проекты хранятся здесь, пока вы не сотрёте их окончательно.
                        </p>
                      )}
                      {trash.map((x) => (
                        <div key={x.id} className="flex items-center gap-2 border-t py-1.5 first:border-0" style={{ borderColor: 'var(--border)' }}>
                          <span className="min-w-0 flex-1 truncate text-[11.5px]">{x.name}</span>
                          <button className="btn btn-sm !px-1.5" onClick={() => void restoreProject(x.id, x.name)} title="Вернуть проект">
                            Вернуть
                          </button>
                          <button
                            className="btn btn-ghost btn-sm !p-1"
                            title="Стереть навсегда"
                            aria-label={`Стереть «${x.name}» навсегда`}
                            onClick={() => void purgeProject(x.id, x.name)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {filtered.length === 0 && (
                    <div className="grid place-items-center gap-1 py-12 text-center">
                      <FolderOpen size={26} style={{ color: 'var(--text-mute)' }} />
                      <p className="text-[13px] font-bold">Пока пусто</p>
                      <p className="max-w-[280px] text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                        Создайте проект или сохраните текущий — он появится здесь и будет доступен команде.
                      </p>
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {filtered.map((x) => (
                      <div key={x.id} className="group rounded-xl border p-3" style={{ borderColor: openCloudId === x.id ? 'color-mix(in oklab, var(--accent) 50%, transparent)' : 'var(--border)' }}>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            className="min-w-0 flex-1 text-left"
                            onClick={async () => {
                              const ok = await openCloud(x.id);
                              if (ok) onClose();
                            }}
                          >
                            <div className="truncate text-[13px] font-extrabold">{x.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                              <Clock size={10} />
                              {new Date(x.updated_at).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                              {x.client ? <span>· {x.client}</span> : null}
                              <span className="chip" style={{ padding: '0 5px', fontSize: 11 }}>v{x.rev}</span>
                            </div>
                          </button>
                          <div className="flex gap-0.5">
                            <button className="btn btn-ghost btn-sm !p-1" title="Дублировать" onClick={() => void duplicateCloud(x.id).then(() => refresh())}>
                              <Copy size={12} />
                            </button>
                            <button
                              className="btn btn-ghost btn-sm !p-1"
                              title="Удалить"
                              onClick={() => {
                                if (confirm(`Удалить «${x.name}»? Проект попадёт в корзину — вернуть можно оттуда.`))
                                  void deleteCloud(x.id).then(async () => {
                                    await refresh();
                                    if (showTrash) await loadTrash();
                                  });
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="chip">{fmt(x.area || 0)} м²</span>
                          <span className="tnum text-[12px] font-extrabold">{money(x.total || 0)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'team' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[12px]" style={{ color: 'var(--text-mute)' }}>
                      {team.length} чел. в «{user.org?.name}»
                    </div>
                    {user.role === 'owner' && (
                      <button className="btn btn-primary btn-sm" onClick={() => setInviteOpen((v) => !v)}>
                        <UserPlus size={13} /> Пригласить
                      </button>
                    )}
                  </div>
                  {inviteOpen && (
                    <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input className="field" placeholder="e-mail" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
                        <input className="field" placeholder="Имя" value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} />
                        <input className="field" placeholder="пароль от 8 символов" value={invite.password} onChange={(e) => setInvite({ ...invite, password: e.target.value })} />
                      </div>
                      <div className="flex gap-2">
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            try {
                              await cloud.invite(invite);
                              toast('Участник добавлен — передайте ему пароль', 'ok');
                              setInvite({ email: '', name: '', password: '' });
                              setInviteOpen(false);
                              setTeam((await cloud.team()).team);
                            } catch (e) {
                              toast(e instanceof Error ? e.message : 'Не удалось пригласить', 'warn');
                            }
                          }}
                        >
                          <Check size={13} /> Добавить
                        </button>
                        <button className="btn btn-sm" onClick={() => setInviteOpen(false)}>
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {team.map((m) => (
                      <div key={m.id} className="flex items-center gap-2.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white" style={{ background: 'linear-gradient(140deg,#a880ff,#6a1dda)' }}>
                          {m.initials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-bold">{m.name}</div>
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-mute)' }}>
                            {m.email}
                          </div>
                        </div>
                        <span className="chip" style={{ fontSize: 11 }}>
                          {m.role === 'owner' ? 'владелец' : 'участник'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-2.5">
                  {!openCloudId && <p className="text-[12px]" style={{ color: 'var(--text-mute)' }}>Откройте облачный проект, чтобы увидеть версии.</p>}
                  {openCloudId && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn btn-sm"
                        onClick={async () => {
                          try {
                            const label = prompt('Название версии', `Перед правками ${new Date().toLocaleDateString('ru-RU')}`) ?? 'версия';
                            await cloud.createSnapshot(openCloudId, label, project);
                            setSnaps((await cloud.snapshots(openCloudId)).snapshots);
                            toast('Версия сохранена', 'ok');
                          } catch (e) {
                            toast(e instanceof Error ? e.message : 'Не удалось', 'warn');
                          }
                        }}
                      >
                        <History size={13} /> Зафиксировать версию
                      </button>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {snaps.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-bold">{s.label || 'версия'}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                            v{s.rev} · {new Date(s.created_at).toLocaleString('ru-RU')} · {s.author ?? '—'}
                          </div>
                        </div>
                        <button className="btn btn-sm" onClick={() => void restore(s)}>
                          Восстановить
                        </button>
                      </div>
                    ))}
                    {openCloudId && snaps.length === 0 && (
                      <p className="text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
                        Версии создаются автоматически при сохранении (не чаще раза в 30 минут) и вручную.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
