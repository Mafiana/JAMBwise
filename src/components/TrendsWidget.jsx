import { useEffect, useRef, useState } from 'react'

const LOADER = 'https://ssl.gstatic.com/trends_nrtr/4640_RC01/embed_loader.js'   // Google's own embed script
const EXPLORE = 'https://trends.google.com/trends/explore?geo=NG&q=jamb&date=today%2012-m'

let loading = null
/** Loads Google's Trends script once. Rejects if it is blocked (an ad blocker, no connection). */
function loadTrends() {
  if (window.trends && window.trends.embed) return Promise.resolve()
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = LOADER
      s.async = true
      s.onload = resolve
      s.onerror = () => { loading = null; reject(new Error('blocked')) }
      document.head.appendChild(s)
    })
  }
  return loading
}

/** "What Nigerians search about JAMB": Google Trends' related-queries widget. It loads only when the visitor scrolls near it,
 *  because it brings in Google's script. If that cannot load, a link to the same page on Google Trends is shown instead. */
export default function TrendsWidget() {
  const box = useRef(null)
  const holder = useRef(null)
  const [near, setNear] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined }
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!near) return undefined
    let live = true
    loadTrends().then(() => {
      if (!live || !holder.current) return
      holder.current.innerHTML = ''
      window.trends.embed.renderExploreWidgetTo(
        holder.current,
        'RELATED_QUERIES',
        { comparisonItem: [{ keyword: 'jamb', geo: 'NG', time: 'today 12-m' }], category: 0, property: '' },
        { exploreQuery: 'geo=NG&q=jamb&date=today 12-m', guestPath: 'https://trends.google.com:443/trends/embed/' },
      )
    }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [near])
  return (
    <section className="wrap band" id="trends" ref={box} style={{ paddingTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>What Nigerians search about JAMB</h2>
      <p className="mut" style={{ marginTop: 0 }}>Live from Google Trends, for the last 12 months. See the questions and topics students are looking for right now.</p>
      <div className="card" style={{ padding: 12, overflow: 'hidden' }}>
        {failed
          ? <p style={{ margin: 0 }}>The chart could not load here. <a href={EXPLORE} target="_blank" rel="noopener noreferrer">Open it on Google Trends</a>.</p>
          : <div ref={holder} style={{ minHeight: 280 }} aria-live="polite">{near && <span className="mut">Loading…</span>}</div>}
      </div>
      <p className="sm" style={{ marginTop: 8 }}>Chart by Google Trends. <a href={EXPLORE} target="_blank" rel="noopener noreferrer">See it on Google Trends</a></p>
    </section>
  )
}
