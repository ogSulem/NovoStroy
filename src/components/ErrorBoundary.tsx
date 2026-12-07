import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  error: Error | null;
}

/** Keeps the builder usable when WebGL is unavailable or a scene fails. */
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode; label?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn('[NovoStroy] render error:', error.message);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid h-full w-full place-items-center p-6" style={{ background: 'var(--bg-soft)' }}>
          <div className="max-w-[360px] text-center">
            <div
              className="mx-auto grid h-12 w-12 place-items-center rounded-2xl"
              style={{ background: 'color-mix(in oklab, var(--warn) 16%, transparent)', color: 'var(--warn)' }}
            >
              <AlertTriangle size={22} />
            </div>
            <h3 className="mt-3 text-[14px] font-extrabold">{this.props.label ?? 'Не удалось отрисовать 3D'}</h3>
            <p className="mt-1 text-[11.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>
              Похоже, браузер не дал доступ к WebGL. Все расчёты, раскрой и смета работают — перезагрузите страницу
              или откройте её в другом браузере.
            </p>
            <button className="btn btn-primary btn-sm mt-3" onClick={() => this.setState({ error: null })}>
              <RotateCcw size={14} /> Повторить
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
