export function formatSignedUp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const formatted = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `Signed up ${formatted}`;
}

export function initials(first: string, last: string): string {
  const a = (first.trim()[0] ?? '').toUpperCase();
  const b = (last.trim()[0] ?? '').toUpperCase();
  return (a + b) || '?';
}

export function faviconUrl(host: string): string {
  return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
