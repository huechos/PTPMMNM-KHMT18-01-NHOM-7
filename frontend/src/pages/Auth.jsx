// Các màn hình xác thực mẫu: đăng nhập, đăng ký, OTP, hồ sơ và khôi phục tài khoản.
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Eye, EyeOff, ImagePlus, KeyRound, Mail, Phone, Radio,
  ShieldCheck, UserRound, X,
} from 'lucide-react'
import { useOpenLive } from '../state/useOpenLive'

function AuthLayout({ children, variant = 'default' }) {
  return <main className={`auth-page auth-${variant}`}>
    <aside className="auth-visual">
      <Link to="/" className="brand auth-brand"><span className="brand-mark"><Radio size={17} /></span><span>Live<span>Tube</span></span></Link>
      <div className="auth-visual-content">
        <span className="auth-visual-kicker"><span className="live-dot" /> LIVE YOUR MOMENT</span>
        <h2>Mỗi khoảnh khắc<br />đều đáng <span>chia sẻ.</span></h2>
        <p>Khám phá những góc nhìn mới, kết nối với cộng đồng và cùng nhau tạo nên những cuộc trò chuyện đáng nhớ.</p>
        <div className="auth-floating-card"><div className="auth-mini-art">♫</div><div><strong>Chill tối thứ ba — hát theo yêu cầu</strong><span>Minh Anh · 2,8K đang xem</span></div><i className="live-dot" /></div>
      </div>
      <div className="auth-visual-bottom"><span>© 2026 LiveTube</span><span>Điều khoản · Quyền riêng tư</span></div>
    </aside>
    <section className="auth-panel">
      <div className="auth-mobile-brand"><Link to="/" className="brand"><span className="brand-mark"><Radio size={17} /></span><span>Live<span>Tube</span></span></Link></div>
      <div className="auth-form-wrap">{children}</div>
      <p className="auth-footer">Bằng việc tiếp tục, bạn đồng ý với <a href="#terms">Điều khoản dịch vụ</a> và <a href="#privacy">Chính sách quyền riêng tư</a>.</p>
    </section>
  </main>
}

function safeDestination(from) {
  if (!from || typeof from.pathname !== 'string') return '/'
  const destination = `${from.pathname}${from.search || ''}${from.hash || ''}`
  return destination.startsWith('/') && !destination.startsWith('//') ? destination : '/'
}

function GoogleButton({ notify }) {
  return <button className="google-button" type="button" onClick={() => notify('Google OAuth chưa được cấu hình trong bản frontend mô phỏng.', 'info')}><span className="google-g">G</span> Tiếp tục với Google</button>
}

function PasswordField({ id, label, value, onChange, autoComplete = 'new-password', minLength = 8 }) {
  const [shown, setShown] = useState(false)
  return <div className="form-field"><label htmlFor={id}>{label}</label><span className="input-with-action"><input id={id} type={shown ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} minLength={minLength} required /><button type="button" aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShown((state) => !state)}>{shown ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></div>
}

export function LoginPage() {
  const { user, login, loginModeratorDemo, notify } = useOpenLive()
  const navigate = useNavigate()
  const location = useLocation()
  const [contact, setContact] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const target = safeDestination(location.state?.from)

  useEffect(() => {
    if (user) navigate(user.role === 'moderator' ? '/moderator' : target, { replace: true })
  }, [navigate, target, user])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(contact, password, remember)
      navigate(target, { replace: true })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const useModeratorDemo = () => {
    loginModeratorDemo()
    notify('Đã mở phiên kiểm duyệt mô phỏng.')
    navigate('/moderator')
  }

  return <AuthLayout>
    <div className="auth-heading"><span className="eyebrow">CHÀO MỪNG TRỞ LẠI</span><h1>Đăng nhập</h1><p>Đăng nhập để tiếp tục hành trình của bạn trên LiveTube.</p></div>
    <form className="auth-form" onSubmit={submit}>
      <label className="form-field" htmlFor="login-contact">Gmail hoặc số điện thoại<input id="login-contact" value={contact} onChange={(event) => setContact(event.target.value)} autoComplete="username" placeholder="you@example.com hoặc +84..." required /></label>
      <PasswordField id="login-password" label="Mật khẩu" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" minLength={1} />
      <div className="form-options"><label className="check-label"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Duy trì đăng nhập</label><Link to="/forgot-password" state={{ from: location.state?.from }}>Quên mật khẩu?</Link></div>
      {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
      <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'} <ArrowRight size={17} /></button>
    </form>
    <div className="auth-divider"><span>hoặc tiếp tục với</span></div>
    <GoogleButton notify={notify} />
    <p className="auth-switch">Chưa có tài khoản? <Link to="/register" state={{ from: location.state?.from }}>Tạo tài khoản</Link></p>
    <details className="demo-access"><summary><ShieldCheck size={15} /> Truy cập giao diện kiểm duyệt mẫu</summary><p>Chỉ dùng để xem thử frontend. Đây không phải xác thực quản trị thực.</p><button className="button button-secondary button-wide" type="button" onClick={useModeratorDemo}>Mở chế độ kiểm duyệt mô phỏng</button></details>
  </AuthLayout>
}

export function RegisterPage() {
  const { startRegistration, notify } = useOpenLive()
  const navigate = useNavigate()
  const location = useLocation()
  const [method, setMethod] = useState('email')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (password.length < 8) return setError('Mật khẩu cần có ít nhất 8 ký tự.')
    if (password !== confirm) return setError('Mật khẩu nhập lại không khớp.')
    if (!accepted) return setError('Bạn cần đồng ý với điều khoản sử dụng.')
    if (method === 'phone' && !/^\+?[0-9]{9,15}$/.test(phone.replace(/\s+/g, ''))) return setError('Vui lòng nhập số điện thoại hợp lệ.')
    setBusy(true)
    try {
      const contact = await startRegistration({ method, name, email, phone, password })
      navigate('/verify', { state: { contact, method, from: location.state?.from } })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout variant="register">
    <div className="auth-heading"><span className="eyebrow">BẮT ĐẦU KẾT NỐI</span><h1>Tạo tài khoản</h1><p>Tham gia cộng đồng LiveTube và tìm nội dung dành cho bạn.</p></div>
    <form className="auth-form register-form" onSubmit={submit}>
      <label className="form-field" htmlFor="register-name">Họ và tên<input id="register-name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Tên của bạn" maxLength={60} required /></label>
      <fieldset className="contact-choice"><legend>Phương thức đăng ký</legend><div className="auth-segment">
        <button type="button" className={method === 'email' ? 'selected' : ''} aria-pressed={method === 'email'} onClick={() => setMethod('email')}><Mail size={15} /> Gmail</button>
        <button type="button" className={method === 'phone' ? 'selected' : ''} aria-pressed={method === 'phone'} onClick={() => setMethod('phone')}><Phone size={15} /> Số điện thoại</button>
      </div></fieldset>
      {method === 'email'
        ? <label className="form-field" htmlFor="register-email">Địa chỉ Gmail<input id="register-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@gmail.com" maxLength={254} required /></label>
        : <label className="form-field" htmlFor="register-phone">Số điện thoại<span className="phone-input"><span>🇻🇳 +84</span><input id="register-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel-national" placeholder="912 345 678" required /></span></label>}
      <PasswordField id="register-password" label="Mật khẩu" value={password} onChange={(event) => setPassword(event.target.value)} />
      <PasswordField id="register-confirm" label="Nhập lại mật khẩu" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
      <label className="check-label terms-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /> Tôi đồng ý với <a href="#terms">Điều khoản sử dụng</a> và <a href="#privacy">Chính sách quyền riêng tư</a>.</label>
      {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
      <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Đang tạo tài khoản...' : 'Đăng ký'} <ArrowRight size={17} /></button>
    </form>
    <div className="auth-divider"><span>hoặc</span></div><GoogleButton notify={notify} />
    <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
  </AuthLayout>
}

function maskContact(contact = '') {
  if (contact.includes('@')) {
    const [name, domain] = contact.split('@')
    return `${name.slice(0, 2)}${'•'.repeat(Math.max(2, name.length - 2))}@${domain}`
  }
  return `${contact.slice(0, 4)}${'•'.repeat(Math.max(3, contact.length - 7))}${contact.slice(-3)}`
}

function OtpFields({ value, onChange }) {
  const cells = Array.from({ length: 6 }, (_, index) => index)
  const change = (index, input) => {
    const digit = input.replace(/\D/g, '').slice(-1)
    const next = value.split('')
    next[index] = digit
    onChange(next.join('').slice(0, 6))
    if (digit) document.getElementById(`otp-${index + 1}`)?.focus()
  }
  return <div className="otp-fields" role="group" aria-label="Mã xác thực gồm sáu chữ số">
    {cells.map((index) => <input key={index} id={`otp-${index}`} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} aria-label={`Chữ số ${index + 1}`} maxLength={1} value={value[index] || ''} onChange={(event) => change(index, event.target.value)} onPaste={(event) => {
      if (index !== 0) return
      event.preventDefault()
      const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
      onChange(pasted)
      document.getElementById(`otp-${Math.min(pasted.length, 5)}`)?.focus()
    }} onKeyDown={(event) => { if (event.key === 'Backspace' && !value[index] && index > 0) document.getElementById(`otp-${index - 1}`)?.focus() }} />)}
  </div>
}

export function OtpPage() {
  const { pendingAuth, verifyOtp, notify } = useOpenLive()
  const navigate = useNavigate()
  const location = useLocation()
  const [code, setCode] = useState('')
  const [remaining, setRemaining] = useState(30)
  const [error, setError] = useState('')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const contact = location.state?.contact || pendingAuth?.form?.contact || pendingAuth?.contact
  const method = location.state?.method || pendingAuth?.method || pendingAuth?.form?.method

  useEffect(() => {
    if (!pendingAuth && !verified) navigate('/register', { replace: true })
  }, [navigate, pendingAuth, verified])

  useEffect(() => {
    if (remaining <= 0) return undefined
    const timer = window.setTimeout(() => setRemaining((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [remaining])

  const submit = async (event) => {
    event.preventDefault()
    if (code.length !== 6) return setError('Vui lòng nhập đủ 6 chữ số.')
    setError('')
    setBusy(true)
    try {
      await verifyOtp(code)
      setVerified(true)
      notify('Xác thực thành công. Chào mừng bạn đến với LiveTube!')
      navigate(safeDestination(location.state?.from), { replace: true })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const resend = () => {
    if (busy) return
    setCode('')
    setError('')
    setRemaining(30)
    notify('Đã tạo lại mã mô phỏng. Dùng mã 123456 để tiếp tục.', 'info')
  }

  if (!pendingAuth) return null
  return <AuthLayout variant="otp">
    <Link to="/register" className="auth-back"><ArrowLeft size={16} /> Quay lại đăng ký</Link>
    <div className="otp-icon">{method === 'phone' ? <Phone size={23} /> : <Mail size={23} />}</div>
    <div className="auth-heading"><span className="eyebrow">MỘT BƯỚC CUỐI CÙNG</span><h1>Xác thực tài khoản</h1><p>Nhập mã 6 chữ số để xác thực {method === 'phone' ? 'số điện thoại' : 'Gmail'} <strong>{maskContact(contact)}</strong>.</p></div>
    <div className="prototype-notice"><ShieldCheck size={16} /><span>Chế độ mô phỏng frontend — không gửi OTP thật. Mã thử nghiệm: <strong>123456</strong>.</span></div>
    <form className="auth-form" onSubmit={submit}>
      <OtpFields value={code} onChange={setCode} />
      {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
      <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Đang xác thực...' : 'Xác nhận'} <ArrowRight size={17} /></button>
    </form>
    <p className="resend-code">{remaining > 0 ? <>Gửi lại mã sau <strong>00:{String(remaining).padStart(2, '0')}</strong></> : <>Chưa nhận được mã? <button type="button" disabled={busy} onClick={resend}>Gửi lại mã</button></>}</p>
  </AuthLayout>
}

export function ForgotPasswordPage() {
  const { startPasswordReset } = useOpenLive()
  const navigate = useNavigate()
  const location = useLocation()
  const [contact, setContact] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const target = startPasswordReset(contact)
      navigate('/reset-password', { state: { contact: target, from: location.state?.from } })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return <AuthLayout variant="small">
    <Link to="/login" className="auth-back"><ArrowLeft size={16} /> Quay lại đăng nhập</Link>
    <div className="otp-icon"><KeyRound size={23} /></div>
    <div className="auth-heading"><span className="eyebrow">KHÔI PHỤC TÀI KHOẢN</span><h1>Quên mật khẩu?</h1><p>Nhập Gmail hoặc số điện thoại đã đăng ký để đặt lại mật khẩu.</p></div>
    <form className="auth-form" onSubmit={submit}>
      <label className="form-field" htmlFor="recovery-contact">Gmail hoặc số điện thoại<input id="recovery-contact" value={contact} onChange={(event) => setContact(event.target.value)} required placeholder="you@example.com hoặc +84..." /></label>
      {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
      <button className="button button-primary button-wide" type="submit" disabled={busy}>Gửi mã xác thực <ArrowRight size={17} /></button>
    </form>
    <p className="prototype-notice"><ShieldCheck size={16} /> Bản mô phỏng không gửi tin nhắn thật. Dùng mã 123456 ở bước kế tiếp.</p>
  </AuthLayout>
}

export function ResetPasswordPage() {
  const { pendingAuth, verifyOtp, notify } = useOpenLive()
  const navigate = useNavigate()
  const location = useLocation()
  const [completed, setCompleted] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (pendingAuth?.kind !== 'reset' && !completed) navigate('/forgot-password', { replace: true })
  }, [completed, navigate, pendingAuth])
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (password !== confirm) return setError('Mật khẩu xác nhận không khớp.')
    setBusy(true)
    try {
      await verifyOtp(code, password)
      setCompleted(true)
      notify('Mật khẩu đã được cập nhật.')
      navigate('/login', { replace: true, state: { from: location.state?.from } })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  if (pendingAuth?.kind !== 'reset') return null
  return <AuthLayout variant="small">
    <Link to="/login" className="auth-back"><ArrowLeft size={16} /> Quay lại đăng nhập</Link>
    <div className="otp-icon"><KeyRound size={23} /></div>
    <div className="auth-heading"><span className="eyebrow">ĐẶT LẠI MẬT KHẨU</span><h1>Tạo mật khẩu mới</h1><p>Nhập mã xác thực và mật khẩu mới của bạn.</p></div>
    <div className="prototype-notice"><ShieldCheck size={16} /> Mã mô phỏng: <strong>123456</strong>. Mã OTP thật cần backend/dịch vụ xác thực.</div>
    <form className="auth-form" onSubmit={submit}>
      <OtpFields value={code} onChange={setCode} />
      <PasswordField id="new-password" label="Mật khẩu mới" value={password} onChange={(event) => setPassword(event.target.value)} />
      <PasswordField id="confirm-new-password" label="Nhập lại mật khẩu mới" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
      {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
      <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'} <ArrowRight size={17} /></button>
    </form>
  </AuthLayout>
}

export function ProfilePage() {
  const { user, data, updateProfile, logout, notify } = useOpenLive()
  const [name, setName] = useState(user.name || '')
  const [avatar, setAvatar] = useState(user.avatar || '')
  const [error, setError] = useState('')
  const account = data.accounts.find((item) => item.contact === user.email)
  const contactLabel = account?.phone ? 'Số điện thoại đã xác thực' : 'Gmail đã xác thực'
  const readAvatar = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 1024 * 1024) {
      setError('Chọn tệp hình ảnh có dung lượng tối đa 1 MB.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setAvatar(String(reader.result))
      setError('')
    }
    reader.onerror = () => setError('Không đọc được ảnh đại diện đã chọn.')
    reader.readAsDataURL(file)
  }
  const save = (event) => {
    event.preventDefault()
    setError('')
    try {
      updateProfile(name, avatar)
      notify('Hồ sơ cá nhân đã được cập nhật.')
    } catch (failure) {
      setError(failure.message)
    }
  }
  return <div className="page-wrap profile-page">
    <div className="page-title-row"><div><span className="eyebrow">TÀI KHOẢN CỦA BẠN</span><h1>Hồ sơ cá nhân</h1><p>Quản lý thông tin và tùy chọn tài khoản LiveTube.</p></div></div>
    <section className="profile-card">
      <div className="profile-cover"><span className="profile-avatar">{avatar ? <img src={avatar} alt="Ảnh đại diện" /> : name.slice(0, 1).toUpperCase() || <UserRound size={30} />}</span></div>
      <div className="profile-body"><div className="profile-summary"><div><h2>{user.name || 'Người dùng LiveTube'}</h2><p>{user.role === 'moderator' ? 'Tài khoản kiểm duyệt mô phỏng' : 'Thành viên LiveTube'}</p></div><span className="verified-account"><Check size={14} /> Đã xác thực</span></div>
        <form className="profile-form" onSubmit={save}>
          <label className="form-field" htmlFor="profile-name">Tên hiển thị<input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required /></label>
          <label className="form-field" htmlFor="profile-contact">{contactLabel}<input id="profile-contact" value={user.email} disabled readOnly /></label>
          <label className="avatar-upload"><ImagePlus size={16} /> Cập nhật ảnh đại diện<input type="file" accept="image/*" onChange={readAvatar} /></label>
          {error && <p className="form-error" role="alert"><X size={15} />{error}</p>}
          <div className="profile-actions"><button className="button button-primary" type="submit">Lưu thay đổi</button><Link className="button button-secondary" to="/forgot-password">Đổi mật khẩu</Link><button className="button button-quiet" type="button" onClick={() => { logout(); notify('Bạn đã đăng xuất.'); }}>Đăng xuất</button></div>
        </form>
      </div>
    </section>
    <p className="prototype-note"><ShieldCheck size={15} /> Hồ sơ được lưu cục bộ trong trình duyệt ở bản mô phỏng, chưa đồng bộ với máy chủ.</p>
  </div>
}
