// Kiểm thử quy tắc lọc bình luận frontend và danh sách người gửi bị chặn.
import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyIncomingComment, createDefaultModerationSettings } from './commentModeration.js'

test('publishes ordinary comments immediately', () => {
  assert.deepEqual(classifyIncomingComment('Chào mọi người, buổi live vui quá!'), {
    status: 'published',
    flag: null,
    reason: '',
  })
})

test('allows links to the demo trusted domains', () => {
  assert.equal(classifyIncomingComment('Xem thêm tại https://youtube.com/live/demo').status, 'published')
  assert.equal(classifyIncomingComment('Kênh của mình ở https://youtu.be/demo').status, 'published')
})

test('holds untrusted or disguised links for review', () => {
  assert.equal(classifyIncomingComment('Nhấn vào https://spam.example ngay').flag, 'link')
  assert.equal(classifyIncomingComment('Liên hệ tại abc [dot] example').flag, 'link')
})

test('applies configured link filtering', () => {
  const settings = createDefaultModerationSettings()
  settings.link.enabled = false
  assert.equal(classifyIncomingComment('Xem tại https://spam.example', { settings }).status, 'published')
})

test('holds profanity and prohibited promotions for review', () => {
  assert.equal(classifyIncomingComment('Bình luận địt người khác').flag, 'word')
  assert.equal(classifyIncomingComment('Mua ngay để nhận ưu đãi').flag, 'word')
})

test('respects disabled keyword filtering for profanity and configured terms', () => {
  const settings = createDefaultModerationSettings()
  settings.words.enabled = false
  assert.equal(classifyIncomingComment('Bình luận địt người khác', { settings }).status, 'published')
  assert.equal(classifyIncomingComment('Mua ngay để nhận ưu đãi', { settings }).status, 'published')
})

test('hides configured words and blocks configured users', () => {
  const settings = createDefaultModerationSettings()
  settings.words.action = 'delete'
  assert.equal(classifyIncomingComment('Mua ngay để nhận ưu đãi', { settings }).status, 'hidden')
  settings.banned.push({ name: 'viewer@example.test' })
  assert.equal(classifyIncomingComment('Chào mọi người', { author: 'viewer@example.test', settings }).status, 'hidden')
})

test('does not flag common Vietnamese words that resemble profanity without accents', () => {
  assert.equal(classifyIncomingComment('Các bạn nghe âm thanh lớn không?').status, 'published')
})

test('holds repeated, stretched, and all-caps spam', () => {
  assert.equal(classifyIncomingComment('Hayyyyyyyyy quá').flag, 'spam')
  assert.equal(classifyIncomingComment('NHAN QUA TANG MIEN PHI NGAY HOM NAY').flag, 'spam')
  assert.equal(classifyIncomingComment('Chào cả nhà chào cả nhà chào cả nhà').flag, 'spam')
})

test('holds repeated comments from the same author', () => {
  const priorComments = [
    { author: 'viewer@example.test', content: 'Chào mọi người', status: 'published' },
    { author: 'viewer@example.test', content: 'Chào mọi người', status: 'published' },
    { author: 'viewer@example.test', content: 'Chào mọi người', status: 'published' },
  ]
  assert.equal(classifyIncomingComment('Chào mọi người', { author: 'viewer@example.test', comments: priorComments }).flag, 'spam')
})
