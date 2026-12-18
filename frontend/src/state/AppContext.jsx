// State toàn ứng dụng: phiên đăng nhập, dữ liệu live, bình luận, tương tác và thao tác người dùng.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppContext } from './context'
import { initialComments, streams } from '../data'
import { classifyIncomingComment, createDefaultModerationSettings } from './commentModeration'
import { createInitialEngagement, updateReaction } from './engagement'
import {
  connectToDemoApi, mapDemoComment, mapDemoStatus, postDemoAction,
} from './demoApi'
import {
  blockPhpCommentAuthor, connectToPhpApi, createPhpLive, endPhpLive, mapPhpCommentToDemo, retryPhpCommentClassification,
  savePhpClassifierSettings, savePhpCommentEvaluation, setPhpCommentStatus, submitPhpComment,
  unblockPhpCommentAuthor,
} from './phpApi'

const APP_KEY = 'openlive.prototype.data.v1'
const SESSION_KEY = 'openlive.prototype.session.v1'
const DEMO_OTP = '123456'
const PHP_API_MODE = import.meta.env.VITE_LIVETUBE_BACKEND === 'php'
const encoder = new TextEncoder()

function normalizeContact(value, method = 'auto') {
  const raw = value.trim().replace(/\s+/g, '')
  if (method === 'email' || (method === 'auto' && raw.includes('@'))) return raw.toLocaleLowerCase('en-US')
  const digits = raw.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return digits
  if (digits.startsWith('84')) return `+${digits}`
  if (digits.startsWith('0')) return `+84${digits.slice(1)}`
  return `+84${digits}`
}

function readData() {
  try {
    const saved = JSON.parse(localStorage.getItem(APP_KEY) || 'null')
    const customStreams = Array.isArray(saved?.customStreams)
      ? saved.customStreams.filter((stream) => stream && typeof stream.id === 'string')
      : []
    const allStreams = [...streams, ...customStreams]
    const defaultEngagement = createInitialEngagement(allStreams)
    const savedEngagement = saved?.engagement && typeof saved.engagement === 'object' && !Array.isArray(saved.engagement)
      ? saved.engagement
      : {}
    const engagement = Object.fromEntries(allStreams.map((stream) => {
      const defaults = defaultEngagement[stream.id]
      const value = savedEngagement[stream.id] && typeof savedEngagement[stream.id] === 'object'
        ? savedEngagement[stream.id]
        : {}
      const reactions = value.reactions && typeof value.reactions === 'object' && !Array.isArray(value.reactions)
        ? Object.fromEntries(Object.entries(value.reactions).filter(([, reaction]) => reaction === 'like' || reaction === 'dislike'))
        : {}
      return [stream.id, {
        ...defaults,
        likes: Number.isSafeInteger(value.likes) && value.likes >= 0 ? value.likes : defaults.likes,
        dislikes: Number.isSafeInteger(value.dislikes) && value.dislikes >= 0 ? value.dislikes : defaults.dislikes,
        reactions,
        pinnedCommentId: typeof value.pinnedCommentId === 'string' ? value.pinnedCommentId : null,
      }]
    }))
    const comments = Array.isArray(saved?.comments)
      ? saved.comments.map((comment) => comment.id === 'c4' && comment.content === 'Cho mình xin tên cây đàn với ạ'
        ? { ...comment, status: 'published', flag: null, reason: '' }
        : comment)
      : initialComments
    return {
      accounts: Array.isArray(saved?.accounts) ? saved.accounts : [],
      comments,
      engagement,
      follows: Array.isArray(saved?.follows) ? saved.follows : [],
      notifications: Array.isArray(saved?.notifications) ? saved.notifications : [],
      moderationSettings: saved?.moderationSettings || createDefaultModerationSettings(),
      moderationReasons: saved?.moderationReasons && typeof saved.moderationReasons === 'object'
        ? saved.moderationReasons
        : {},
      customStreams,
    }
  } catch (error) {
    console.error('Không đọc được dữ liệu OpenLive mô phỏng:', error)
    return {
      accounts: [],
      comments: initialComments,
      engagement: createInitialEngagement(streams),
      follows: [],
      notifications: [],
      moderationSettings: createDefaultModerationSettings(),
      moderationReasons: {},
      customStreams: [],
    }
  }
}

function readSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY) || 'null')
    return saved && typeof saved.email === 'string' ? saved : null
  } catch (error) {
    console.error('Không đọc được phiên OpenLive mô phỏng:', error)
    return null
  }
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) throw new Error('Bảo mật trình duyệt không khả dụng. Hãy chạy frontend trên localhost hoặc HTTPS.')
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const result = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: encoder.encode(salt),
    iterations: 100000,
    hash: 'SHA-256',
  }, key, 256)
  return Array.from(new Uint8Array(result), (value) => value.toString(16).padStart(2, '0')).join('')
}

function persist(data) {
  try {
    localStorage.setItem(APP_KEY, JSON.stringify(data))
  } catch (error) {
    console.error('Không lưu được dữ liệu OpenLive mô phỏng:', error)
    throw new Error('Trình duyệt không cho phép lưu dữ liệu mẫu.')
  }
}

function createSalt() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Bộ sinh số ngẫu nhiên an toàn không khả dụng.')
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, '0')).join('')
}

export function AppProvider({ children }) {
  const [data, setData] = useState(readData)
  const dataRef = useRef(data)
  const [user, setUser] = useState(readSession)
  const [toast, setToast] = useState(null)
  const [pendingAuth, setPendingAuth] = useState(null)
  const [demoApiState, setDemoApiState] = useState(null)
  const [demoApiStatus, setDemoApiStatus] = useState('loading')
  const [demoApiError, setDemoApiError] = useState('')
  const [demoApiAttempt, setDemoApiAttempt] = useState(0)

  const updateData = useCallback((updater) => {
    const next = updater(dataRef.current)
    persist(next)
    dataRef.current = next
    setData(next)
  }, [])

  const notify = useCallback((message, tone = 'success') => {
    const id = Date.now()
    setToast({ message, tone, id })
    window.setTimeout(() => setToast((current) => current?.id === id ? null : current), 4200)
  }, [])

  const applyDemoState = useCallback((nextState) => {
    setDemoApiState((current) => !current || !Number.isInteger(current.version) || nextState.version >= current.version
      ? nextState
      : current)
  }, [])

  const phpModerator = PHP_API_MODE && user?.role === 'moderator'

  useEffect(() => {
    const callbacks = {
      onState: applyDemoState,
      onStatus: (status, error) => {
        setDemoApiStatus(status)
        setDemoApiError(error || '')
      },
      onError: (error) => setDemoApiError(error.message || 'Không thể kết nối máy chủ LiveTube.'),
    }
    return PHP_API_MODE
      ? connectToPhpApi({ ...callbacks, moderator: phpModerator })
      : connectToDemoApi(callbacks)
  }, [applyDemoState, demoApiAttempt, phpModerator])

  const retryDemoApi = useCallback(() => {
    setDemoApiStatus('loading')
    setDemoApiError('')
    setDemoApiAttempt((attempt) => attempt + 1)
  }, [])

  const sendDemoAction = useCallback(async (action) => {
    if (demoApiStatus !== 'connected' || !demoApiState) {
      throw new Error(demoApiError || 'Đang kết nối máy chủ LiveTube. Hãy thử lại sau.')
    }
    const nextState = await postDemoAction(action)
    applyDemoState(nextState)
    return nextState
  }, [applyDemoState, demoApiError, demoApiState, demoApiStatus])

  const startRegistration = useCallback(async (form) => {
    const contact = normalizeContact(form.method === 'phone' ? form.phone : form.email, form.method)
    if (data.accounts.some((account) => account.contact === contact)) throw new Error('Thông tin này đã được đăng ký.')
    setPendingAuth({ kind: 'register', form: { ...form, contact, salt: createSalt() } })
    return contact
  }, [data.accounts])

  const startPasswordReset = useCallback((contact) => {
    const normalized = normalizeContact(contact)
    const account = data.accounts.find((item) => item.contact === normalized)
    if (!account) throw new Error('Không tìm thấy tài khoản với thông tin này.')
    setPendingAuth({ kind: 'reset', contact: account.contact, method: account.phone ? 'phone' : 'email' })
    return account.contact
  }, [data.accounts])

  const verifyOtp = useCallback(async (code, newPassword = '') => {
    if (!pendingAuth) throw new Error('Không có yêu cầu xác thực đang chờ.')
    if (code !== DEMO_OTP) throw new Error('Mã xác thực không đúng hoặc đã hết hạn.')
    if (pendingAuth.kind === 'register') {
      const { form } = pendingAuth
      const passwordHash = await hashPassword(form.password, form.salt)
      const account = {
        email: form.method === 'email' ? form.contact : '',
        phone: form.method === 'phone' ? form.contact : '',
        contact: form.contact,
        name: form.name.trim(),
        salt: form.salt,
        passwordHash,
        verified: true,
        role: 'viewer',
      }
      updateData((current) => ({ ...current, accounts: [...current.accounts, account] }))
      const session = { email: account.contact, name: account.name, role: account.role }
      localStorage.removeItem(SESSION_KEY)
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
      setUser(session)
      setPendingAuth(null)
      return
    }
    if (pendingAuth.kind === 'reset') {
      if (newPassword.length < 8) throw new Error('Mật khẩu mới cần ít nhất 8 ký tự.')
      const salt = createSalt()
      const passwordHash = await hashPassword(newPassword, salt)
      updateData((current) => ({
        ...current,
        accounts: current.accounts.map((account) => account.contact === pendingAuth.contact
          ? { ...account, salt, passwordHash }
          : account),
      }))
      setPendingAuth(null)
    }
  }, [pendingAuth, updateData])

  const login = useCallback(async (contact, password, remember = false) => {
    const normalized = normalizeContact(contact)
    const account = data.accounts.find((item) => item.contact === normalized)
    if (!account || !account.verified || await hashPassword(password, account.salt) !== account.passwordHash) {
      throw new Error('Thông tin đăng nhập không chính xác.')
    }
    const session = { email: account.contact, name: account.name, role: account.role }
    const storage = remember ? localStorage : sessionStorage
    ;(remember ? sessionStorage : localStorage).removeItem(SESSION_KEY)
    storage.setItem(SESSION_KEY, JSON.stringify(session))
    setUser(session)
  }, [data.accounts])

  const loginModeratorDemo = useCallback(() => {
    const session = { email: 'moderator@openlive.test', name: 'Kiểm duyệt viên', role: 'moderator' }
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    setUser(session)
  }, [])

  const logout = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(SESSION_KEY)
    setUser(null)
  }, [])

  const updateProfile = useCallback((name, avatar = user?.avatar || '') => {
    const nextName = name.trim()
    if (!nextName) throw new Error('Tên hiển thị không được để trống.')
    updateData((current) => ({
      ...current,
      accounts: current.accounts.map((account) => account.contact === user?.email
        ? { ...account, name: nextName, avatar }
        : account),
    }))
    const session = { ...user, name: nextName, avatar }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    if (localStorage.getItem(SESSION_KEY)) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    setUser(session)
  }, [updateData, user])

  const addComment = useCallback(async (streamId, content) => {
    if (!user) throw new Error('Vui lòng đăng nhập để bình luận.')
    const trimmed = content.trim()
    if (!trimmed) throw new Error('Bình luận không được để trống.')
    if (streamId === '1' && PHP_API_MODE) {
      const postId = demoApiState?.stream.postId
      if (!postId) throw new Error(demoApiError || 'Chưa tải được bài mẫu từ PHP API.')
      const savedComment = await submitPhpComment(postId, user.email, trimmed)
      const demoComment = mapPhpCommentToDemo(savedComment)
      setDemoApiState((current) => current ? {
        ...current,
        version: current.version,
        comments: [...current.comments.filter((item) => item.id !== demoComment.id), demoComment],
      } : current)
      const comment = mapDemoComment(demoComment, data.accounts, data.moderationReasons)
      if (comment.status !== 'published') {
        updateData((current) => ({
          ...current,
          comments: [...current.comments.filter((item) => item.id !== comment.id), comment],
        }))
      }
      return comment
    }
    if (PHP_API_MODE) {
      const savedComment = await submitPhpComment(streamId, user.email, trimmed)
      const demoComment = mapPhpCommentToDemo(savedComment)
      setDemoApiState((current) => current ? {
        ...current,
        comments: [...current.comments.filter((item) => String(item.id) !== String(demoComment.id)), demoComment],
      } : current)
      return mapDemoComment(demoComment, data.accounts, data.moderationReasons)
    }
    if (streamId === '1') {
      const commentId = `c-${crypto.randomUUID()}`
      const state = await sendDemoAction({
        type: 'addComment',
        comment: {
          id: commentId,
          name: user.email,
          text: trimmed,
          role: 'viewer',
          ts: Date.now(),
          color: '#6974d8',
        },
      })
      const savedComment = state.comments.find((item) => item.id === commentId)
      if (!savedComment) throw new Error('Máy chủ chưa trả lại bình luận vừa gửi.')
      return mapDemoComment(savedComment, data.accounts, data.moderationReasons)
    }

    const moderation = classifyIncomingComment(trimmed, {
      author: user.email,
      authorName: user.name,
      comments: data.comments,
      settings: demoApiState?.settings || data.moderationSettings,
    })
    const comment = {
      id: `c-${crypto.randomUUID()}`,
      streamId,
      content: moderation.content || trimmed,
      status: moderation.status,
      flag: moderation.flag,
      reason: moderation.reason,
      author: user.email,
      authorName: user.name,
      createdAt: Date.now(),
    }
    updateData((current) => {
      const nextSettings = moderation.banAuthor
        ? {
          ...current.moderationSettings,
          banned: current.moderationSettings.banned.some((entry) => (typeof entry === 'string' ? entry : entry.name) === moderation.banAuthor)
            ? current.moderationSettings.banned
            : [...current.moderationSettings.banned, { name: moderation.banAuthor, at: Date.now() }],
        }
        : current.moderationSettings
      return {
        ...current,
        moderationSettings: nextSettings,
        comments: [...current.comments, comment],
      }
    })
    return comment
  }, [data.accounts, data.comments, data.moderationReasons, data.moderationSettings, demoApiError, demoApiState, sendDemoAction, updateData, user])

  const moderateComment = useCallback(async (id, status, reason) => {
    const comment = data.comments.find((item) => item.id === id)
      || (demoApiState?.comments.some((item) => item.id === id)
        ? mapDemoComment(demoApiState.comments.find((item) => item.id === id), data.accounts, data.moderationReasons)
        : null)
    if (!comment) throw new Error('Không tìm thấy bình luận.')
    if (!['pending', 'published', 'hidden'].includes(status)) throw new Error('Trạng thái kiểm duyệt không hợp lệ.')
    const allowedTransitions = {
      pending: ['published', 'hidden'],
      published: ['hidden'],
      hidden: ['pending', 'published'],
    }
    if (!allowedTransitions[comment.status]?.includes(status)) throw new Error('Không thể chuyển bình luận từ trạng thái hiện tại.')
    if (comment.streamId === '1' && PHP_API_MODE) {
      if (user?.role !== 'moderator') throw new Error('Chỉ moderator mới có thể duyệt bình luận.')
      if (status === 'pending') throw new Error('PHP API chỉ hỗ trợ cho đăng hoặc ẩn bình luận.')
      const savedComment = await setPhpCommentStatus(id, status, reason.trim())
      const demoComment = mapPhpCommentToDemo(savedComment)
      setDemoApiState((current) => current ? {
        ...current,
        version: current.version,
        comments: [...current.comments.filter((item) => item.id !== demoComment.id), demoComment],
      } : current)
      updateData((current) => ({
        ...current,
        moderationReasons: { ...current.moderationReasons, [id]: reason.trim() },
      }))
      notify(status === 'published' ? 'Bình luận đã được cho đăng.' : 'Bình luận đã được ẩn.')
      return
    }
    if (comment.streamId === '1') {
      await sendDemoAction({ type: 'setStatus', id, status: mapDemoStatus(status), reason: reason.trim() })
      updateData((current) => ({
        ...current,
        moderationReasons: { ...current.moderationReasons, [id]: reason.trim() },
      }))
      notify(status === 'published' ? 'Bình luận đã được cho đăng.' : status === 'hidden' ? 'Bình luận đã được ẩn.' : 'Bình luận đã trở lại hàng chờ.')
      return
    }
    updateData((current) => ({
      ...current,
      comments: current.comments.map((item) => item.id === id
        ? { ...item, status, reason: reason.trim(), updatedAt: Date.now() }
        : item),
      engagement: status === 'hidden' && current.engagement[comment.streamId]?.pinnedCommentId === id
        ? {
          ...current.engagement,
          [comment.streamId]: { ...current.engagement[comment.streamId], pinnedCommentId: null },
        }
        : current.engagement,
      notifications: [...current.notifications, {
        id: `n-${crypto.randomUUID()}`,
        recipient: comment.author,
        streamId: comment.streamId,
        message: status === 'published' ? 'Bình luận của bạn đã được duyệt và hiển thị.' : status === 'hidden' ? 'Bình luận của bạn đã bị ẩn sau khi kiểm duyệt.' : 'Bình luận của bạn đã trở lại hàng chờ.',
        createdAt: Date.now(),
        read: false,
      }],
    }))
    notify(status === 'published' ? 'Bình luận đã được cho đăng.' : status === 'hidden' ? 'Bình luận đã được ẩn.' : 'Bình luận đã trở lại hàng chờ.')
  }, [data.accounts, data.comments, data.moderationReasons, demoApiState, notify, sendDemoAction, updateData, user])

  const retryCommentClassification = useCallback(async (id) => {
    if (!PHP_API_MODE) throw new Error('Thử phân loại lại chỉ dùng được với PHP API.')
    if (user?.role !== 'moderator') throw new Error('Chỉ moderator mới có thể thử phân loại lại.')
    const savedComment = await retryPhpCommentClassification(id)
    const demoComment = mapPhpCommentToDemo(savedComment)
    setDemoApiState((current) => current ? {
      ...current,
      version: current.version,
      comments: [...current.comments.filter((item) => item.id !== demoComment.id), demoComment],
    } : current)
    const comment = mapDemoComment(demoComment, data.accounts, data.moderationReasons)
    notify(comment.classifierError
      ? 'Dịch vụ phân loại chưa phản hồi; bình luận vẫn đang chờ duyệt.'
      : comment.status === 'published'
        ? 'Phân loại hoàn tất; bình luận đã được đăng.'
        : 'Phân loại hoàn tất; bình luận vẫn đang chờ duyệt.')
    return comment
  }, [data.accounts, data.moderationReasons, notify, user])

  const saveCommentEvaluation = useCallback(async (id, evaluation) => {
    if (!PHP_API_MODE || user?.role !== 'moderator') {
      throw new Error('Chỉ moderator đã xác thực trên PHP API mới có thể gán nhãn dữ liệu chuẩn.')
    }
    if (demoApiStatus !== 'connected') {
      throw new Error(demoApiError || 'Kết nối PHP API trước khi lưu nhãn dữ liệu chuẩn.')
    }
    return savePhpCommentEvaluation(id, evaluation)
  }, [demoApiError, demoApiStatus, user])

  const toggleReaction = useCallback(async (streamId, reaction) => {
    if (!user) throw new Error('Vui lòng đăng nhập để tương tác.')
    if (PHP_API_MODE) {
      updateData((current) => ({
        ...current,
        engagement: {
          ...current.engagement,
          [streamId]: updateReaction(current.engagement[streamId], user.email, reaction),
        },
      }))
      return
    }
    if (streamId === '1' && !demoApiState) throw new Error(demoApiError || 'Chưa kết nối máy chủ LiveTube.')
    const storedReaction = data.engagement[streamId]?.reactions[user.email] || null
    const apiLikedBefore = streamId === '1' && Boolean(demoApiState?.stream.viewerLiked)
    const previous = streamId === '1' && demoApiState
      ? apiLikedBefore ? 'like' : storedReaction === 'dislike' ? 'dislike' : null
      : storedReaction
    const next = previous === reaction ? null : reaction
    let nextDemoState = demoApiState
    if (streamId === '1' && (previous === 'like' || next === 'like')) {
      nextDemoState = await sendDemoAction({ type: 'toggleLike' })
    }
    updateData((current) => {
      const engagement = current.engagement[streamId]
      if (!engagement) throw new Error('Không tìm thấy livestream.')
      if (streamId === '1' && nextDemoState) {
        const reactions = { ...engagement.reactions }
        if (next) reactions[user.email] = next
        else delete reactions[user.email]
        const dislikes = engagement.dislikes
          - Number(apiLikedBefore && storedReaction === 'dislike')
          + Number(next === 'dislike')
          - Number(previous === 'dislike')
        return {
          ...current,
          engagement: {
            ...current.engagement,
            [streamId]: {
              ...engagement,
              likes: nextDemoState.stream.likes,
              dislikes: Math.max(0, dislikes),
              reactions,
            },
          },
        }
      }
      return {
        ...current,
        engagement: {
          ...current.engagement,
          [streamId]: updateReaction(engagement, user.email, reaction),
        },
      }
    })
  }, [data.engagement, demoApiError, demoApiState, sendDemoAction, updateData, user])

  const togglePinComment = useCallback(async (streamId, commentId) => {
    if (user?.role !== 'moderator') throw new Error('Chỉ moderator mới có thể ghim bình luận.')
    const remoteComment = demoApiState?.comments.find((item) => item.id === commentId)
    const comment = data.comments.find((item) => item.id === commentId && item.streamId === streamId)
      || (remoteComment ? mapDemoComment(remoteComment, data.accounts, data.moderationReasons) : null)
    if (!comment) throw new Error('Không tìm thấy bình luận.')
    if (comment.status !== 'published') throw new Error('Chỉ có thể ghim bình luận đã đăng.')
    if (streamId === '1' && !PHP_API_MODE) {
      if (!remoteComment) throw new Error('Không tìm thấy bình luận trên máy chủ LiveTube.')
      const state = await sendDemoAction({ type: 'togglePin', id: commentId })
      return state.stream.pinnedId === commentId
    }
    const isPinned = data.engagement[streamId]?.pinnedCommentId === commentId
    updateData((current) => ({
      ...current,
      engagement: {
        ...current.engagement,
        [streamId]: {
          ...current.engagement[streamId],
          pinnedCommentId: isPinned ? null : commentId,
        },
      },
    }))
    return !isPinned
  }, [data.accounts, data.comments, data.engagement, data.moderationReasons, demoApiState, sendDemoAction, updateData, user])

  const toggleFollow = useCallback(async (streamer, streamId) => {
    if (streamId === '1' && !PHP_API_MODE) {
      const state = await sendDemoAction({ type: 'toggleSubscribe' })
      return state.stream.subscribed
    }
    updateData((current) => ({
      ...current,
      follows: current.follows.includes(streamer)
        ? current.follows.filter((item) => item !== streamer)
        : [...current.follows, streamer],
    }))
    return !data.follows.includes(streamer)
  }, [data.follows, sendDemoAction, updateData])

  const createLive = useCallback(async ({ title, description, category }) => {
    if (!user) throw new Error('Vui lòng đăng nhập để tạo livestream.')
    const cleanTitle = String(title || '').trim()
    const cleanDescription = String(description || '').trim()
    if (!cleanTitle) throw new Error('Vui lòng nhập tiêu đề livestream.')
    if (!cleanDescription) throw new Error('Vui lòng nhập mô tả livestream.')
    const account = data.accounts.find((item) => item.contact === user.email)
    const ownerName = account?.name || user.name || user.email
    if (PHP_API_MODE) {
      const post = await createPhpLive({
        title: cleanTitle,
        description: cleanDescription,
        ownerName,
        ownerId: user.email,
      })
      notify('Đã tạo livestream. Những người khác dùng cùng PHP API sẽ thấy trong danh sách.')
      const liveId = demoApiState?.stream ? `php-${String(post.id)}` : '1'
      setDemoApiState((current) => current ? {
        ...current,
        stream: current.stream ? current.stream : {
          id: '1',
          title: String(post.title || cleanTitle),
          description: String(post.body || cleanDescription),
          startedAt: Date.now(),
          viewers: 0,
          likes: 0,
          viewerLiked: false,
          subscribed: false,
          pinnedId: null,
          streamer: ownerName,
          handle: `@${ownerName.toLocaleLowerCase('vi').replace(/[^a-z0-9]+/gi, '').slice(0, 24) || 'streamer'}`,
          category: String(category || 'Giải trí'),
          avatar: ownerName.slice(0, 1).toUpperCase(),
          color: 'violet',
          art: '◉',
          started: 'Đang phát trực tiếp',
          postId: String(post.id),
          owner: user.email,
        },
        lives: current.stream
          ? [...(current.lives || []).filter((item) => item.postId !== String(post.id)), {
            id: `php-${String(post.id)}`,
            title: String(post.title || cleanTitle),
            description: String(post.body || cleanDescription),
            streamer: ownerName,
            handle: `@${ownerName.toLocaleLowerCase('vi').replace(/[^a-z0-9]+/gi, '').slice(0, 24) || 'streamer'}`,
            category: String(category || 'Giải trí'),
            viewers: 0,
            avatar: ownerName.slice(0, 1).toUpperCase(),
            color: 'violet',
            art: '◉',
            started: 'Đang phát trực tiếp',
            featured: false,
            owner: user.email,
            postId: String(post.id),
          }]
          : (current.lives || []).filter((item) => item.postId !== String(post.id)),
      } : current)
      return {
        id: liveId,
        title: String(post.title || cleanTitle),
        description: String(post.body || cleanDescription),
        streamer: ownerName,
        handle: `@${ownerName.toLocaleLowerCase('vi').replace(/[^a-z0-9]+/gi, '').slice(0, 24) || 'streamer'}`,
        category: String(category || 'Giải trí'),
        viewers: 0,
        avatar: ownerName.slice(0, 1).toUpperCase(),
        color: 'violet',
        art: '◉',
        started: 'Đang phát trực tiếp',
        featured: false,
        owner: user.email,
        createdAt: Date.now(),
      }
    }
    const id = `live-${crypto.randomUUID()}`
    const stream = {
      id,
      title: cleanTitle,
      description: cleanDescription,
      streamer: ownerName,
      handle: `@${ownerName.toLocaleLowerCase('vi').replace(/[^a-z0-9]+/gi, '').slice(0, 24) || 'streamer'}`,
      category: String(category || 'Giải trí'),
      viewers: 0,
      avatar: ownerName.slice(0, 1).toUpperCase(),
      color: 'violet',
      art: '◉',
      started: 'Đang phát trực tiếp',
      featured: false,
      owner: user.email,
      createdAt: Date.now(),
    }
    updateData((current) => ({
      ...current,
      customStreams: [...(current.customStreams || []), stream],
      engagement: {
        ...current.engagement,
        [id]: { likes: 0, dislikes: 0, reactions: {}, pinnedCommentId: null },
      },
    }))
    notify('Đã tạo livestream. Những người khác có thể xem trong danh sách đang phát.')
    return stream
  }, [data.accounts, demoApiState, notify, setDemoApiState, updateData, user])

  const endLive = useCallback(async (streamId) => {
    if (!user) throw new Error('Vui lòng đăng nhập.')
    const stream = [
      ...(data.customStreams || []),
      ...(demoApiState?.lives || []),
      ...data.streams,
    ].find((item) => item.id === streamId)
    if (!stream) throw new Error('Không tìm thấy livestream.')
    if (stream.owner && stream.owner !== user.email) {
      throw new Error('Chỉ chủ livestream mới có thể kết thúc.')
    }
    if (PHP_API_MODE) {
      await endPhpLive(streamId, user.email)
      setDemoApiState((current) => current ? {
        ...current,
        lives: (current.lives || []).filter((item) => item.id !== streamId),
      } : current)
      notify('Livestream đã kết thúc và không còn xuất hiện trong danh sách.')
      return
    }
    updateData((current) => ({
      ...current,
      customStreams: (current.customStreams || []).filter((item) => item.id !== streamId),
      comments: current.comments.filter((item) => item.streamId !== streamId),
    }))
    notify('Livestream đã kết thúc và không còn xuất hiện trong danh sách.')
  }, [data.customStreams, data.streams, demoApiState, notify, updateData, user])

  const saveModerationSettings = useCallback(async (settings) => {
    let nextSettings = settings
    if (PHP_API_MODE) {
      if (user?.role !== 'moderator') {
        updateData((current) => ({ ...current, moderationSettings: nextSettings }))
        return
      }
      if (demoApiStatus !== 'connected') throw new Error(demoApiError || 'Kết nối PHP API trước khi lưu cấu hình AI.')
      const ai = await savePhpClassifierSettings(settings.ai)
      nextSettings = { ...settings, ai }
      setDemoApiState((current) => current
        ? { ...current, settings: { ...current.settings, ai } }
        : current)
    } else if (demoApiState) {
      await sendDemoAction({ type: 'saveSettings', settings })
    }
    updateData((current) => ({ ...current, moderationSettings: nextSettings }))
  }, [demoApiError, demoApiState, demoApiStatus, sendDemoAction, updateData, user])

  const blockCommentAuthor = useCallback(async (author) => {
    if (!author) throw new Error('Không xác định được người gửi.')
    if (user?.role !== 'moderator' && !data.customStreams?.some((stream) => stream.owner === user?.email)) {
      throw new Error('Chỉ chủ livestream hoặc moderator mới có thể chặn người gửi.')
    }
    const entry = data.moderationSettings.banned.find((item) => (typeof item === 'string' ? item : item.name) === author)
    if (entry) return
    const settings = {
      ...data.moderationSettings,
      banned: [...data.moderationSettings.banned, { name: author, at: Date.now() }],
    }
    if (PHP_API_MODE) {
      await blockPhpCommentAuthor(author, 'Người gửi đã bị người kiểm duyệt chặn.')
      updateData((current) => ({
        ...current,
        moderationSettings: settings,
        comments: current.comments.map((item) => item.author === author
          ? { ...item, status: 'hidden', reason: 'Người gửi đã bị chặn.' }
          : item),
      }))
      notify('Đã chặn người gửi và ẩn bình luận của họ.')
      return
    }
    if (demoApiState && !PHP_API_MODE) {
      await sendDemoAction({ type: 'ban', name: author })
      updateData((current) => ({
        ...current,
        moderationSettings: settings,
        comments: current.comments.map((item) => item.author === author
          ? { ...item, status: 'hidden', reason: 'Người gửi đã bị chặn.' }
          : item),
      }))
    } else {
      updateData((current) => ({
        ...current,
        moderationSettings: settings,
        comments: current.comments.map((item) => item.author === author
          ? { ...item, status: 'hidden', reason: 'Người gửi đã bị chặn.' }
          : item),
      }))
    }
    notify('Đã chặn người gửi và ẩn bình luận của họ.')
  }, [data.customStreams, data.moderationSettings, demoApiState, notify, sendDemoAction, updateData, user])

  const unblockCommentAuthor = useCallback(async (author) => {
    if (user?.role !== 'moderator' && !data.customStreams?.some((stream) => stream.owner === user?.email)) {
      throw new Error('Chỉ chủ livestream hoặc moderator mới có thể bỏ chặn người gửi.')
    }
    const settings = {
      ...data.moderationSettings,
      banned: data.moderationSettings.banned.filter((entry) => (typeof entry === 'string' ? entry : entry.name) !== author),
    }
    if (PHP_API_MODE) {
      await unblockPhpCommentAuthor(author)
      updateData((current) => ({ ...current, moderationSettings: settings }))
      notify('Đã bỏ chặn người gửi.')
      return
    }
    if (demoApiState && !PHP_API_MODE) {
      await sendDemoAction({ type: 'unban', name: author })
      updateData((current) => ({ ...current, moderationSettings: settings }))
    } else {
      updateData((current) => ({ ...current, moderationSettings: settings }))
    }
    notify('Đã bỏ chặn người gửi.')
  }, [data.customStreams, data.moderationSettings, demoApiState, notify, sendDemoAction, updateData, user])

  const markNotificationsRead = useCallback(() => {
    if (!user) return
    updateData((current) => ({
      ...current,
      notifications: current.notifications.map((item) => item.recipient === user.email ? { ...item, read: true } : item),
    }))
  }, [updateData, user])

  const viewData = useMemo(() => {
    const customStreams = data.customStreams || []
    if (!demoApiState) return { ...data, streams: [...streams, ...customStreams] }
    if (PHP_API_MODE) {
      const primaryStream = demoApiState.stream ? {
        ...streams[0],
        ...demoApiState.stream,
        id: '1',
        streamer: demoApiState.stream.streamer || 'Kênh LiveTube',
        handle: demoApiState.stream.handle || '@livetube',
        category: demoApiState.stream.category || 'Livestream',
        avatar: demoApiState.stream.avatar || 'LT',
        color: demoApiState.stream.color || 'violet',
        art: demoApiState.stream.art || '◉',
        started: demoApiState.stream.started || 'Đang phát trực tiếp',
        featured: false,
      } : null
      const phpStreams = primaryStream
        ? [primaryStream, ...(demoApiState.lives || [])]
        : [...(demoApiState.lives || [])]
      const remoteComments = demoApiState.comments.map((comment) => mapDemoComment(comment, data.accounts, data.moderationReasons))
      const phpEngagement = {
        ...data.engagement,
        ...Object.fromEntries(phpStreams.map((live) => [
          live.id,
          data.engagement[live.id] || {
            likes: 0,
            dislikes: 0,
            reactions: {},
            pinnedCommentId: null,
          },
        ])),
      }
      return {
        ...data,
        streams: phpStreams,
        engagement: phpEngagement,
        comments: [
          ...data.comments.filter((comment) => comment.streamId !== '1' && !String(comment.streamId).startsWith('php-')),
          ...remoteComments,
        ],
        moderationSettings: {
          ...data.moderationSettings,
          ai: demoApiState.settings?.ai || data.moderationSettings.ai,
        },
        moderationStatistics: demoApiState.moderationStatistics || null,
        demoStream: primaryStream,
      }
    }
    const stream = {
      ...streams[0],
      ...demoApiState.stream,
      id: streams[0].id,
      streamer: demoApiState.stream.streamer || 'Kênh LiveTube',
      handle: demoApiState.stream.handle || '@livetube',
      category: demoApiState.stream.category || 'Livestream',
      avatar: demoApiState.stream.avatar || 'LT',
      color: demoApiState.stream.color || 'violet',
      art: demoApiState.stream.art || '◉',
      started: demoApiState.stream.started || 'Đang phát trực tiếp',
      featured: streams[0].featured,
    }
    const displayStreams = [
      ...streams.map((item) => item.id === '1' ? stream : item),
      ...(demoApiState.lives || []),
      ...customStreams.filter((item) => !(demoApiState.lives || []).some((live) => live.id === item.id)),
    ]
    const remoteComments = demoApiState.comments.map((comment) => mapDemoComment(comment, data.accounts, data.moderationReasons))
    const comments = [
      ...data.comments.filter((comment) => comment.streamId !== '1'),
      ...remoteComments,
    ]
    const engagement = {
      ...data.engagement,
      '1': {
        ...data.engagement['1'],
        likes: demoApiState.stream.likes,
        dislikes: Math.max(0, data.engagement['1'].dislikes
          - Number(demoApiState.stream.viewerLiked && data.engagement['1'].reactions[user?.email] === 'dislike')),
        reactions: {
          ...data.engagement['1'].reactions,
          ...(user?.email && demoApiState.stream.viewerLiked ? { [user.email]: 'like' } : {}),
        },
        pinnedCommentId: demoApiState.stream.pinnedId,
      },
    }
    if (user?.email && !demoApiState.stream.viewerLiked && engagement['1'].reactions[user.email] === 'like') {
      delete engagement['1'].reactions[user.email]
    }
    const follows = data.follows.filter((streamer) => streamer !== streams[0].streamer && streamer !== stream.streamer)
    if (demoApiState.stream.subscribed) follows.push(stream.streamer)
    return {
      ...data,
      streams: displayStreams,
      comments,
      engagement,
      follows,
      moderationSettings: demoApiState.settings,
      demoStream: stream,
    }
  }, [data, demoApiState, user])

  const value = useMemo(() => ({
    data: viewData, user, toast, pendingAuth, notify, startRegistration, startPasswordReset,
    verifyOtp, login, loginModeratorDemo, logout, addComment, moderateComment, retryCommentClassification,
    toggleFollow, toggleReaction, togglePinComment, saveModerationSettings, saveCommentEvaluation,
    blockCommentAuthor, unblockCommentAuthor, createLive, endLive, updateProfile, markNotificationsRead,
    demoApiStatus, demoApiError, retryDemoApi, phpApiMode: PHP_API_MODE,
  }), [viewData, user, toast, pendingAuth, notify, startRegistration, startPasswordReset, verifyOtp, login, loginModeratorDemo, logout, addComment, moderateComment, retryCommentClassification, toggleFollow, toggleReaction, togglePinComment, saveModerationSettings, saveCommentEvaluation, blockCommentAuthor, unblockCommentAuthor, createLive, endLive, updateProfile, markNotificationsRead, demoApiStatus, demoApiError, retryDemoApi])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
