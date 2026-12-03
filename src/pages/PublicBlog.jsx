import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import * as api from '../lib/api.js'
import { useAuth } from '../context/AuthContext.jsx'
import { ErrorLine, Logo, Spinner, ThemeToggle } from '../components/ui.jsx'
import Icon from '../components/Icons.jsx'
import CopyButton from '../components/CopyButton.jsx'
import { BlogBody } from '../components/BlogViews.jsx'
import { htmlToText, readingMinutes } from '../lib/blogHtml.js'
import { blogPath, parseBlogParam, useSeo } from '../lib/seo.js'

const PAGE = 9
const when = (d) => (d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const shorten = (t, max = 160) => { const s = String(t || '').trim(); if (s.length <= max) return s; const cut = s.slice(0, max); return cut.slice(0, Math.max(cut.lastIndexOf(' '), Math.floor(max / 2))).replace(/[\s,.;:–-]+$/, '') + '…' }

/** The page frame for people who are not signed in: logo, sign-in buttons and a footer. */
function Shell({ children }) {
  const { session } = useAuth()
  return (
    <>
      <header className="nav">
        <Logo />
        <span>
          <ThemeToggle />
          {session ? <Link className="btn" to="/app/dashboard">Open app</Link> : <><Link to="/auth/login">Log in</Link><Link className="btn" to="/auth/signup">Get started</Link></>}
        </span>
      </header>
      <main className="wrap pb-main">{children}</main>
      <footer className="site-foot">
        <div className="wrap">
          <div className="foot">
            <div><Logo /><p>Practice and CBT mocks for JAMB / UTME candidates in Nigeria. An independent platform, not affiliated with JAMB.</p></div>
            <div><h4>Explore</h4><Link to="/">Home</Link><Link to="/blog">Blog</Link><Link to="/contact">Contact us</Link></div>
            <div><h4>Legal</h4><Link to="/privacy">Privacy policy</Link><Link to="/terms">Terms and conditions</Link></div>
          </div>
          <div className="legal-line">© {new Date().getFullYear()} JAMBwise.</div>
        </div>
      </footer>
    </>
  )
}

function Card({ p }) {
  return (
    <Link className="blog-card" to={blogPath(p)}>
      {p.cover ? <img src={p.cover} alt="" loading="lazy" /> : <span className="blog-ph" aria-hidden="true"><Icon name="blog" size={36} /></span>}
      <span className="blog-card-b">
        {p.category && <em className="blog-cat">{p.category}</em>}
        <b>{p.title}</b>{p.summary && <span>{p.summary}</span>}
        <small>{when(p.published_at)}</small>
      </span>
    </Link>
  )
}

/** /blog: every public post, nine at a time. */
export default function PublicBlog() {
  useSeo({ title: 'JAMB study tips, news and advice | JAMBwise Blog', description: 'Study tips, subject guides and news for JAMB / UTME candidates in Nigeria, from JAMBwise.', path: '/blog', image: '/og-image.png' })
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [st, setSt] = useState({ loading: true, more: false, error: '' })
  const load = async (offset) => {
    setSt((s) => ({ ...s, loading: offset === 0, more: offset > 0, error: '' }))
    try {
      const r = await api.getPublicBlogPosts(PAGE, offset)
      setRows((old) => (offset === 0 ? r.rows : [...old, ...r.rows]))
      setTotal(r.total)
      setSt({ loading: false, more: false, error: '' })
    } catch (e) { setSt({ loading: false, more: false, error: e.message }) }
  }
  useEffect(() => { load(0) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell>
      <div className="pb-hero">
        <h1>JAMB study tips, news and advice</h1>
        <p className="mut" style={{ margin: 0 }}>Guides and tips for JAMB / UTME candidates, from the JAMBwise team.</p>
      </div>
      {st.loading && <Spinner />}
      <ErrorLine>{st.error}</ErrorLine>
      {!st.loading && !st.error && rows.length === 0 && <div className="card"><p style={{ margin: 0 }}>No posts yet. Check back soon.</p></div>}
      <div className="blog-grid">{rows.map((p) => <Card key={p.id} p={p} />)}</div>
      {rows.length < total && <div style={{ textAlign: 'center' }}><button className="btn ghost" disabled={st.more} onClick={() => load(rows.length)}>{st.more ? 'Loading…' : 'Load more posts'}</button></div>}
      <div className="pb-cta"><div><h3>Practise for JAMB on JAMBwise</h3><p>Questions with explanations for every subject, and timed CBT mocks at the real exam pace. Start free.</p></div><Link className="btn" to="/auth/signup">Get started free</Link></div>
    </Shell>
  )
}

/** /blog/12-jamb-subject-combinations: one public post, laid out like an article, with share buttons and more posts to read. */
export function PublicBlogPost() {
  const { slug } = useParams()
  const nav = useNavigate()
  const id = parseBlogParam(slug)
  const [st, setSt] = useState({ loading: true, post: null, more: [], error: '' })
  useEffect(() => {
    if (!Number.isFinite(id)) return undefined
    let live = true
    setSt({ loading: true, post: null, more: [], error: '' })
    window.scrollTo({ top: 0 })
    Promise.all([api.getPublicBlogPost(id), api.getPublicBlogPosts(4, 0).catch(() => ({ rows: [] }))]).then(
      ([post, list]) => { if (live) setSt({ loading: false, post, more: list.rows.filter((r) => r.id !== id).slice(0, 3), error: '' }) },
      (e) => { if (live) setSt({ loading: false, post: null, more: [], error: e.message }) })
    return () => { live = false }
  }, [id])
  const { loading, post, more, error } = st
  const text = useMemo(() => (post ? htmlToText(post.body) : ''), [post])
  const path = post ? blogPath(post) : ''
  const description = post ? (post.summary || shorten(text, 160)) : 'This post is not available.'
  const image = post ? (post.cover ? `/blog-image/${post.id}` : '/og-image.png') : ''
  const jsonLd = useMemo(() => (post ? {
    '@context': 'https://schema.org', '@type': 'Article', headline: post.title, description, image: [window.location.origin + image], datePublished: post.published_at, dateModified: post.updated_at || post.published_at,
    mainEntityOfPage: window.location.origin + path, author: { '@type': 'Organization', name: 'JAMBwise' }, publisher: { '@type': 'Organization', name: 'JAMBwise' },
  } : null), [post]) // eslint-disable-line react-hooks/exhaustive-deps
  useSeo({ title: post ? `${post.title} | JAMBwise` : 'Post not found | JAMBwise', description, path: post ? path : '', image, type: post ? 'article' : 'website', noindex: !loading && !post, jsonLd })
  useEffect(() => { if (post && decodeURI(window.location.pathname) !== path) nav(path, { replace: true }) }, [post, path, nav])   // one address per post, even if the title changed
  if (!Number.isFinite(id)) return <Navigate to="/blog" replace />
  const url = window.location.origin + path
  return (
    <Shell>
      {loading && <Spinner />}
      {!loading && (
        <article className="blog-post">
          <p className="pb-crumbs"><Link to="/blog">Blog</Link>{post ? ` › ${post.title}` : ''}</p>
          <ErrorLine>{error}</ErrorLine>
          {!error && !post && <div className="card"><p style={{ margin: 0 }}>This post is not available. It may have been removed. <Link to="/blog">See all posts</Link></p></div>}
          {post && (
            <>
              {post.cover && <img className="blog-cover" src={post.cover} alt="" />}
              {post.category && <em className="blog-cat">{post.category}</em>}
              <h1>{post.title}</h1>
              <p className="blog-meta">JAMBwise · {when(post.published_at)} · {readingMinutes(post.body)} min read</p>
              <BlogBody html={post.body} />
              <div className="pb-share">
                <span>Share:</span>
                <a className="btn ghost" href={`https://wa.me/?text=${encodeURIComponent(post.title + ' ' + url)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <a className="btn ghost" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">Facebook</a>
                <CopyButton text={url} label="link" />
              </div>
              <div className="pb-cta"><div><h3>Practise for JAMB on JAMBwise</h3><p>Questions with explanations for every subject, and timed CBT mocks at the real exam pace. Start free.</p></div><Link className="btn" to="/auth/signup">Get started free</Link></div>
              {more.length > 0 && <div className="pb-more"><h2>More to read</h2><div className="blog-grid">{more.map((p) => <Card key={p.id} p={p} />)}</div></div>}
            </>
          )}
        </article>
      )}
    </Shell>
  )
}
