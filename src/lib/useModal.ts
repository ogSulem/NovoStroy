import { useEffect, useRef } from 'react';

/**
 * Поведение модального окна: Esc закрывает, фон не прокручивается,
 * фокус возвращается туда, откуда окно открыли.
 *
 * Раньше Escape работал только в палитре команд и мобильном меню, а
 * CloudPanel, OrgSettings и подсказки закрывались только мышью — с клавиатуры
 * из них было не выйти. При этом страница под окном продолжала ехать.
 */
/**
 * Блокировка прокрутки считается по счётчику: если открыть подсказки поверх
 * окна экспорта, закрытие одного окна не должно возвращать страницу в
 * прокрутку под ещё открытым. Раньше каждое окно запоминало «предыдущее»
 * значение и восстанавливало его вслепую — получался залипший overflow.
 */
let locks = 0;
let savedOverflow = '';

function lockScroll() {
  // если кто-то (браузер, расширение) уже выставил hidden — восстанавливаем ноль,
  // иначе залипнет
  if (locks === 0) savedOverflow = document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
  locks += 1;
  document.body.style.overflow = 'hidden';
}

function unlockScroll() {
  locks = Math.max(0, locks - 1);
  if (locks === 0) document.body.style.overflow = savedOverflow;
}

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

    lockScroll();

    return () => {
      document.removeEventListener('keydown', onKey, true);
      unlockScroll();
      // фокус возвращаем на кнопку, которой открыли окно: иначе он «улетает» в body
      opener.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);
}
