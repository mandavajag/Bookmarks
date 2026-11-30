/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { faviconUrl, normalizeTag, normalizeTags, parseHttpUrl, cleanTitle, cleanNotes, escapeLike } from './bookmarks';

describe('parseHttpUrl', () => {
  it('accepts http(s) and strips a leading www from the host', () => {
    const a = parseHttpUrl('https://www.example.com/article');
    expect(a).toEqual({ url: 'https://www.example.com/article', host: 'example.com' });
    expect(parseHttpUrl('http://localhost:3000/x')?.host).toBe('localhost');
  });
  it('rejects credentials, other schemes, and junk', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.com', 'https://user:pass@evil.com', 'not a url', '', null, 1, 'https://']) {
      expect(parseHttpUrl(bad as never), String(bad)).toBeNull();
    }
  });
});

describe('tags, title, notes', () => {
  it('normalizes and de-duplicates tags', () => {
    expect(normalizeTag(' Design ')).toBe('design');
    expect(normalizeTag('C++')).toBe('c++');
    expect(normalizeTags(['Design', 'design', 'dev'])).toEqual(['design', 'dev']);
    expect(normalizeTag('')).toBeNull();
    expect(normalizeTag('no spaces ok-though')).toBe('no-spaces-ok-though');
    expect(normalizeTags(['a'.repeat(33)])).toBeNull();
    expect(normalizeTags('design')).toBeNull();
  });
  it('cleans title and notes', () => {
    expect(cleanTitle('  Hello   world ')).toBe('Hello world');
    expect(cleanTitle('')).toBeNull();
    expect(cleanNotes(undefined)).toBe('');
    expect(cleanNotes('x'.repeat(2001))).toBeNull();
  });
  it('builds a favicon URL and escapes LIKE wildcards', () => {
    expect(faviconUrl('nngroup.com')).toBe('https://icons.duckduckgo.com/ip3/nngroup.com.ico');
    expect(escapeLike('100%_ok')).toBe('100\\%\\_ok');
  });
});
