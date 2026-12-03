import { useEffect } from 'react'

// Search and share tags for the public pages. The server (netlify/edge-functions/seo.js) adds the same tags for crawlers that do not run scripts;
// this sets them in the browser, which is what Google reads after it draws the page.

/** "JAMB subject combinations!" -> "jamb-subject-combinations". Must match slugify() in netlify/edge-functions/seo-core.js. */
export function slugify(title) {
  const s = String(title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (!s) return 'post'
  if (s.length <= 70) return s
  const cut = s.slice(0, 70)
  const i = cut.lastIndexOf('-')
  return (i > 30 ? cut.slice(0, i) : cut).replace(/-+$/, '')
}

/** The public address of a post: /blog/12-jamb-subject-combinations */
export const blogPath = (p) => `/blog/${p.id}-${slugify(p.title)}`

/** The post number at the start of the address part ("12-jamb-subject-combinations"), or NaN. */
export function parseBlogParam(param) {
  const m = /^(\d+)(?:-|$)/.exec(String(param || ''))
  return m ? Number(m[1]) : NaN
}

const KEY = 'data-seo'
function setMeta(attr, name, content) {
  if (!content) return
  const el = document.createElement('meta')
  el.setAttribute(attr, name); el.setAttribute('content', content); el.setAttribute(KEY, '1')
  document.head.appendChild(el)
}

/** Sets the page title, description, canonical address and share tags while the page is shown, and puts everything back when it leaves. */
export function useSeo({ title, description, path, image, type = 'website', noindex = false, jsonLd = null }) {
  useEffect(() => {
    const before = document.title
    document.title = title
    const old = [...document.head.querySelectorAll('meta[name="description"],meta[property^="og:"],meta[name^="twitter:"],meta[name="robots"],link[rel="canonical"]')].filter((el) => !el.hasAttribute(KEY))
    old.forEach((el) => el.remove())   // the page's own tags make way for this page's tags, and return when it leaves
    const url = path ? window.location.origin + path : ''
    setMeta('name', 'description', description)
    setMeta('property', 'og:title', title); setMeta('property', 'og:description', description); setMeta('property', 'og:type', type)
    setMeta('property', 'og:site_name', 'JAMBwise')
    if (url) setMeta('property', 'og:url', url)
    if (image) setMeta('property', 'og:image', image.startsWith('http') ? image : window.location.origin + image)
    setMeta('name', 'twitter:card', image ? 'summary_large_image' : 'summary'); setMeta('name', 'twitter:title', title); setMeta('name', 'twitter:description', description)
    if (noindex) setMeta('name', 'robots', 'noindex')
    if (url) { const l = document.createElement('link'); l.rel = 'canonical'; l.href = url; l.setAttribute(KEY, '1'); document.head.appendChild(l) }
    let ld = null
    if (jsonLd) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.setAttribute(KEY, '1'); ld.textContent = JSON.stringify(jsonLd).replace(/</g, '\\u003c'); document.head.appendChild(ld) }
    return () => {
      document.title = before
      document.head.querySelectorAll(`[${KEY}]`).forEach((el) => el.remove())
      old.forEach((el) => document.head.appendChild(el))
    }
  }, [title, description, path, image, type, noindex, jsonLd && JSON.stringify(jsonLd)])   // eslint-disable-line react-hooks/exhaustive-deps
}
