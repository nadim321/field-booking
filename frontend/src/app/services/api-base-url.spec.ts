import { resolveApiBaseUrl } from './api-base-url';

describe('resolveApiBaseUrl', () => {
  it('uses the configured development backend URL', () => {
    expect(resolveApiBaseUrl('http://localhost:5000/api')).toBe('http://localhost:5000/api');
  });

  it('normalizes the configured production URL', () => {
    expect(resolveApiBaseUrl('https://field-booking-back.onrender.com/api/'))
      .toBe('https://field-booking-back.onrender.com/api');
  });

  it('accepts a same-origin path so the tenant Host header is preserved', () => {
    expect(resolveApiBaseUrl('/api')).toBe('/api');
    expect(resolveApiBaseUrl(' /api/ ')).toBe('/api');
  });

  it('rejects a bare slash, protocol-relative URLs and paths with query or hash', () => {
    expect(() => resolveApiBaseUrl('/')).toThrowError(/plain path/);
    expect(() => resolveApiBaseUrl('//evil.example.com/api')).toThrowError(/absolute HTTP\(S\) URL/);
    expect(() => resolveApiBaseUrl('/api?token=secret')).toThrowError(/plain path/);
    expect(() => resolveApiBaseUrl('/api#x')).toThrowError(/plain path/);
  });

  it('rejects a missing URL instead of silently using a fallback', () => {
    expect(() => resolveApiBaseUrl('  ')).toThrowError(/must be configured/);
  });

  it('rejects non-HTTP URLs and URLs with credentials or query values', () => {
    expect(() => resolveApiBaseUrl('ftp://example.com/api')).toThrowError(/absolute HTTP\(S\) URL/);
    expect(() => resolveApiBaseUrl('https://user:pass@example.com/api')).toThrowError(/without credentials/);
    expect(() => resolveApiBaseUrl('https://example.com/api?token=secret')).toThrowError(/without credentials/);
  });
});
