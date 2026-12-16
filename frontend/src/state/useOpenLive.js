import { useContext } from 'react'
import { AppContext } from './context'

export function useOpenLive() {
  const value = useContext(AppContext)
  if (!value) throw new Error('useOpenLive must be used within AppProvider.')
  return value
}
