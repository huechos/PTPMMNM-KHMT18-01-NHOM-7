// Hàm khởi tạo và cập nhật tương tác like/dislike/pin cho từng livestream.
export function createInitialEngagement(streams) {
  return Object.fromEntries(streams.map((stream) => [stream.id, {
    likes: Math.round(stream.viewers * 1.3),
    dislikes: 0,
    reactions: {},
    pinnedCommentId: null,
  }]))
}

export function updateReaction(state, userId, reaction) {
  if (!userId) throw new Error('Vui lòng đăng nhập để tương tác.')
  if (reaction !== 'like' && reaction !== 'dislike') throw new Error('Loại tương tác không hợp lệ.')

  const previous = state.reactions[userId] || null
  const next = previous === reaction ? null : reaction
  const reactions = { ...state.reactions }
  if (next) reactions[userId] = next
  else delete reactions[userId]

  return {
    ...state,
    likes: state.likes + Number(next === 'like') - Number(previous === 'like'),
    dislikes: state.dislikes + Number(next === 'dislike') - Number(previous === 'dislike'),
    reactions,
  }
}
