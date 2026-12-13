import { useEffect, useRef } from 'react';

/**
 * Поведение модального окна: Esc закрывает, фон не прокручивается,
 * фокус возвращается туда, откуда окно открыли.
 *
 * Раньше Escape работал только в палитре команд и мобильном меню, а
 * CloudPanel, OrgSettings и подсказки закрывались только мышью — с клавиатуры
 * из них было не выйти. При этом страница под окном продолжала ехать.
 */
export function useModal(open: boolean, onClose: () => void) {
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = (document.activeElement as HTMLElement) ?? null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);

    // блокируем прокрутку фона, не теряя текущую позицию
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      // фокус возвращаем на кнопку, которой открыли окно: иначе он «улетает» в body
      opener.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);
}
