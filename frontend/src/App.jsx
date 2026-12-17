// Thành phần điều hướng cấp ứng dụng: bố cục, sidebar, header và các route chính.
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, ChevronDown, CircleUserRound, Compass, Gamepad2, Headphones,
  LogOut, Menu, PlusCircle, Radio, Search, ShieldCheck, Sparkles, X,
} from 'lucide-react'
import { useOpenLive } from './state/useOpenLive'
import { CreateLivePage, HomePage, LivePage, StreamsPage } from './pages/Viewer'
import { ModerationPage } from './pages/Moderation'
import { ForgotPasswordPage, LoginPage, OtpPage, ProfilePage, RegisterPage, ResetPasswordPage } from './pages/Auth'

const navigation = [
  { to: '/', label: 'Khám phá', icon: Compass, end: true },
  { to: '/lives', label: 'Đang phát', icon: Radio },
  { to: '/following', label: 'Kênh theo dõi', icon: Headphones },
]

function ProtectedRoute({ children, moderator = false }) {
  const { user } = useOpenLive()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (moderator && user.role !== 'moderator') return <Navigate to="/" replace />
  return children
}

function Header({ onMenu, mobileOpen }) {
  const { data, user, logout, markNotificationsRead } = useOpenLive()
  const [query, setQuery] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const searchRef = useRef(null)
  const navigate = useNavigate()
  const notifications = data.notifications.filter((item) => item.recipient === user.email).slice().reverse()
  const unreadCount = notifications.filter((item) => !item.read).length

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const submitSearch = (event) => {
    event.preventDefault()
    navigate(`/lives?q=${encodeURIComponent(query.trim())}`)
  }
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" type="button" aria-label="Mở điều hướng" aria-controls="site-sidebar" aria-expanded={mobileOpen} onClick={onMenu}><Menu size={20} /></button>
      <Link to="/" className="brand" aria-label="LiveTube — trang chủ"><span className="brand-mark"><Radio size={17} /></span><span>Live<span>Tube</span></span></Link>
      <form className="top-search" role="search" onSubmit={submitSearch}>
        <Search size={17} aria-hidden="true" />
        <input ref={searchRef} aria-label="Tìm livestream, streamer" placeholder="Tìm livestream, streamer..." value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" aria-label="Tìm kiếm"><span>Ctrl/⌘ K</span></button>
      </form>
      <div className="top-actions">
        <div className="notification-menu">
          <button className="icon-button notification-button" type="button" aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ''}`} aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen((open) => !open); markNotificationsRead() }}><Bell size={19} />{unreadCount > 0 && <i />}</button>
          {notificationsOpen && <div className="notification-popover"><strong>Thông báo</strong>{notifications.length ? notifications.slice(0, 5).map((item) => <Link key={item.id} to={`/live/${item.streamId}`} onClick={() => setNotificationsOpen(false)}><span className={`notification-bullet ${item.read ? '' : 'unread'}`} /><span>{item.message}<small>{new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(item.createdAt)}</small></span></Link>) : <p>Bạn chưa có thông báo mới.</p>}</div>}
        </div>
        <Link className="moderator-shortcut" to="/create-live"><PlusCircle size={16} /> Tạo live</Link>
        {(user.role === 'moderator' || data.customStreams?.some((stream) => stream.owner === user.email)) && <Link className="moderator-shortcut" to="/moderator"><ShieldCheck size={16} /> Kiểm duyệt kênh</Link>}
        <div className="account-menu">
          <button className="account-trigger" type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}>
            <span className="avatar avatar-user">{user.avatar ? <img src={user.avatar} alt="" /> : user.name?.slice(0, 1).toUpperCase() || 'U'}</span>
            <span className="account-name">{user.name || 'Tài khoản'}</span><ChevronDown size={14} />
          </button>
          {accountOpen && <div className="account-popover">
            <p>{user.email}</p>
            <Link to="/profile" onClick={() => setAccountOpen(false)}><CircleUserRound size={16} /> Hồ sơ cá nhân</Link>
            {user.role === 'moderator' && <Link to="/moderator" onClick={() => setAccountOpen(false)}><ShieldCheck size={16} /> Trang kiểm duyệt</Link>}
            <button type="button" onClick={() => { logout(); navigate('/login') }}><LogOut size={16} /> Đăng xuất</button>
          </div>}
        </div>
      </div>
    </header>
  )
}

function Sidebar({ mobileOpen, close }) {
  const { user } = useOpenLive()
  return (
    <>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Đóng điều hướng" onClick={close} />}
      <aside id="site-sidebar" className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-section">
          <p className="sidebar-label">Khám phá</p>
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={close} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} /><span>{label}</span>{label === 'Đang phát' && <span className="live-dot" />}
            </NavLink>
          ))}
          <Link className="side-link" to="/#categories" onClick={close}><Gamepad2 size={18} /><span>Danh mục</span></Link>
        </div>
        <div className="sidebar-section sidebar-following">
          <p className="sidebar-label">Kênh nổi bật</p>
          {[
            ['MA', 'Minh Anh', 'violet'],
            ['KP', 'Khoa Plays', 'blue'],
            ['BL', 'Bếp của Linh', 'orange'],
          ].map(([initials, name, color]) => (
            <Link key={name} to="/lives" className="side-channel" onClick={close}>
              <span className={`avatar avatar-${color}`}>{initials}</span><span>{name}</span><i className="live-dot" />
            </Link>
          ))}
        </div>
        {user.role === 'moderator' && <div className="sidebar-section">
          <p className="sidebar-label">Quản trị</p>
          <NavLink to="/moderator" className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={close}><ShieldCheck size={18} /><span>Kiểm duyệt bình luận</span></NavLink>
        </div>}
        <div className="sidebar-section">
          <p className="sidebar-label">Kênh của bạn</p>
          <NavLink to="/create-live" className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={close}><PlusCircle size={18} /><span>Tạo livestream</span></NavLink>
          <NavLink to="/moderator" className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={close}><ShieldCheck size={18} /><span>Kiểm duyệt kênh</span></NavLink>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-promo"><Sparkles size={16} /><strong>Không gian của bạn</strong><span>Khám phá những nội dung mới mỗi ngày.</span></div>
          <small>© 2026 LiveTube · Điều khoản · Quyền riêng tư</small>
        </div>
      </aside>
    </>
  )
}

function AppLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  return (
    <div className="app-frame">
      <Header mobileOpen={mobileOpen} onMenu={() => setMobileOpen(true)} />
      <div className="app-body">
        <Sidebar mobileOpen={mobileOpen} close={() => setMobileOpen(false)} />
        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}

function Toast() {
  const { toast } = useOpenLive()
  const [dismissed, setDismissed] = useState(null)
  if (!toast || dismissed === toast.id) return null
  return <div className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
    <span>{toast.message}</span><button type="button" aria-label="Đóng thông báo" onClick={() => setDismissed(toast.id)}><X size={16} /></button>
  </div>
}

function ViewerRoute({ children }) {
  return <ProtectedRoute><AppLayout>{children}</AppLayout></ProtectedRoute>
}

export default function App() {
  return <>
    <Toast />
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify" element={<OtpPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/" element={<ViewerRoute><HomePage /></ViewerRoute>} />
      <Route path="/lives" element={<ViewerRoute><StreamsPage /></ViewerRoute>} />
      <Route path="/live/:id" element={<ViewerRoute><LivePage /></ViewerRoute>} />
      <Route path="/following" element={<ViewerRoute><StreamsPage followingOnly /></ViewerRoute>} />
      <Route path="/profile" element={<ViewerRoute><ProfilePage /></ViewerRoute>} />
      <Route path="/create-live" element={<ViewerRoute><CreateLivePage /></ViewerRoute>} />
      <Route path="/moderator" element={<ProtectedRoute><AppLayout><ModerationPage /></AppLayout></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </>
}
