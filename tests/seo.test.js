import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import handler, { slugify as edgeSlug, parseId, buildRobots, buildSitemap, injectHead, escapeHtml, htmlToText, shorten } from '../netlify/edge-functions/seo-edge.js'
import { slugify, blogPath, parseBlogParam } from '../src/lib/seo.js'

const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const SITE = 'https://jambwise.netlify.app'

test('the page and the server make the same address for a post, whatever the title', () => {
  for (const t of ['JAMB subject combinations', 'How to score 300+ in JAMB 2027!', 'Tips & tricks: Maths', '  Spaced   out  ', 'Éducation à Lagos', '???', '', 'x'.repeat(200) + ' end', 'Use of English: what\'s new?']) {
    assert.equal(slugify(t), edgeSlug(t), JSON.stringify(t))
  }
  assert.equal(slugify('Tips & tricks: Maths'), 'tips-and-tricks-maths')
  assert.equal(slugify('???'), 'post')
  assert.ok(slugify('word '.repeat(60)).length <= 70)
  assert.equal(blogPath({ id: 12, title: 'JAMB subject combinations' }), '/blog/12-jamb-subject-combinations')
})

test('the post number is read from the address', () => {
  assert.equal(parseBlogParam('12-jamb-subject-combinations'), 12)
  assert.equal(parseBlogParam('12'), 12)
  assert.ok(Number.isNaN(parseBlogParam('jamb-tips')))
  assert.equal(parseId('/blog/12-jamb-subject-combinations'), 12)
  assert.equal(parseId('/blog/7'), 7)
  assert.ok(Number.isNaN(parseId('/blog')))
  assert.ok(Number.isNaN(parseId('/blog/abc')))
})

test('robots.txt keeps private areas out of Google and points to the sitemap', () => {
  const r = buildRobots(SITE)
  assert.match(r, /Disallow: \/app\//)
  assert.match(r, /Disallow: \/auth\//)
  assert.match(r, /Sitemap: https:\/\/jambwise\.netlify\.app\/sitemap\.xml/)
})

test('the sitemap lists the pages and every public post, with safe text', () => {
  const x = buildSitemap(SITE, [{ id: 3, title: 'Tips & <tricks>', published_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-05T10:00:00Z' }])
  assert.match(x, /<loc>https:\/\/jambwise\.netlify\.app\/<\/loc>/)
  assert.match(x, /<loc>https:\/\/jambwise\.netlify\.app\/blog<\/loc>/)
  assert.match(x, /<loc>https:\/\/jambwise\.netlify\.app\/blog\/3-tips-and-tricks<\/loc><lastmod>2026-11-05<\/lastmod>/)
  assert.ok(!x.includes('<tricks>'))
})

test('head tags are replaced, escaped, and never doubled', () => {
  const out = injectHead(INDEX, { title: 'A "quoted" <b>title</b> | JAMBwise', description: 'Desc & more', canonical: SITE + '/blog/1-a', image: SITE + '/blog-image/1', type: 'article', published: '2026-11-01', jsonLd: { headline: '</script><script>alert(1)</script>' } })
  assert.equal((out.match(/<title>/g) || []).length, 1)
  assert.equal((out.match(/name="description"/g) || []).length, 1)
  assert.equal((out.match(/property="og:title"/g) || []).length, 1)
  assert.equal((out.match(/rel="canonical"/g) || []).length, 1)
  assert.equal((out.match(/application\/ld\+json/g) || []).length, 1)
  assert.ok(!out.includes('<b>title</b>'))
  assert.ok(!out.includes('</script><script>alert(1)'))
  assert.match(out, /og:type" content="article"/)
  assert.match(out, /twitter:card" content="summary_large_image"/)
})

test('text helpers', () => {
  assert.equal(htmlToText('<h2>Hi</h2><p>A &amp; B</p><script>x()</script>'), 'Hi A & B')
  assert.equal(escapeHtml('<a href="x">\'</a>'), '&lt;a href=&quot;x&quot;&gt;&#39;&lt;/a&gt;')
  assert.ok(shorten('alpha beta gamma '.repeat(30), 60).endsWith('…'))
})

// ---- the whole edge function, with a pretend database and a pretend page
const POSTS = {
  1: { id: 1, title: 'JAMB subject combinations', summary: 'Which subjects for which course', cover: 'data:image/png;base64,iVBORw0KGgo=', body: '<h2>Pick</h2><p>Choose <b>four</b> subjects &amp; stay calm.</p><script>alert(1)</script>', category: 'Guides', published_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-02T10:00:00Z' },
  2: { id: 2, title: '<img src=x onerror=alert(1)> Sneaky', summary: '', cover: null, body: '<p>Plain body</p>', category: null, published_at: '2026-11-03T10:00:00Z', updated_at: '2026-11-03T10:00:00Z' },
}
function pretend({ env = true, down = false } = {}) {
  const calls = []
  globalThis.Netlify = { env: { get: (k) => (env ? { VITE_SUPABASE_URL: 'https://db.example.co', VITE_SUPABASE_ANON_KEY: 'anon-key' }[k] : undefined) } }
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) })
    if (down) throw new Error('offline')
    const name = String(url).split('/rpc/')[1]
    const a = JSON.parse(init.body)
    const rows = { public_blog_post: () => (POSTS[a.p_id] ? [POSTS[a.p_id]] : []), public_blog_list: () => Object.values(POSTS).map((p) => ({ ...p, total: 2 })), public_blog_sitemap: () => Object.values(POSTS), public_blog_cover: () => POSTS[a.p_id]?.cover ?? null }[name]
    return new Response(JSON.stringify(rows()), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return calls
}
const ctx = { next: async () => new Response(INDEX, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) }
const ask = (path) => handler(new Request(SITE + path), ctx)

test('a post page gets its own title, share tags, structured data and a plain-text copy for crawlers', async () => {
  const calls = pretend()
  const res = await ask('/blog/1-jamb-subject-combinations')
  const html = await res.text()
  assert.equal(res.status, 200)
  assert.match(html, /<title>JAMB subject combinations \| JAMBwise<\/title>/)
  assert.match(html, /rel="canonical" href="https:\/\/jambwise\.netlify\.app\/blog\/1-jamb-subject-combinations"/)
  assert.match(html, /og:image" content="https:\/\/jambwise\.netlify\.app\/blog-image\/1"/)
  assert.match(html, /"@type":"Article"/)
  assert.match(html, /<noscript><article><h1>JAMB subject combinations<\/h1>/)
  assert.ok(html.includes('Choose four subjects &amp; stay calm.'))
  assert.ok(!html.includes('alert(1)'), 'the post text must never bring script into the page')
  assert.equal(calls[0].headers.apikey, 'anon-key')
  assert.equal(calls[0].url, 'https://db.example.co/rest/v1/rpc/public_blog_post')
})

test('a post without a picture shares the site picture; a hostile title is made harmless', async () => {
  pretend()
  const res = await ask('/blog/2-img-src-x-onerror-alert-1-sneaky')
  const html = await res.text()
  assert.match(html, /og:image" content="https:\/\/jambwise\.netlify\.app\/og-image\.png"/)
  assert.ok(!html.includes('<img src=x onerror'))
})

test('the wrong or old address of a post goes to the right one (permanently)', async () => {
  pretend()
  const res = await ask('/blog/1-old-title-of-the-post')
  assert.equal(res.status, 301)
  assert.equal(res.headers.get('location'), SITE + '/blog/1-jamb-subject-combinations')
  const bare = await ask('/blog/1')
  assert.equal(bare.status, 301)
})

test('a post that is missing, private or a draft is a real 404 that Google is told to skip', async () => {
  pretend()
  const res = await ask('/blog/99-nothing-here')
  assert.equal(res.status, 404)
  assert.match(await res.text(), /name="robots" content="noindex"/)
})

test('the blog list page gets its tags and a list of links', async () => {
  pretend()
  const html = await (await ask('/blog')).text()
  assert.match(html, /<title>JAMB study tips, news and advice \| JAMBwise Blog<\/title>/)
  assert.match(html, /<noscript><h1>JAMBwise Blog<\/h1><ul><li><a href="\/blog\/1-jamb-subject-combinations">/)
})

test('sitemap.xml and robots.txt are built from the database and the site address', async () => {
  pretend()
  const sm = await ask('/sitemap.xml')
  assert.match(sm.headers.get('content-type'), /xml/)
  const body = await sm.text()
  assert.match(body, /\/blog\/1-jamb-subject-combinations/)
  assert.ok(!body.includes('<img'), 'a title can never put a tag into the sitemap')
  const rb = await (await ask('/robots.txt')).text()
  assert.match(rb, /Sitemap: https:\/\/jambwise\.netlify\.app\/sitemap\.xml/)
})

test('the cover picture is served as a normal image, or 404', async () => {
  pretend()
  const img = await ask('/blog-image/1')
  assert.equal(img.status, 200)
  assert.equal(img.headers.get('content-type'), 'image/png')
  const bytes = new Uint8Array(await img.arrayBuffer())
  assert.deepEqual([...bytes.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47])
  assert.equal((await ask('/blog-image/2')).status, 404)
  assert.equal((await ask('/blog-image/abc')).status, 404)
})

test('if the settings are missing or the database is down, the normal page still loads', async () => {
  pretend({ env: false })
  let res = await ask('/blog/1-jamb-subject-combinations')
  assert.equal(res.status, 200)
  assert.equal(await res.text(), INDEX)
  pretend({ down: true })
  res = await ask('/blog/1-jamb-subject-combinations')
  assert.equal(res.status, 200)
  assert.equal(await res.text(), INDEX)
  const sm = await ask('/sitemap.xml')   // the sitemap still lists the fixed pages
  assert.match(await sm.text(), /<loc>https:\/\/jambwise\.netlify\.app\/blog<\/loc>/)
})
