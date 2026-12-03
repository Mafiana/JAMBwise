// Netlify Edge Function: makes the public blog findable and shareable.
//   /robots.txt, /sitemap.xml      generated from the database
//   /blog-image/12                 a post's cover picture as a normal image address (WhatsApp / Facebook need one)
//   /blog and /blog/12-some-title  the normal page, with the right title, description, share tags and structured data added for Google
// It only reads the PUBLIC functions of the database with the public (anon) key. If anything goes wrong it lets the normal page through unchanged.
// (Everything is in this one file on purpose: Netlify turns every file in this folder into its own function.)

export const SITE_NAME = 'JAMBwise'

/** "JAMB subject combinations!" -> "jamb-subject-combinations". Must match slugify() in src/lib/seo.js. */
export function slugify(title) {
  const s = String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!s) return 'post'
  if (s.length <= 70) return s
  const cut = s.slice(0, 70)
  const i = cut.lastIndexOf('-')
  return (i > 30 ? cut.slice(0, i) : cut).replace(/-+$/, '')
}

export const postPath = (p) => `/blog/${p.id}-${slugify(p.title)}`

/** The post number at the start of /blog/12-some-title, or NaN. */
export function parseId(pathname) {
  const m = /^\/blog\/(\d+)(?:-|$|\/)/.exec(String(pathname || ''))
  return m ? Number(m[1]) : NaN
}

export const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const escapeXml = (s) => escapeHtml(s)

/** The readable words of some HTML (no tags, no pictures). */
export function htmlToText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A short description cut at a word. */
export function shorten(text, max = 160) {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), Math.floor(max / 2))).replace(/[\s,.;:–-]+$/, '') + '…'
}

export function buildRobots(origin) {
  return ['User-agent: *', 'Allow: /', 'Disallow: /app/', 'Disallow: /auth/', 'Disallow: /admin', 'Disallow: /parent', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n')
}

const day = (d) => { const t = new Date(d); return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 10) }

/** sitemap.xml: the home page, the blog, the legal pages and every public post. */
export function buildSitemap(origin, posts) {
  const urls = [
    { loc: '/', pri: '1.0' }, { loc: '/blog', pri: '0.8' }, { loc: '/contact', pri: '0.4' }, { loc: '/privacy', pri: '0.3' }, { loc: '/terms', pri: '0.3' },
    ...(posts || []).map((p) => ({ loc: postPath(p), lastmod: day(p.updated_at || p.published_at), pri: '0.7' })),
  ]
  const body = urls.map((u) => `  <url><loc>${escapeXml(origin + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.pri}</priority></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
}

/** Replaces the page's title, description, share and search tags in the <head> of the site's index.html. */
export function injectHead(html, { title, description, canonical, image, type = 'website', published, modified, jsonLd, noindex = false }) {
  let out = String(html)
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+(?:name|property)="(?:description|og:[^"]+|twitter:[^"]+|robots)"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '')
  const t = escapeHtml(title)
  const d = escapeHtml(description)
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    noindex ? '<meta name="robots" content="noindex" />' : '',
    canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : '',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="${escapeHtml(type)}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    canonical ? `<meta property="og:url" content="${escapeHtml(canonical)}" />` : '',
    image ? `<meta property="og:image" content="${escapeHtml(image)}" />` : '',
    published ? `<meta property="article:published_time" content="${escapeHtml(published)}" />` : '',
    modified ? `<meta property="article:modified_time" content="${escapeHtml(modified)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    image ? `<meta name="twitter:image" content="${escapeHtml(image)}" />` : '',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '',
  ].filter(Boolean).join('\n    ')
  return out.replace(/<\/head>/i, `    ${tags}\n  </head>`)
}

/** Plain text of the page for crawlers that do not run scripts. Sits in <noscript>, so people never see it twice. */
export function withNoscript(html, inner) {
  return String(html).replace(/<body([^>]*)>/i, (m) => `${m}<noscript>${inner}</noscript>`)
}

export const config = { path: ['/robots.txt', '/sitemap.xml', '/blog-image/*', '/blog', '/blog/*'] }

const env = (k) => {
  try { if (typeof Netlify !== 'undefined' && Netlify.env) return Netlify.env.get(k) } catch { /* not on Netlify */ }
  try { if (typeof Deno !== 'undefined') return Deno.env.get(k) } catch { /* no access */ }
  return undefined
}

/** Calls a public database function. Returns the rows, or null when it cannot (no settings, no connection, an error). */
async function rpc(name, args) {
  const base = env('VITE_SUPABASE_URL') || env('SUPABASE_URL')
  const key = env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY')
  if (!base || !key) return null
  try {
    const r = await fetch(`${base.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}), signal: AbortSignal.timeout(4000),
    })
    return r.ok ? await r.json() : null
  } catch { return null }
}

const CACHE = { 'cache-control': 'public, max-age=0, must-revalidate', 'netlify-cdn-cache-control': 'public, s-maxage=300, stale-while-revalidate=86400' }
const asHtml = (html, status = 200) => new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...CACHE } })

export default async function handler(request, context) {
  const url = new URL(request.url)
  const origin = url.origin
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (path === '/robots.txt') return new Response(buildRobots(origin), { headers: { 'content-type': 'text/plain; charset=utf-8', ...CACHE } })

  if (path === '/sitemap.xml') {
    const posts = (await rpc('public_blog_sitemap')) || []
    return new Response(buildSitemap(origin, posts), { headers: { 'content-type': 'application/xml; charset=utf-8', ...CACHE } })
  }

  if (path.startsWith('/blog-image/')) {
    const id = Number(path.split('/')[2])
    const rows = Number.isFinite(id) ? await rpc('public_blog_cover', { p_id: id }) : null
    const m = typeof rows === 'string' ? /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(rows) : null
    if (!m) return new Response('Not found', { status: 404 })
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))
    return new Response(bytes, { headers: { 'content-type': m[1], 'cache-control': 'public, max-age=86400' } })
  }

  const res = await context.next()   // the normal page (the site's index.html)
  if (!res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return res
  const html = await res.text()
  const pass = () => new Response(html, { status: res.status, headers: res.headers })

  if (path === '/blog') {
    const posts = await rpc('public_blog_list', { p_limit: 30, p_offset: 0 })
    if (!Array.isArray(posts)) return pass()
    const list = posts.map((p) => `<li><a href="${escapeHtml(postPath(p))}">${escapeHtml(p.title)}</a>${p.summary ? ` – ${escapeHtml(p.summary)}` : ''}</li>`).join('')
    const out = withNoscript(injectHead(html, {
      title: `JAMB study tips, news and advice | ${SITE_NAME} Blog`,
      description: 'Study tips, subject guides and news for JAMB / UTME candidates in Nigeria, from JAMBwise.',
      canonical: `${origin}/blog`, image: `${origin}/og-image.png`,
    }), `<h1>${SITE_NAME} Blog</h1><ul>${list}</ul>`)
    return asHtml(out)
  }

  const id = parseId(path)
  if (!Number.isFinite(id)) return pass()
  const rows = await rpc('public_blog_post', { p_id: id })
  if (!Array.isArray(rows)) return pass()   // the database could not be reached: let the page load as it is
  const post = rows[0]
  if (!post) {
    return asHtml(injectHead(html, { title: `Post not found | ${SITE_NAME}`, description: 'This post is not available.', noindex: true }), 404)
  }
  const canonicalPath = postPath(post)
  if (decodeURI(path) !== canonicalPath) return Response.redirect(origin + canonicalPath, 301)   // the title changed, or a wrong link: one address per post
  const text = htmlToText(post.body)
  const description = post.summary || shorten(text, 160)
  const image = post.cover ? `${origin}/blog-image/${post.id}` : `${origin}/og-image.png`
  const canonical = origin + canonicalPath
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Article', headline: post.title, description, image: [image], datePublished: post.published_at, dateModified: post.updated_at || post.published_at,
    mainEntityOfPage: canonical, author: { '@type': 'Organization', name: SITE_NAME }, publisher: { '@type': 'Organization', name: SITE_NAME },
  }
  const out = withNoscript(injectHead(html, { title: `${post.title} | ${SITE_NAME}`, description, canonical, image, type: 'article', published: post.published_at, modified: post.updated_at, jsonLd }),
    `<article><h1>${escapeHtml(post.title)}</h1><p>${escapeHtml(description)}</p><p>${escapeHtml(shorten(text, 4000))}</p></article>`)
  return asHtml(out)
}
