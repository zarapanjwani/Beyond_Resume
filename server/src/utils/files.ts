/** Safe file name for Content-Disposition headers. */
export function sanitizeFilename(name: string, fallback = 'download'): string {
  const cleaned = name.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, '_').replace(/^\.+/, '').slice(0, 100);
  return cleaned || fallback;
}
