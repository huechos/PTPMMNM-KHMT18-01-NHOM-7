// Kiểm thử state like/dislike và thay đổi tương tác không trùng đếm.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createInitialEngagement, updateReaction } from './engagement.js'

const initialState = { likes: 10, dislikes: 2, reactions: {}, pinnedCommentId: null }

test('creates engagement state for each stream', () => {
  const state = createInitialEngagement([{ id: 'one', viewers: 100 }])
  assert.deepEqual(state.one, {
    likes: 130,
    dislikes: 0,
    reactions: {},
    pinnedCommentId: null,
  })
})

test('toggles a like on and off without changing other viewers counts', () => {
  const liked = updateReaction(initialState, 'viewer@example.test', 'like')
  assert.equal(liked.likes, 11)
  assert.equal(liked.dislikes, 2)

  const unliked = updateReaction(liked, 'viewer@example.test', 'like')
  assert.equal(unliked.likes, 10)
  assert.equal(unliked.reactions['viewer@example.test'], undefined)
})

test('switches between like and dislike without double-counting', () => {
  const liked = updateReaction(initialState, 'viewer@example.test', 'like')
  const disliked = updateReaction(liked, 'viewer@example.test', 'dislike')
  assert.equal(disliked.likes, 10)
  assert.equal(disliked.dislikes, 3)
  assert.equal(disliked.reactions['viewer@example.test'], 'dislike')
})
