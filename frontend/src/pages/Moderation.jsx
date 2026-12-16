import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban, Check, ChevronDown, CircleAlert, Clock3, Eye, EyeOff, ExternalLink,
  Filter, LayoutDashboard, Link2, MessageSquareText, Pin, RotateCcw,
  Search, ShieldCheck, SlidersHorizontal, Users, X,
} from 'lucide-react'
import { createDefaultModerationSettings } from '../state/commentModeration'
import { useOpenLive } from '../state/useOpenLive'

const statusNames = { pending: 'Chờ duyệt', published: 'Đã đăng', hidden: 'Đã ẩn' }

function formatTime(value) {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function mergeSettings(value = {}) {
  const defaults = createDefaultModerationSettings()
  return {
    link: { ...defaults.link, ...value.link, rules: { ...defaults.link.rules, ...value.link?.rules }, whitelist: Array.isArray(value.link?.whitelist) ? value.link.whitelist : defaults.link.whitelist },
    spam: { ...defaults.spam, ...value.spam, rules: { ...defaults.spam.rules, ...value.spam?.rules } },
    words: { ...defaults.words, ...value.words, list: Array.isArray(value.words?.list) ? value.words.list : defaults.words.list },
    banned: Array.isArray(value.banned) ? value.banned : [],
  }
}

function FilterSettingsPanel({ value, onSave, onUnblock }) {
  const [draft, setDraft] = useState(() => ({ key: JSON.stringify(value), value: mergeSettings(value) }))
  const settingsKey = JSON.stringify(value)
  const settings = draft.key === settingsKey ? draft.value : mergeSettings(value)
  const [domain, setDomain] = useState('')
  const [word, setWord] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const updateSection = (section, patch) => setDraft((current) => {
    const currentSettings = current.key === settingsKey ? current.value : mergeSettings(value)
    return {
      key: settingsKey,
      value: {
        ...currentSettings,
        [section]: {
          ...currentSettings[section],
          ...patch,
          ...(patch.rules ? { rules: { ...currentSettings[section].rules, ...patch.rules } } : {}),
        },
      },
    }
  })

  const addItem = (type) => {
    const raw = type === 'domain' ? domain : word
    const value = raw.trim().toLocaleLowerCase('vi')
    if (!value) return
    const section = type === 'domain' ? 'link' : 'words'
    const key = type === 'domain' ? 'whitelist' : 'list'
    if (type === 'domain' && !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value)) {
      setError('Nhập domain hợp lệ, ví dụ youtube.com.')
      return
    }
    if (settings[section][key].some((item) => item.toLocaleLowerCase('vi') === value)) {
      setError('Mục này đã có trong danh sách.')
      return
    }
    setError('')
    updateSection(section, { [key]: [...settings[section][key], value] })
    if (type === 'domain') setDomain('')
    else setWord('')
  }

  const removeItem = (section, key, value) => updateSection(section, {
    [key]: settings[section][key].filter((item) => item !== value),
  })

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(settings)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="moderation-card filter-settings-card" id="moderation-filter-settings">
    <div className="moderation-card-heading"><div><span className="eyebrow"><SlidersHorizontal size={14} /> CẤU HÌNH KIỂM DUYỆT</span><h2>Bộ lọc bình luận</h2></div></div>
    <form onSubmit={save}>
      <div className="filter-settings-grid">
        <article className="filter-settings-group">
          <h3><Link2 size={16} /> Liên kết</h3>
          <label className="settings-check"><input type="checkbox" checked={settings.link.enabled} onChange={(event) => updateSection('link', { enabled: event.target.checked })} /> Bật lọc liên kết</label>
          <label className="settings-field">Chế độ lọc<select value={settings.link.mode} onChange={(event) => updateSection('link', { mode: event.target.value })}><option value="whitelist">Giữ link ngoài danh sách tin cậy</option><option value="all">Giữ mọi liên kết</option></select></label>
          <div className="settings-check-list">
            <label className="settings-check"><input type="checkbox" checked={settings.link.rules.shortened} onChange={(event) => updateSection('link', { rules: { shortened: event.target.checked } })} /> Phát hiện link rút gọn</label>
            <label className="settings-check"><input type="checkbox" checked={settings.link.rules.obfuscated} onChange={(event) => updateSection('link', { rules: { obfuscated: event.target.checked } })} /> Phát hiện link che giấu</label>
          </div>
          <div className="settings-list"><strong>Domain tin cậy</strong><div className="settings-chips">{settings.link.whitelist.map((item) => <span className="settings-chip" key={item}>{item}<button type="button" aria-label={`Xóa ${item}`} onClick={() => removeItem('link', 'whitelist', item)}>×</button></span>)}</div></div>
          <div className="settings-add-row"><input value={domain} onChange={(event) => setDomain(event.target.value)} aria-label="Domain tin cậy mới" placeholder="youtube.com" /><button type="button" className="button button-secondary" onClick={() => addItem('domain')}>Thêm</button></div>
        </article>

        <article className="filter-settings-group">
          <h3><CircleAlert size={16} /> Spam</h3>
          <label className="settings-check"><input type="checkbox" checked={settings.spam.enabled} onChange={(event) => updateSection('spam', { enabled: event.target.checked })} /> Bật lọc spam</label>
          <label className="settings-field">Mức phát hiện<select value={settings.spam.level} onChange={(event) => updateSection('spam', { level: event.target.value })}><option value="low">Thấp — ít chặn nhầm</option><option value="medium">Trung bình</option><option value="high">Cao — kiểm duyệt chặt</option></select></label>
          <div className="settings-check-list">
            <label className="settings-check"><input type="checkbox" checked={settings.spam.rules.repeated} onChange={(event) => updateSection('spam', { rules: { repeated: event.target.checked } })} /> Tin nhắn lặp</label>
            <label className="settings-check"><input type="checkbox" checked={settings.spam.rules.stretched} onChange={(event) => updateSection('spam', { rules: { stretched: event.target.checked } })} /> Ký tự kéo dài</label>
            <label className="settings-check"><input type="checkbox" checked={settings.spam.rules.caps} onChange={(event) => updateSection('spam', { rules: { caps: event.target.checked } })} /> Viết hoa bất thường</label>
            <label className="settings-check"><input type="checkbox" checked={settings.spam.rules.flood} onChange={(event) => updateSection('spam', { rules: { flood: event.target.checked } })} /> Gửi quá nhanh</label>
          </div>
        </article>

        <article className="filter-settings-group">
          <h3><Filter size={16} /> Từ khóa</h3>
          <label className="settings-check"><input type="checkbox" checked={settings.words.enabled} onChange={(event) => updateSection('words', { enabled: event.target.checked })} /> Bật lọc từ khóa</label>
          <label className="settings-field">Khi phát hiện<select value={settings.words.action} onChange={(event) => updateSection('words', { action: event.target.value })}><option value="hold">Chờ moderator duyệt</option><option value="hide">Ẩn và che từ khóa</option><option value="delete">Ẩn bình luận</option><option value="delete-ban">Ẩn và chặn người gửi</option></select></label>
          <label className="settings-check"><input type="checkbox" checked={settings.words.variants} onChange={(event) => updateSection('words', { variants: event.target.checked })} /> Nhận diện biến thể dấu/ký tự</label>
          <div className="settings-list"><strong>Từ khóa bị chặn</strong><div className="settings-chips">{settings.words.list.map((item) => <span className="settings-chip" key={item}>{item}<button type="button" aria-label={`Xóa từ khóa ${item}`} onClick={() => removeItem('words', 'list', item)}>×</button></span>)}</div></div>
          <div className="settings-add-row"><input value={word} onChange={(event) => setWord(event.target.value)} aria-label="Từ khóa bị chặn mới" placeholder="Nhập từ hoặc cụm từ" /><button type="button" className="button button-secondary" onClick={() => addItem('word')}>Thêm</button></div>
        </article>
      </div>
      {error && <p className="form-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      <div className="settings-save-row"><span>Thay đổi bộ lọc áp dụng cho bình luận mới.</span><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu cấu hình'}</button></div>
    </form>
    <div className="blocked-users">
      <div><h3><Users size={16} /> Người dùng bị chặn</h3><p>Bình luận mới từ người bị chặn sẽ bị ẩn.</p></div>
      {settings.banned.length ? <ul>{settings.banned.map((entry) => {
        const name = typeof entry === 'string' ? entry : entry.name
        return <li key={name}><span>{name}</span><button type="button" className="button button-quiet" onClick={() => onUnblock(name)}>Bỏ chặn</button></li>
      })}</ul> : <span className="blocked-empty">Chưa có người dùng nào bị chặn.</span>}
    </div>
  </section>
}

export function ModerationPage() {
  const {
    data, moderateComment, togglePinComment, blockCommentAuthor,
    unblockCommentAuthor, saveModerationSettings, notify,
    demoApiStatus, demoApiError, retryDemoApi,
  } = useOpenLive()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('pending')
  const [flag, setFlag] = useState('all')
  const [streamId, setStreamId] = useState('all')
  const [timeRange, setTimeRange] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selected, setSelected] = useState(null)
  const [decision, setDecision] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)
  const [filterNow] = useState(() => Date.now())

  const counts = useMemo(() => ({
    total: data.comments.length,
    pending: data.comments.filter((item) => item.status === 'pending').length,
    published: data.comments.filter((item) => item.status === 'published').length,
    hidden: data.comments.filter((item) => item.status === 'hidden').length,
  }), [data.comments])

  const filtered = useMemo(() => data.comments.filter((comment) => {
    if (status !== 'all' && comment.status !== status) return false
    if (flag !== 'all' && comment.flag !== flag) return false
    if (streamId !== 'all' && comment.streamId !== streamId) return false
    if (query && !`${comment.content} ${comment.authorName || ''} ${comment.author || ''}`.normalize('NFC').toLocaleLowerCase('vi').includes(query.normalize('NFC').toLocaleLowerCase('vi'))) return false
    const date = new Date(comment.createdAt)
    if (timeRange === 'today') {
      const today = new Date(filterNow)
      today.setHours(0, 0, 0, 0)
      if (date < today || date.getTime() > filterNow) return false
    } else if (timeRange === '7days' && (filterNow - date.getTime() > 7 * 24 * 60 * 60 * 1000 || date.getTime() > filterNow)) return false
    else if (timeRange === 'custom') {
      if (startDate && date < new Date(`${startDate}T00:00:00`)) return false
      if (endDate && date >= new Date(`${endDate}T23:59:59.999`)) return false
    }
    return true
  }).sort((a, b) => b.createdAt - a.createdAt), [data.comments, endDate, filterNow, flag, query, startDate, status, streamId, timeRange])

  const openDecision = (comment, nextStatus) => {
    setSelected(comment)
    setDecision(nextStatus)
    setReason('')
    setError('')
  }

  const confirmDecision = async (event) => {
    event.preventDefault()
    if (decisionBusy) return
    if (reason.trim().length < 3) {
      setError('Nhập lý do tối thiểu 3 ký tự.')
      return
    }
    setDecisionBusy(true)
    setError('')
    try {
      await moderateComment(selected.id, decision, reason)
      setSelected(null)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setDecisionBusy(false)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatus('all')
    setFlag('all')
    setStreamId('all')
    setTimeRange('all')
    setStartDate('')
    setEndDate('')
  }

  const saveSettings = async (settings) => {
    await saveModerationSettings(settings)
    notify('Đã lưu cấu hình bộ lọc.')
  }

  const handleUnblock = async (author) => {
    try {
      await unblockCommentAuthor(author)
    } catch (failure) {
      notify(failure.message, 'error')
    }
  }

  return <div className="moderation-workspace">
    <aside className="moderation-studio-sidebar">
      <div className="moderation-studio-brand"><span><ShieldCheck size={17} /></span><div><strong>LiveTube</strong><small>Studio</small></div></div>
      <nav className="moderation-studio-nav" aria-label="Điều hướng Studio">
        <a href="#moderation-overview"><LayoutDashboard size={17} />Tổng quan</a>
        <a href="#moderation-comments"><MessageSquareText size={17} />Trò chuyện trực tiếp</a>
        <a href="#moderation-filter-settings"><Filter size={17} />Bộ lọc bình luận</a>
      </nav>
      <div className="moderation-studio-bottom">
        <span><i className="live-dot" /> Trung tâm kiểm duyệt</span>
        <Link to={`/live/${data.streams[0].id}`}>Xem livestream <ExternalLink size={14} /></Link>
      </div>
    </aside>
    <div className="moderation-studio-main">
      <div className="page-wrap moderation-page">
    <div className="page-title-row" id="moderation-overview"><div><span className="eyebrow"><ShieldCheck size={14} /> KHÔNG GIAN QUẢN TRỊ</span><h1>Kiểm duyệt bình luận</h1><p>Giữ cuộc trò chuyện an toàn và tích cực cho cộng đồng.</p></div><span className="moderation-date"><Clock3 size={15} /> Cập nhật trực tiếp</span></div>

    {demoApiStatus !== 'connected' && <div className={`api-connection-state api-connection-${demoApiStatus}`} role={demoApiStatus === 'error' ? 'alert' : 'status'}>
      <span>{demoApiStatus === 'loading' ? 'Đang kết nối API và luồng sự kiện…' : demoApiError || 'Mất kết nối thời gian thực; đang thử kết nối lại…'}</span>
      {(demoApiStatus === 'error' || demoApiStatus === 'disconnected') && <button className="button button-quiet" type="button" onClick={retryDemoApi}>Thử kết nối lại</button>}
    </div>}

    {data.demoStream && <div className="moderation-live-summary"><span><i className="live-dot" /> LIVE</span><strong>{data.demoStream.title}</strong><span><Eye size={14} /> {data.demoStream.viewers.toLocaleString('vi-VN')} người xem</span></div>}

    <div className="moderation-stats">
      <article><span className="stat-icon stat-violet"><Users size={18} /></span><span>Người xem hiện tại</span><strong>{data.streams[0].viewers.toLocaleString('vi-VN')}</strong><small>{data.demoStream ? 'đồng bộ từ demo API' : 'dữ liệu mẫu'}</small></article>
      <article><span className="stat-icon stat-violet"><MessageSquareText size={18} /></span><span>Tổng bình luận</span><strong>{counts.total}</strong><small>trên toàn bộ livestream</small></article>
      <article><span className="stat-icon stat-yellow"><Clock3 size={18} /></span><span>Đang chờ duyệt</span><strong>{counts.pending}</strong><small>cần được xem xét</small></article>
      <article><span className="stat-icon stat-green"><Check size={18} /></span><span>Đã đăng</span><strong>{counts.published}</strong><small>được hiển thị công khai</small></article>
      <article><span className="stat-icon stat-red"><EyeOff size={18} /></span><span>Đã ẩn</span><strong>{counts.hidden}</strong><small>đang ẩn với người xem</small></article>
    </div>

    <section className="moderation-card">
      <div className="moderation-card-heading"><div><span className="eyebrow">DANH SÁCH CÔNG VIỆC</span><h2>Bình luận cần xử lý</h2></div><span className="pending-count">{counts.pending} đang chờ</span></div>
      <div className="moderation-filters" id="moderation-filters">
        <label className="moderation-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm nội dung hoặc người gửi..." aria-label="Tìm nội dung hoặc người gửi" /></label>
        <label className="select-filter"><Filter size={15} /><select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Mọi trạng thái</option><option value="pending">Chờ duyệt</option><option value="published">Đã đăng</option><option value="hidden">Đã ẩn</option></select><ChevronDown size={14} /></label>
        <label className="select-filter"><select aria-label="Lọc theo livestream" value={streamId} onChange={(event) => setStreamId(event.target.value)}><option value="all">Mọi livestream</option>{data.streams.map((stream) => <option value={stream.id} key={stream.id}>{stream.streamer} — {stream.category}</option>)}</select><ChevronDown size={14} /></label>
        <label className="select-filter"><select aria-label="Lọc theo loại vi phạm" value={flag} onChange={(event) => setFlag(event.target.value)}><option value="all">Mọi loại nội dung</option><option value="link">Link lạ</option><option value="spam">Spam</option><option value="word">Từ ngữ</option></select><ChevronDown size={14} /></label>
        <label className="select-filter"><select aria-label="Lọc theo thời gian" value={timeRange} onChange={(event) => setTimeRange(event.target.value)}><option value="all">Mọi thời gian</option><option value="today">Hôm nay</option><option value="7days">7 ngày gần đây</option><option value="custom">Tùy chọn khoảng ngày</option></select><ChevronDown size={14} /></label>
        {timeRange === 'custom' && <>
          <label className="date-filter"><span>Từ</span><input type="date" aria-label="Từ ngày" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <label className="date-filter"><span>Đến</span><input type="date" aria-label="Đến ngày" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        </>}
        <button type="button" className="button button-quiet" onClick={clearFilters}>Xóa lọc</button>
      </div>
      <div className="moderation-results"><span>{filtered.length} kết quả</span><span>Bộ lọc được giữ nguyên sau mỗi thao tác</span></div>
      <div className="moderation-list" id="moderation-comments">
        {filtered.length === 0 ? <div className="empty-state compact"><div><Search size={20} /></div><h3>Không có bình luận phù hợp</h3><p>Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.</p></div> : filtered.map((comment) => {
          const stream = data.streams.find((item) => item.id === comment.streamId)
          const authorName = comment.authorName || 'Người xem'
          const pinned = data.engagement[comment.streamId]?.pinnedCommentId === comment.id
          const blocked = data.moderationSettings.banned.some((entry) => (typeof entry === 'string' ? entry : entry.name) === comment.author)
          return <article className="moderation-item" key={comment.id}>
            <span className={`avatar avatar-${stream?.color || 'violet'}`}>{authorName.slice(0, 1).toUpperCase()}</span>
            <div className="moderation-comment">
              <div className="moderation-meta"><strong>{authorName}</strong><span>{comment.author}</span><span>·</span><time>{formatTime(comment.createdAt)}</time><span className={`moderation-status status-${comment.status}`}>{statusNames[comment.status]}</span>{pinned && <span className="pin-status"><Pin size={12} /> Đã ghim</span>}</div>
              <p>{comment.content}</p>
              <span className="moderation-stream"><span className="live-dot" /> {stream?.title || 'Livestream không xác định'}</span>
              {comment.reason && <small className="decision-reason">Lý do xử lý: {comment.reason}</small>}
            </div>
            <div className="moderation-actions">
              <button type="button" className="icon-button" title="Xem nội dung gốc" aria-label="Xem nội dung gốc" onClick={() => { setSelected(comment); setDecision('view') }}><Eye size={17} /></button>
              {comment.status === 'published' && <button type="button" className={`icon-button ${pinned ? 'approve-action' : ''}`} title={pinned ? 'Bỏ ghim bình luận' : 'Ghim bình luận'} aria-label={pinned ? 'Bỏ ghim bình luận' : 'Ghim bình luận'} onClick={async () => {
                try {
                  notify(await togglePinComment(comment.streamId, comment.id) ? 'Đã ghim bình luận trong livestream.' : 'Đã bỏ ghim bình luận.')
                } catch (failure) {
                  notify(failure.message, 'error')
                }
              }}><Pin size={17} fill={pinned ? 'currentColor' : 'none'} /></button>}
              {!blocked && <button type="button" className="icon-button hide-action" title="Chặn người gửi" aria-label={`Chặn người gửi ${authorName}`} onClick={async () => {
                try {
                  await blockCommentAuthor(comment.author)
                } catch (failure) {
                  notify(failure.message, 'error')
                }
              }}><Ban size={17} /></button>}
              {comment.status !== 'published' && <button type="button" className="icon-button approve-action" title="Cho đăng" aria-label="Cho đăng bình luận" onClick={() => openDecision(comment, 'published')}><Check size={17} /></button>}
              {comment.status !== 'hidden' && <button type="button" className="icon-button hide-action" title="Ẩn bình luận" aria-label="Ẩn bình luận" onClick={() => openDecision(comment, 'hidden')}><EyeOff size={17} /></button>}
              {comment.status === 'hidden' && <button type="button" className="icon-button approve-action" title="Khôi phục về chờ duyệt" aria-label="Khôi phục bình luận" onClick={() => openDecision(comment, 'pending')}><RotateCcw size={17} /></button>}
            </div>
          </article>
        })}
      </div>
    </section>

    <FilterSettingsPanel value={data.moderationSettings} onSave={saveSettings} onUnblock={handleUnblock} />

    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}>
      <section className="decision-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onKeyDown={(event) => { if (event.key === 'Escape') setSelected(null) }}>
        <button className="modal-close icon-button" type="button" aria-label="Đóng" autoFocus={decision === 'view'} onClick={() => setSelected(null)}><X size={18} /></button>
        <span className="eyebrow">{decision === 'view' ? 'NỘI DUNG GỐC' : 'XÁC NHẬN QUYẾT ĐỊNH'}</span>
        <h2 id="modal-title">{decision === 'view' ? 'Chi tiết bình luận' : decision === 'published' ? 'Cho đăng bình luận?' : decision === 'hidden' ? 'Ẩn bình luận?' : 'Khôi phục bình luận?'}</h2>
        <div className="original-comment"><p>{selected.content}</p><small>{selected.authorName || 'Người xem'} · {selected.author} · {formatTime(selected.createdAt)}</small><span>{data.streams.find((stream) => stream.id === selected.streamId)?.title || 'Livestream'}</span><span className={`moderation-status status-${selected.status}`}>{statusNames[selected.status]}</span></div>
        {decision === 'view' ? <button className="button button-secondary modal-done" type="button" onClick={() => setSelected(null)}>Đóng</button> : <form onSubmit={confirmDecision}>
          <label htmlFor="decision-reason">Lý do xử lý <span>(bắt buộc)</span></label>
          <textarea id="decision-reason" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} rows="3" maxLength="300" required placeholder="Ghi lý do để lưu vào lịch sử..." />
          {error && <p className="form-error" role="alert"><CircleAlert size={15} /> {error}</p>}
          <div className="modal-actions"><button className="button button-secondary" type="button" disabled={decisionBusy} onClick={() => setSelected(null)}>Hủy</button><button className="button button-primary" type="submit" disabled={decisionBusy}>{decisionBusy ? 'Đang xử lý...' : decision === 'published' ? 'Cho đăng' : decision === 'hidden' ? 'Ẩn bình luận' : 'Khôi phục'}</button></div>
        </form>}
      </section>
    </div>}
      </div>
    </div>
  </div>
}
