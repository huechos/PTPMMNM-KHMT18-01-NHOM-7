// Các trang người xem livestream: khám phá, danh sách live, trang live và tạo live.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowDown, ArrowDownWideNarrow, ArrowRight, ChevronDown, CirclePlay, Compass, Eye,
  Gamepad2, Grid2X2, Heart, List, Maximize, MessageCircle, Mic2, MonitorPlay,
  Pause, Pin, Play, Search, Send, Share2, Smile, Sparkles, ThumbsDown,
  Square, ThumbsUp, Volume2, VolumeX,
} from 'lucide-react'
import { categories } from '../data'
import { useOpenLive } from '../state/useOpenLive'

const iconByCategory = {
  Gaming: Gamepad2,
  'Âm nhạc': Mic2,
  'Giải trí': Sparkles,
  'Giáo dục': CirclePlay,
  'Công nghệ': MonitorPlay,
  'Trò chuyện': MessageCircle,
}

const formatViewers = (value) => value >= 1000 ? `${(value / 1000).toFixed(1).replace('.', ',')}K` : `${value}`

export function CreateLivePage() {
  const { createLive } = useOpenLive()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Giải trí')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const stream = await createLive({ title, description, category })
      navigate(`/live/${stream.id}`)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="page-wrap create-live-page">
    <div className="section-heading"><div><span className="eyebrow">KÊNH CỦA BẠN</span><h1>Tạo livestream</h1></div></div>
    <form className="create-live-form" onSubmit={submit}>
      <label className="form-field">Tiêu đề livestream<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} required /></label>
      <label className="form-field">Mô tả<textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} maxLength={500} required /></label>
      <label className="form-field">Danh mục<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option value={item.name} key={item.name}>{item.name}</option>)}</select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Đang tạo...' : 'Bắt đầu livestream'}</button>
    </form>
  </div>
}

function StreamCard({ stream, list = false }) {
  const CategoryIcon = iconByCategory[stream.category] || Sparkles
  return (
    <Link className={`stream-card ${list ? 'stream-card-list' : ''}`} to={`/live/${stream.id}`}>
      <div className={`stream-art art-${stream.color}`}>
        <div className="art-glow" />
        <span className="art-symbol">{stream.art}</span>
        <span className="live-badge"><i /> LIVE</span>
        <span className="viewers-pill"><Eye size={13} /> {formatViewers(stream.viewers)}</span>
        <span className="art-tag"><CategoryIcon size={13} /> {stream.category}</span>
        <span className="art-play"><Play size={22} fill="currentColor" /></span>
      </div>
      <div className="stream-card-info">
        <span className={`avatar avatar-${stream.color}`}>{stream.avatar}</span>
        <div className="stream-copy">
          <strong>{stream.title}</strong>
          <span>{stream.streamer} <span className="verified-mark">✓</span></span>
          <span className="stream-meta">{stream.category} <span>·</span> {stream.started}</span>
        </div>
      </div>
    </Link>
  )
}

function SectionHeading({ eyebrow, title, action, to = '/lives' }) {
  return <div className="section-heading">
    <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
    <Link to={to} className="text-link">{action}<ArrowRight size={15} /></Link>
  </div>
}

function StreamGrid({ items, list = false }) {
  if (!items.length) return <div className="empty-state">
    <div><Search size={22} /></div><h3>Chưa tìm thấy livestream phù hợp</h3>
    <p>Thử đổi từ khóa hoặc chọn một danh mục khác nhé.</p>
  </div>
  return <div className={`stream-grid ${list ? 'stream-grid-list' : ''}`}>{items.map((stream) => <StreamCard key={stream.id} stream={stream} list={list} />)}</div>
}

function ApiConnectionNotice({ status, error, onRetry }) {
  if (status === 'connected') return null
  return <div className={`api-connection-state api-connection-${status}`} role={status === 'error' ? 'alert' : 'status'}>
    <span>{status === 'loading' ? 'Đang kết nối API livestream…' : error || 'Mất kết nối thời gian thực; đang thử kết nối lại…'}</span>
    {(status === 'error' || status === 'disconnected') && <button className="button button-quiet" type="button" onClick={onRetry}>Thử kết nối lại</button>}
  </div>
}

export function HomePage() {
  const [category, setCategory] = useState('Tất cả')
  const { data, demoApiStatus, demoApiError, retryDemoApi } = useOpenLive()
  const [todayLabel] = useState(() => new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date()).toLocaleUpperCase('vi'))
  const featured = data.streams.find((stream) => stream.featured) || data.streams[0]
  const recommended = [...data.streams].sort((a, b) => b.viewers - a.viewers).slice(1)
  const filtered = category === 'Tất cả' ? recommended : recommended.filter((stream) => stream.category === category)

  return <div className="page-wrap home-page">
    <div className="welcome-line"><span className="eyebrow">{todayLabel}</span><span className="live-now"><i /> {data.streams.length} kênh đang phát</span></div>
    <ApiConnectionNotice status={demoApiStatus} error={demoApiError} onRetry={retryDemoApi} />
    {!featured && <section className="empty-state"><div><MonitorPlay size={22} /></div><h3>Chưa có livestream đang phát</h3><p>Hãy đăng nhập và tạo livestream đầu tiên.</p><Link className="button button-primary" to="/create-live">Tạo livestream</Link></section>}
    {featured && <section className={`featured-hero art-${featured.color}`}>
      <div className="featured-visual"><span className="featured-orbit orbit-one" /><span className="featured-orbit orbit-two" /><span className="featured-art">{featured.art}</span><div className="featured-sound"><i /><i /><i /><i /><i /><i /><i /></div></div>
      <div className="featured-content">
        <span className="featured-kicker"><span className="live-badge"><i /> ĐANG PHÁT</span><span>ĐỀ XUẤT CHO BẠN</span></span>
        <h1>{featured.title}</h1>
        <p>{featured.description}</p>
        <div className="featured-streamer"><span className="avatar avatar-violet">{featured.avatar}</span><div><strong>{featured.streamer} <span className="verified-mark">✓</span></strong><span>{formatViewers(featured.viewers)} người đang xem</span></div></div>
        <Link className="button button-primary" to={`/live/${featured.id}`}><Play size={16} fill="currentColor" /> Vào xem livestream</Link>
      </div>
      <span className="hero-glow" />
    </section>}

    <section className="category-section" id="categories">
      <div className="section-heading"><div><span className="eyebrow">TÌM THEO SỞ THÍCH</span><h2>Danh mục</h2></div><Link to="/lives" className="text-link">Tất cả danh mục <ArrowRight size={15} /></Link></div>
      <div className="category-pills">
        <button className={`category-pill ${category === 'Tất cả' ? 'selected' : ''}`} aria-pressed={category === 'Tất cả'} onClick={() => setCategory('Tất cả')}><Compass size={17} /> Tất cả</button>
        {categories.map(({ name }) => {
          const Icon = iconByCategory[name] || Sparkles
          return <button key={name} className={`category-pill ${category === name ? 'selected' : ''}`} aria-pressed={category === name} onClick={() => setCategory(name)}><Icon size={17} /> {name}</button>
        })}
      </div>
    </section>

    <section className="content-section">
      <SectionHeading eyebrow="TRỰC TIẾP NGAY BÂY GIỜ" title={category === 'Tất cả' ? 'Dành cho bạn' : category} action="Xem tất cả" />
      <StreamGrid items={filtered.slice(0, 4)} />
    </section>

    <section className="content-section">
      <SectionHeading eyebrow="ĐƯỢC CỘNG ĐỒNG YÊU THÍCH" title="Streamer nổi bật" action="Khám phá kênh" />
      <div className="creator-row">{data.streams.slice(0, 5).map((stream) => <Link className="creator-card" to={`/live/${stream.id}`} key={stream.id}><span className={`creator-avatar avatar-${stream.color}`}>{stream.avatar}<i /></span><strong>{stream.streamer}</strong><span>{formatViewers(stream.viewers)} đang xem</span></Link>)}</div>
    </section>
  </div>
}

export function StreamsPage({ followingOnly = false }) {
  const [params, setParams] = useSearchParams()
  const [layout, setLayout] = useState('grid')
  const { data, demoApiStatus, demoApiError, retryDemoApi } = useOpenLive()
  const query = params.get('q') || ''
  const category = params.get('category') || 'Tất cả'
  const sort = params.get('sort') || 'popular'
  const results = useMemo(() => {
    let items = data.streams.filter((stream) => !followingOnly || data.follows.includes(stream.streamer))
    if (category !== 'Tất cả') items = items.filter((stream) => stream.category === category)
    if (query.trim()) {
      const needle = query.normalize('NFC').toLocaleLowerCase('vi')
      items = items.filter((stream) => `${stream.title} ${stream.streamer} ${stream.handle} ${stream.category}`.normalize('NFC').toLocaleLowerCase('vi').includes(needle))
    }
    return items.sort((a, b) => sort === 'popular' ? b.viewers - a.viewers : a.streamer.localeCompare(b.streamer, 'vi'))
  }, [category, data.follows, data.streams, followingOnly, query, sort])

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params)
    if (value === 'Tất cả' || value === '') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  return <div className="page-wrap">
    <ApiConnectionNotice status={demoApiStatus} error={demoApiError} onRetry={retryDemoApi} />
    <div className="page-title-row"><div><span className="eyebrow">{followingOnly ? 'DÀNH RIÊNG CHO BẠN' : 'KHÁM PHÁ NỘI DUNG'}</span><h1>{followingOnly ? 'Kênh theo dõi' : 'Livestream'}</h1><p>{followingOnly ? 'Những streamer bạn đã theo dõi.' : 'Tìm một buổi phát trực tiếp thật hợp gu của bạn.'}</p></div><span className="result-count"><i className="live-dot" /> {results.length} kênh đang phát</span></div>
    <div className="filter-toolbar">
      <div className="filter-categories">
        {['Tất cả', ...categories.map(({ name }) => name)].map((name) => <button key={name} className={`filter-chip ${category === name ? 'selected' : ''}`} aria-pressed={category === name} onClick={() => setFilter('category', name)}>{name}</button>)}
      </div>
      <div className="filter-actions">
        <label className="sort-select"><ArrowDownWideNarrow size={15} /><select aria-label="Sắp xếp livestream" value={sort} onChange={(event) => setFilter('sort', event.target.value)}><option value="popular">Phổ biến</option><option value="name">Tên streamer</option></select><ChevronDown size={14} /></label>
        <div className="view-switch" role="group" aria-label="Kiểu hiển thị"><button className={layout === 'grid' ? 'active' : ''} aria-label="Dạng lưới" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><Grid2X2 size={16} /></button><button className={layout === 'list' ? 'active' : ''} aria-label="Dạng danh sách" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List size={17} /></button></div>
      </div>
    </div>
    <StreamGrid items={results} list={layout === 'list'} />
  </div>
}

function CommentRow({ comment, own = false }) {
  const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(comment.createdAt)
  return <div className={`chat-message ${own ? 'chat-message-own' : ''}`}>
    {own && <span className="chat-avatar">B</span>}
    <div className="chat-message-body">
      {own && <span className="chat-author">Bạn <span className={`comment-status status-${comment.status}`}>{comment.status === 'pending' ? 'Đang chờ duyệt' : comment.status === 'hidden' ? 'Đã ẩn' : 'Đã đăng'}</span></span>}
      <p>{comment.content}</p>
      <time>{time}</time>
    </div>
  </div>
}

export function LivePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    data, user, addComment, endLive, notify, toggleFollow, toggleReaction,
    demoApiStatus, demoApiError, retryDemoApi,
  } = useOpenLive()
  const stream = data.streams.find((item) => item.id === id)
  const [message, setMessage] = useState('')
  const [playing, setPlaying] = useState(true)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(0.65)
  const [theater, setTheater] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [showJumpLatest, setShowJumpLatest] = useState(false)
  const playerRef = useRef(null)
  const chatMessagesRef = useRef(null)
  const chatInputRef = useRef(null)
  const nearBottomRef = useRef(true)
  const previousVisibleCountRef = useRef(null)
  const visibleCommentCount = data.comments.filter((comment) => comment.streamId === id && comment.status === 'published').length

  useEffect(() => {
    const previousCount = previousVisibleCountRef.current
    previousVisibleCountRef.current = visibleCommentCount
    const messages = chatMessagesRef.current
    if (previousCount === null) {
      if (messages) messages.scrollTop = messages.scrollHeight
      return
    }
    if (visibleCommentCount <= previousCount) return
    if (!messages) return
    if (nearBottomRef.current) {
      messages.scrollTop = messages.scrollHeight
      setShowJumpLatest(false)
    } else {
      setShowJumpLatest(true)
    }
  }, [visibleCommentCount])

  if (!stream) return <div className="page-wrap"><div className="empty-state"><div><MonitorPlay size={22} /></div><h3>Không tìm thấy livestream</h3><Link to="/lives" className="button button-secondary">Quay lại khám phá</Link></div></div>

  const visibleComments = data.comments.filter((comment) => comment.streamId === stream.id && comment.status === 'published').sort((a, b) => a.createdAt - b.createdAt)
  const myComments = data.comments.filter((comment) => comment.streamId === stream.id && comment.author === user.email && comment.status !== 'published').sort((a, b) => b.createdAt - a.createdAt)
  const following = data.follows.includes(stream.streamer)
  const engagement = data.engagement[stream.id]
  const reaction = engagement.reactions[user.email] || null
  const pinnedComment = visibleComments.find((comment) => comment.id === engagement.pinnedCommentId)
  const isStreamOwner = stream.owner === user?.email

  const endCurrentLive = async () => {
    if (!window.confirm('Kết thúc livestream này? Livestream sẽ không còn xuất hiện trong danh sách.')) return
    try {
      await endLive(stream.id)
      navigate('/lives')
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  const submitComment = async (event) => {
    event.preventDefault()
    if (!message.trim()) {
      notify('Bình luận không được để trống.', 'error')
      return
    }
    setSubmitting(true)
    try {
      const comment = await addComment(stream.id, message)
      setMessage('')
      notify(comment.status === 'pending'
        ? comment.classifierError
          ? 'Bình luận đã lưu và đang chờ moderator duyệt do dịch vụ phân loại chưa phản hồi.'
          : 'Bình luận có dấu hiệu vi phạm và đang chờ moderator duyệt.'
        : 'Bình luận đã được đăng ngay.')
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await playerRef.current?.requestFullscreen()
      else await document.exitFullscreen()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không thể bật toàn màn hình.', 'error')
    }
  }

  const handleReaction = async (nextReaction) => {
    try {
      await toggleReaction(stream.id, nextReaction)
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const shareLive = async () => {
    try {
      if (navigator.share) await navigator.share({ title: stream.title, url: window.location.href })
      else {
        await navigator.clipboard.writeText(window.location.href)
        notify('Đã sao chép liên kết livestream.')
      }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'AbortError') notify('Không thể chia sẻ livestream trên trình duyệt này.', 'error')
    }
  }

  const insertEmoji = (emoji) => {
    const input = chatInputRef.current
    const start = input?.selectionStart ?? message.length
    const end = input?.selectionEnd ?? start
    const nextMessage = `${message.slice(0, start)}${emoji}${message.slice(end)}`
    if (nextMessage.length > 200) return
    setMessage(nextMessage)
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  const handleChatScroll = (event) => {
    const messages = event.currentTarget
    nearBottomRef.current = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60
    if (nearBottomRef.current) setShowJumpLatest(false)
  }

  const jumpToLatest = () => {
    const messages = chatMessagesRef.current
    if (!messages) return
    messages.scrollTo({ top: messages.scrollHeight, behavior: 'smooth' })
    nearBottomRef.current = true
    setShowJumpLatest(false)
  }

  const toggleChannelFollow = async () => {
    try {
      const followed = await toggleFollow(stream.streamer, stream.id)
      notify(followed ? `Bạn đang theo dõi ${stream.streamer}.` : 'Đã bỏ theo dõi kênh.')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  return <div className={`page-wrap live-page ${theater ? 'theater-mode' : ''}`}>
    <div className="live-breadcrumb"><Link to="/">Trang chủ</Link><span>/</span><Link to="/lives">{stream.category}</Link><span>/</span><span>{stream.streamer}</span></div>
    {stream.id === '1' && <ApiConnectionNotice status={demoApiStatus} error={demoApiError} onRetry={retryDemoApi} />}
    <div className="live-layout">
      <section className="live-main-column">
        <div className={`player-window art-${stream.color} ${playing ? '' : 'player-paused'}`} ref={playerRef}>
          <div className="player-backdrop"><span className="player-art">{stream.art}</span><span className="player-orb" /><div className="player-watermark">LIVE<span>TUBE</span></div><div className="player-title-overlay"><span>ĐANG PHÁT TRỰC TIẾP</span><strong>{stream.title}</strong><small>{stream.streamer}</small></div></div>
          {!playing && <div className="pause-overlay"><button type="button" aria-label="Phát livestream" onClick={() => setPlaying(true)}><Play size={30} fill="currentColor" /></button></div>}
          <div className="player-topline"><span className="live-badge"><i /> LIVE</span><span className="viewer-pill"><Eye size={14} /> {formatViewers(stream.viewers)} đang xem</span></div>
          <div className="player-controls">
            <button type="button" aria-label={playing ? 'Tạm dừng' : 'Phát'} onClick={() => setPlaying((value) => !value)}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
            <span className="player-live-label"><i /> TRỰC TIẾP</span>
            <span className="player-spacer" />
            <button type="button" aria-label={muted ? 'Bật âm lượng' : 'Tắt âm lượng'} onClick={() => setMuted((value) => !value)}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
            <input className="volume-range" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} aria-label="Điều chỉnh âm lượng" onChange={(event) => { setVolume(Number(event.target.value)); setMuted(false) }} />
            <button type="button" aria-label="Chế độ rạp chiếu" aria-pressed={theater} onClick={() => setTheater((value) => !value)}><MonitorPlay size={18} /></button>
            <button type="button" aria-label="Toàn màn hình" onClick={toggleFullscreen}><Maximize size={18} /></button>
          </div>
        </div>

        <div className="live-info">
          <span className="eyebrow"><span className="live-dot" /> {stream.category.toUpperCase()} · {stream.started.toUpperCase()}</span>
          <h1>{stream.title}</h1>
          <div className="live-channel-row">
            <div className="channel-identity"><span className={`avatar avatar-lg avatar-${stream.color}`}>{stream.avatar}</span><div><strong>{stream.streamer} <span className="verified-mark">✓</span></strong><span>{stream.handle} · {formatViewers(stream.viewers)} người xem</span></div></div>
            <button className={`button ${following ? 'button-following' : 'button-primary'}`} type="button" onClick={toggleChannelFollow}><Heart size={16} fill={following ? 'currentColor' : 'none'} /> {following ? 'Đang theo dõi' : 'Theo dõi'}</button>
            {isStreamOwner && <button className="button button-danger" type="button" onClick={endCurrentLive}><Square size={16} /> Kết thúc livestream</button>}
            <div className="live-actions" role="group" aria-label="Tương tác với livestream">
              <button className={`live-action-button ${reaction === 'like' ? 'active' : ''}`} type="button" aria-label={`Thích, ${engagement.likes} lượt`} aria-pressed={reaction === 'like'} onClick={() => handleReaction('like')}><ThumbsUp size={16} /><span>{engagement.likes.toLocaleString('vi-VN')}</span></button>
              <button className={`live-action-button ${reaction === 'dislike' ? 'active' : ''}`} type="button" aria-label={`Không thích, ${engagement.dislikes} lượt`} aria-pressed={reaction === 'dislike'} onClick={() => handleReaction('dislike')}><ThumbsDown size={16} /></button>
              <button className="live-action-button share-live-button" type="button" onClick={shareLive}><Share2 size={16} /><span>Chia sẻ</span></button>
            </div>
          </div>
          <div className="stream-description"><strong>Giới thiệu về buổi phát</strong><p>{stream.description}</p><span className="category-tag">{stream.category}</span></div>
        </div>
      </section>

      <aside className="chat-panel">
        <div className="chat-header"><div><h2>Trò chuyện trực tiếp</h2><span><i className="live-dot" /> {formatViewers(stream.viewers)} người đang xem</span></div><button type="button" className="icon-button" aria-label="Tùy chọn trò chuyện" onClick={() => notify('Trò chuyện đang được kiểm duyệt để giữ môi trường an toàn.', 'info')}><ChevronDown size={17} /></button></div>
        <div className="chat-welcome"><Sparkles size={16} /><p>Chào mừng đến với livestream! Hãy trò chuyện văn minh và cùng nhau tận hưởng nhé.</p></div>
        {pinnedComment && <div className="pinned-chat-comment"><div><Pin size={13} /><strong>Bình luận được ghim</strong></div><p>{pinnedComment.content}</p></div>}
        <div className="chat-messages" ref={chatMessagesRef} onScroll={handleChatScroll} aria-live="polite">
          {visibleComments.length ? visibleComments.map((comment) => <CommentRow key={comment.id} comment={comment} own={comment.author === user.email} />) : <div className="chat-empty"><MessageCircle size={20} /><span>Chưa có bình luận nào. Mở lời chào nhé!</span></div>}
        </div>
        {showJumpLatest && <button className="jump-latest" type="button" onClick={jumpToLatest}><ArrowDown size={14} /> Tin nhắn mới</button>}
        {myComments.length > 0 && <div className="my-comment-status"><strong>Bình luận của bạn</strong>{myComments.slice(0, 2).map((comment) => <CommentRow key={comment.id} comment={comment} own />)}</div>}
        <form className="chat-compose" onSubmit={submitComment}>
          <label className="sr-only" htmlFor="chat-input">Viết bình luận trực tiếp</label>
          <div className="composer-input"><input ref={chatInputRef} id="chat-input" value={message} maxLength={200} placeholder="Trò chuyện..." onChange={(event) => setMessage(event.target.value)} /><span>{message.length}/200</span><button className="emoji-toggle" type="button" aria-label="Chọn emoji" aria-expanded={emojiOpen} onClick={() => setEmojiOpen((open) => !open)}><Smile size={17} /></button><button type="submit" disabled={submitting || !message.trim()} aria-label="Gửi bình luận"><Send size={17} /></button></div>
          {emojiOpen && <div className="emoji-tray" role="group" aria-label="Chọn emoji">{['😀', '😍', '😂', '🥰', '👏', '🔥', '❤️', '👍', '🎉', '☁️'].map((emoji) => <button key={emoji} type="button" aria-label={`Chèn ${emoji}`} onClick={() => insertEmoji(emoji)}>{emoji}</button>)}</div>}
          <p>Bình luận bình thường hiển thị ngay; nội dung đáng ngờ sẽ chờ moderator duyệt.</p>
        </form>
      </aside>
    </div>
    <section className="content-section more-live"><div className="section-heading"><div><span className="eyebrow">CÓ THỂ BẠN SẼ THÍCH</span><h2>Livestream tương tự</h2></div><Link to="/lives" className="text-link">Khám phá thêm <ArrowRight size={15} /></Link></div>    <StreamGrid items={data.streams.filter((item) => item.id !== stream.id).slice(0, 3)} /></section>
  </div>
}
