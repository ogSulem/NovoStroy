/**
 * Проект в ссылке: Base64URL от UTF-8.
 *
 * Раньше кодировали через btoa(unescape(encodeURIComponent(...))): `unescape`
 * устарел и на эмодзи (суррогатных парах) рвёт строку — в проекте появлялся
 * битый JSON, и ссылка открывалась пустой. TextEncoder/TextDecoder такой ошибки
 * не дают и работают в любом браузере, который нам нужен.
 */

const toB64Url = (bytes: Uint8Array) => {
  let bin = '';
  // чанками: String.fromCharCode(...bytes) на большом проекте переполняет стек
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64Url = (s: string) => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** JSON → короткий URL-безопасный код (без «+», «/» и «=», которые ломает мессенджер) */
export function encodeProject(data: unknown): string {
  return toB64Url(new TextEncoder().encode(JSON.stringify(data)));
}

/** Обратное преобразование; null — если строка испорчена, а не исключение */
export function decodeProject(code: string): unknown | null {
  try {
    return JSON.parse(new TextDecoder().decode(fromB64Url(code)));
  } catch {
    return null;
  }
}
