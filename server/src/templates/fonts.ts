import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Fonts are bundled from the @fontsource packages and embedded as base64, so
 * previews and PDFs look identical and work fully offline (PRD 12.4).
 */
const require = createRequire(import.meta.url);
const cache = new Map<string, string>();

function fontFace(pkg: string, family: string, weight: number): string {
  const key = `${pkg}-${weight}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dir = path.dirname(require.resolve(`${pkg}/package.json`));
  const file = path.join(dir, 'files', `${pkg.split('/')[1]}-latin-${weight}-normal.woff2`);
  const b64 = readFileSync(file).toString('base64');
  const css = `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  cache.set(key, css);
  return css;
}

export const interCss = () => [400, 500, 600, 700].map((w) => fontFace('@fontsource/inter', 'Inter', w)).join('\n');
export const loraCss = () => [400, 600, 700].map((w) => fontFace('@fontsource/lora', 'Lora', w)).join('\n');
