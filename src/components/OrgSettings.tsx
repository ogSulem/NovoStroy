import { useEffect, useState } from 'react';
import { Building2, Check, Cloud, RotateCcw, Save, X } from 'lucide-react';
import { useStore } from '../store';
import { useModal } from '../lib/useModal';
import { cloud } from '../lib/cloud';
import { money } from '../lib/cut';

interface OrgSettingsData {
  company?: string;
  phone?: string;
  site?: string;
  manager?: string;
  /** прайс организации: значения совпадают с ключами PriceConfig */
  prices?: Record<string, number>;
  marginPct?: number;
}

const PRICE_FIELDS: [string, string, string][] = [
  ['lumberM3', 'Пиломатериал', '₽/м³'],
  ['sheet15', 'OSB 15 мм', '₽/лист'],
  ['sheet12', 'OSB 12 мм', '₽/лист'],
  ['insulationM2', 'Утеплитель', '₽/м²'],
  ['deckBoardM', 'Доска пола', '₽/м²'],
  ['concreteM3', 'Бетон ленты', '₽/м³'],
  ['membraneM2', 'Мембрана', '₽/м²'],
  ['fastenersM3', 'Крепёж', '₽/м³'],
  ['laborM2', 'Сборка', '₽/м²'],
  ['laborRoofM2', 'Кровельные работы', '₽/м²'],
  ['laborFloorM2', 'Полы', '₽/м²'],
  ['ridgeM', 'Конёк и планки', '₽/м'],
  ['underlayM2', 'Гидроизоляция', '₽/м²'],
  ['sheet18', 'OSB 18 мм', '₽/лист'],
  ['sheet22', 'OSB 22 мм', '₽/лист'],
  ['foundationM', 'Работы по фундаменту', '₽/м'],
  ['delivery', 'Доставка', '₽'],
];

/**
 * Настройки организации: единый прайс и брендинг для всех проектов команды.
 * Хранятся на сервере; кнопка «Применить к проекту» переносит их в текущую смету.
 */
export default function OrgSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, toast, setProject, project } = useStore();
  const [data, setData] = useState<OrgSettingsData>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    cloud
      .settings()
      .then((r) => {
        const s = (r.settings ?? {}) as OrgSettingsData;
        setData({
          ...s,
          company: s.company ?? project.branding.company,
          phone: s.phone ?? project.branding.phone,
          manager: s.manager ?? project.branding.manager,
          prices: s.prices ?? { ...project.prices },
          marginPct: s.marginPct ?? project.prices.marginPct,
        });
      })
      .catch(() => setData({ prices: { ...project.prices }, marginPct: project.prices.marginPct }))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  useModal(open, onClose);

  if (!open) return null;

  const setPrice = (k: string, v: number) => setData((d) => ({ ...d, prices: { ...d.prices, [k]: v } }));

  const save = async () => {
    setSaving(true);
    try {
      await cloud.saveSettings(data as Record<string, unknown>);
      toast('Настройки организации сохранены', 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось сохранить', 'warn');
    } finally {
      setSaving(false);
    }
  };

  const applyToProject = () => {
    setProject((p) => {
      p.branding = {
        ...p.branding,
        company: data.company ?? p.branding.company,
        phone: data.phone ?? p.branding.phone,
        site: data.site ?? p.branding.site,
        manager: data.manager ?? p.branding.manager,
      };
      // в сохранённом прайсе могли остаться устаревшие ключи (например roofM2) —
      // переносим только те, что реально есть в схеме проекта
      if (data.prices) {
        for (const [k, v] of Object.entries(data.prices)) {
          if (typeof v === 'number' && Number.isFinite(v) && k in p.prices) {
            (p.prices as unknown as Record<string, number>)[k] = v;
          }
        }
      }
      if (typeof data.marginPct === 'number') p.prices.marginPct = data.marginPct;
    });
    toast('Прайс и брендинг применены к текущему проекту', 'ok');
    onClose();
  };

  const diff = Object.entries(data.prices ?? {}).filter(([k, v]) => {
    const cur = (project.prices as unknown as Record<string, number>)[k];
    return typeof cur === 'number' && cur !== v;
  }).length;

  return (
    <div
      className="no-print fixed inset-0 z-[58] flex items-end justify-center p-0 sm:grid sm:place-items-center sm:p-4"
      style={{ background: 'rgba(8,6,16,.62)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Настройки организации"
    >
      <div
        className="flex w-full max-w-[720px] flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl"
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
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold tracking-tight">
              <Building2 size={16} style={{ color: 'var(--accent)' }} /> Настройки организации
            </h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-mute)' }}>
              {user ? `${user.org?.name ?? ''} — общий прайс, брендинг и наценка` : 'Доступно в облачном режиме'}
            </p>
          </div>
          <button className="btn btn-ghost btn-sm !p-1.5" onClick={onClose} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>

        {!user && (
          <div className="p-4 text-[12px]" style={{ color: 'var(--text-dim)' }}>
            <p className="flex items-center gap-2">
              <Cloud size={14} /> Войдите в облако, чтобы настроить общий прайс для команды.
            </p>
          </div>
        )}

        {user && loading && <div className="p-8 text-center text-[12px]" style={{ color: 'var(--text-mute)' }}>Загружаем…</div>}

        {user && !loading && (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <div className="lbl mb-1.5">Брендинг в документах</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className="field" placeholder="Компания" value={data.company ?? ''} onChange={(e) => setData({ ...data, company: e.target.value })} />
                  <input className="field" placeholder="Телефон" value={data.phone ?? ''} onChange={(e) => setData({ ...data, phone: e.target.value })} />
                  <input className="field" placeholder="Сайт" value={data.site ?? ''} onChange={(e) => setData({ ...data, site: e.target.value })} />
                  <input className="field" placeholder="Менеджер" value={data.manager ?? ''} onChange={(e) => setData({ ...data, manager: e.target.value })} />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="lbl">Прайс организации</div>
                  <label className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    Наценка
                    <input
                      className="field !w-16 !py-1 text-center"
                      type="number"
                      min={0}
                      max={60}
                      value={data.marginPct ?? 0}
                      onChange={(e) => setData({ ...data, marginPct: Number(e.target.value) })}
                    />
                    %
                  </label>
                </div>
                <div className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
                  {PRICE_FIELDS.map(([key, label, unit]) => (
                    <label key={key} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1" style={{ background: 'var(--panel-2)' }}>
                      <span className="truncate text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                        {label} <span style={{ color: 'var(--text-mute)' }}>{unit}</span>
                      </span>
                      <input
                        className="field !w-[92px] !py-1 text-right tnum"
                        type="number"
                        value={data.prices?.[key] ?? 0}
                        onChange={(e) => setPrice(key, Number(e.target.value))}
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                  В проекте сейчас: пиломатериал {money(project.prices.lumberM3)}/м³ · сборка {money(project.prices.laborM2)}/м² · наценка{' '}
                  {project.prices.marginPct}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3" style={{ borderColor: 'var(--border)' }}>
              <button className="btn btn-primary btn-sm" onClick={() => void save()} disabled={saving}>
                <Save size={14} /> {saving ? 'Сохраняем…' : 'Сохранить для команды'}
              </button>
              <button className="btn btn-sm" onClick={applyToProject} disabled={diff === 0 && !data.company}>
                <Check size={14} /> Применить к проекту
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setData({ ...data, prices: { ...project.prices }, marginPct: project.prices.marginPct })}
                title="Взять цены из текущего проекта"
              >
                <RotateCcw size={14} /> Из проекта
              </button>
              {diff > 0 && (
                <span className="chip" style={{ fontSize: 11 }}>
                  {diff} цен(ы) отличаются
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
