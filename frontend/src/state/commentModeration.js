const TRUSTED_DOMAINS = ['youtube.com', 'youtu.be']
const SHORTENED_DOMAINS = new Set(['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'goo.gl', 'is.gd', 'rebrand.ly'])
const PROMOTIONAL_TERMS = ['lừa đảo', 'kiếm tiền nhanh', 'mua ngay', 'cá độ']
const PROFANITY_PATTERN = /(^|[^\p{L}\p{N}])(?:địt|dit|đéo|deo|lồn|lon|cặc|cac|đụ|đm|dm|đcm|dcm|đmm|dmm|vcl|vl|fuck|shit|bitch|asshole)(?=$|[^\p{L}\p{N}])/iu

// Bộ lọc bình luận phía frontend: cấu hình, chuẩn hóa và phân loại quy tắc cho các luồng local/demo.
export function createDefaultModerationSettings() {
  return {
    ai: {
      enabled: false,
      sensitivity: 'balanced',
    },
    link: {
      enabled: true,
      mode: 'whitelist',
      whitelist: [...TRUSTED_DOMAINS],
      rules: { shortened: true, obfuscated: true },
    },
    spam: {
      enabled: true,
      level: 'medium',
      rules: { repeated: true, stretched: true, caps: true, flood: false },
    },
    words: {
      enabled: true,
      action: 'hold',
      variants: true,
      list: [...PROMOTIONAL_TERMS],
    },
    banned: [],
  }
}

function normalizeForRules(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLocaleLowerCase('vi')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[\u005b\u005d(){}<>._,+*~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractDomains(text) {
  const candidates = String(text).match(/(?:https?:\/\/|www\.|hxxps?:\/\/)?(?:[a-z0-9\u00a1-\uffff](?:[a-z0-9-\u00a1-\uffff]*[a-z0-9\u00a1-\uffff])?\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?/gi) || []
  return [...new Set(candidates.map((candidate) => candidate
    .replace(/^hxxps?:\/\//i, '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[/:?#]/)[0]
    .toLocaleLowerCase('en-US')))]
}

function hasObfuscatedLink(text) {
  return /hxxps?:\/\//i.test(text)
    || /(?:\b[a-z0-9-]+\s*(?:\[dot\]|\(dot\)|dot|cham|chấm)\s*[a-z]{2,}\b)/iu.test(text)
    || /(?:[a-z0-9-]+\s+[._]\s*[a-z]{2,}|[a-z0-9-]+_[a-z]{2,})/i.test(text)
}

function flagged(flag, reason, status = 'pending', extra = {}) {
  return { status, flag, reason, ...extra }
}

export function classifyIncomingComment(content, {
  author,
  authorName = '',
  comments = [],
  now = Date.now(),
  settings = createDefaultModerationSettings(),
} = {}) {
  const text = String(content || '').trim()
  const banned = (settings.banned || []).some((entry) => {
    const name = typeof entry === 'string' ? entry : entry?.name
    return name === author || name === authorName
  })
  if (banned) return flagged(null, 'Người gửi đã bị chặn.', 'hidden')

  const linkSettings = settings.link || {}
  const domains = extractDomains(text)
  const shortened = domains.some((domain) => SHORTENED_DOMAINS.has(domain))
  const whitelist = Array.isArray(linkSettings.whitelist) ? linkSettings.whitelist : TRUSTED_DOMAINS
  const untrusted = domains.some((domain) => !whitelist.some((trusted) => domain === trusted || domain.endsWith(`.${trusted}`)))
  if (linkSettings.enabled && (
    (linkSettings.mode === 'all' && domains.length > 0)
    || (linkSettings.mode === 'whitelist' && untrusted)
    || (linkSettings.rules?.shortened && shortened)
    || (linkSettings.rules?.obfuscated && hasObfuscatedLink(text))
  )) {
    return flagged('link', shortened ? 'Chứa đường liên kết rút gọn.' : `Chứa đường liên kết chưa được tin cậy${domains.length ? `: ${domains.join(', ')}` : ''}.`)
  }

  const wordSettings = settings.words || {}
  if (wordSettings.enabled !== false && PROFANITY_PATTERN.test(text)) {
    return flagged('word', 'Có thể chứa từ ngữ xúc phạm hoặc tục tĩu.')
  }

  const normalized = normalizeForRules(text)
  const compact = normalized.replace(/[^a-z0-9]/g, '')
  const blockedTerms = Array.isArray(wordSettings.list) ? wordSettings.list : PROMOTIONAL_TERMS
  const promotionalTerm = wordSettings.enabled === false ? null : blockedTerms.find((term) => {
    const normalizedTerm = normalizeForRules(term)
    if (!normalizedTerm) return false
    if (wordSettings.variants === false) {
      return text.toLocaleLowerCase('vi').includes(String(term).toLocaleLowerCase('vi'))
    }
    return ` ${normalized} `.includes(` ${normalizedTerm} `)
      || compact.includes(normalizedTerm.replace(/[^a-z0-9]/g, ''))
  })
  if (promotionalTerm) {
    const reason = `Có dấu hiệu quảng cáo hoặc nội dung vi phạm: "${promotionalTerm}".`
    if (wordSettings.action === 'hide') {
      const escaped = promotionalTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return flagged('word', reason, 'hidden', {
        content: text.replace(new RegExp(escaped, 'gi'), '*'.repeat(promotionalTerm.length)),
      })
    }
    if (wordSettings.action === 'delete' || wordSettings.action === 'delete-ban') {
      return flagged('word', reason, 'hidden', wordSettings.action === 'delete-ban' ? { banAuthor: author } : {})
    }
    return flagged('word', reason)
  }

  const spamSettings = settings.spam || {}
  const spamRules = spamSettings.rules || {}
  const repeatedThreshold = spamSettings.level === 'low' ? 5 : spamSettings.level === 'high' ? 2 : 3
  const repeated = comments.filter((comment) => comment.author === author
    && comment.status !== 'hidden'
    && normalizeForRules(comment.content).replace(/[^a-z0-9]/g, '') === compact).length >= repeatedThreshold
  const stretched = /([a-z])\1{5,}/i.test(normalized)
  const letters = text.match(/[A-Za-zÀ-ỹĐđ]/g) || []
  const uppercaseCount = letters.filter((letter) => letter === letter.toLocaleUpperCase('vi')).length
  const allCaps = letters.length >= 12 && uppercaseCount / letters.length >= 0.85
  const recentFromAuthor = comments.filter((comment) => {
    const createdAt = Number(comment.createdAt)
    return comment.author === author && now - createdAt >= 0 && now - createdAt <= 10000
  }).length
  const repeatedPhrase = /(?:^|\s)([a-z0-9]+(?:\s+[a-z0-9]+){0,2})(?:\s+\1){2,}(?:\s|$)/i.test(normalized)
  const floodLimit = spamSettings.level === 'low' ? 7 : spamSettings.level === 'high' ? 3 : 5

  if (spamSettings.enabled && (
    (spamRules.repeated && repeated)
    || (spamRules.stretched && stretched)
    || (spamRules.caps && allCaps)
    || (spamRules.flood && recentFromAuthor >= floodLimit)
    || (spamRules.repeated && repeatedPhrase)
  )) {
    const reason = spamRules.repeated && repeated ? 'Tin nhắn bị gửi lặp lại.'
      : spamRules.stretched && stretched ? 'Phát hiện ký tự bị kéo dài bất thường.'
        : spamRules.caps && allCaps ? 'Tin nhắn viết gần như toàn bộ bằng chữ hoa.'
          : spamRules.repeated && repeatedPhrase ? 'Phát hiện cụm từ lặp lại nhiều lần.'
            : 'Người gửi bình luận quá nhanh.'
    return flagged('spam', reason)
  }

  return { status: 'published', flag: null, reason: '' }
}
