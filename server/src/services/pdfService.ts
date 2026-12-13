import puppeteer, { type Browser } from 'puppeteer';
import { ConcurrencyQueue } from '../ai/queue.js';
import { AppError } from '../utils/errors.js';
import { env, isServerless } from '../config/env.js';
import { logger } from '../config/logger.js';

/**
 * HTML -> PDF with Puppeteer (PRD 12.4). One shared browser, at most 2 pages at a time.
 * Pages are locked down: no JavaScript and no network, because templates are static HTML.
 */
const queue = new ConcurrencyQueue(2, {
  maxWaiting: 20,
  maxWaitMs: 40_000,
  onFull: () => new AppError('BUSY', 'Busy. Try again shortly.'),
});
let browserPromise: Promise<Browser> | null = null;

/** Vercel has no Chrome: use the small serverless build of the same Chromium version (@sparticuz/chromium). */
async function launchOptions() {
  if (isServerless) {
    const { default: chromium } = await import('@sparticuz/chromium');
    chromium.setGraphicsMode = false;
    return { headless: true, args: chromium.args, executablePath: await chromium.executablePath() };
  }
  const asRoot = env.CHROME_NO_SANDBOX || (typeof process.getuid === 'function' && process.getuid() === 0);
  return { headless: true, args: asRoot ? ['--no-sandbox', '--disable-setuid-sandbox'] : [] };
}

function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = launchOptions()
      .then((o) => puppeteer.launch(o))
      .then((b) => {
        b.on('disconnected', () => {
          browserPromise = null;
        });
        return b;
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

export async function closeBrowser(): Promise<void> {
  if (!browserPromise) return;
  const b = await browserPromise.catch(() => null);
  browserPromise = null;
  await b?.close().catch(() => undefined);
}

export type PdfOptions = { margin?: { top: string; right: string; bottom: string; left: string } };

export async function renderPdf(html: string, opts: PdfOptions = {}): Promise<Buffer> {
  return queue.run(async () => {
    let page;
    try {
      const browser = await getBrowser();
      page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith('data:') || url === 'about:blank') void req.continue();
        else void req.abort();
      });
      await page.setContent(html, { waitUntil: 'load', timeout: 20_000 });
      await page.emulateMediaType('print');
      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margin: opts.margin ?? { top: '0', right: '0', bottom: '0', left: '0' },
        timeout: 30_000,
      });
      return Buffer.from(pdf);
    } catch (err) {
      logger.error({ err }, 'PDF generation failed');
      throw new AppError('INTERNAL', 'We could not create the PDF. Please try again.');
    } finally {
      await page?.close().catch(() => undefined);
    }
  });
}
