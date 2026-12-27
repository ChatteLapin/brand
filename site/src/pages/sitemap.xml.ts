// サイトマップ。src/pages の日本語のページから日英の URL の組を作るので、ページを足しても手で直さなくてよい
import type { APIRoute } from 'astro';

const paths = Object.keys(import.meta.glob('./**/*.astro'))
  .filter((f) => !f.startsWith('./en/') && !f.endsWith('/404.astro') && f !== './contact/status.astro')
  .filter((f) => import.meta.env.PUBLIC_TURNSTILE_KEY || f !== './contact.astro')
  .map((f) => f.replace(/^\./, '').replace(/\.astro$/, '').replace(/\/index$/, '') || '/')
  .sort();

export const GET: APIRoute = ({ site }) => {
  const urls = paths.flatMap((path) => {
    const ja = new URL(path, site).toString();
    const en = new URL(path === '/' ? '/en' : `/en${path}`, site).toString();
    const alternates = [['ja', ja], ['en', en], ['x-default', ja]]
      .map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`)
      .join('');
    return [ja, en].map((loc) => `<url><loc>${loc}</loc>${alternates}</url>`);
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
