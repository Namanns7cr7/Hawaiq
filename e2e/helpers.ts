import { expect, type Page } from '@playwright/test';

export function attachPageErrorGuard(page: Page): () => void {
  const errors: string[] = [];
  const handler = (err: Error) => {
    errors.push(err?.stack || err?.message || String(err));
  };
  page.on('pageerror', handler);

  return () => {
    page.off('pageerror', handler);
    expect(errors, `Unexpected uncaught page errors: ${errors.join('\n')}`).toEqual([]);
  };
}
