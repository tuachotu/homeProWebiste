import { initializeApp } from '@firebase/app'
import {
  initializeAuth,
  browserSessionPersistence,
  type User,
} from '@firebase/auth'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  appId: env.VITE_FIREBASE_APP_ID,
}
export const auth = Object.values(config).every(Boolean)
  ? initializeAuth(initializeApp(config), {
      persistence: browserSessionPersistence,
    })
  : null
const base = env.DEV
  ? 'http://localhost:2107/api'
  : 'https://home-owners.tech/api'
export type Person = { id: string; name: string; roleType: string }
export type Home = {
  id: string
  name?: string
  address?: string
  role: string
  stats: { total_items: number; total_photos: number; emergency_items: number }
}
export type Item = {
  id: string
  name: string
  type: string
  is_emergency: boolean
  photo_count?: number
  primary_photo_url?: string
  data: Record<string, unknown>
}
export type Photo = {
  id: string
  url: string
  is_primary?: boolean
  file_name: string
  caption?: string
}
export class Denied extends Error {}
const messages: Record<number, string> = {
  400: 'Check the submitted information.',
  404: 'Record or Firebase account not found.',
  409: 'This account or home is already registered.',
}

export function client(user: User, expired: () => void) {
  return async function request<T>(
    path: string,
    body?: object,
    method = body ? 'POST' : 'GET',
  ): Promise<T> {
    for (const refresh of [false, true]) {
      if (auth?.currentUser !== user) throw Error('Please sign in again.')
      const token = await user.getIdToken(refresh).catch(() => {
        expired()
        throw Error('Session expired.')
      })
      const upload = body instanceof FormData
      const result = await fetch(base + path, {
        method,
        cache: 'no-store',
        redirect: 'error',
        headers: {
          Authorization: 'Bearer ' + token,
          ...(body && !upload ? { 'Content-Type': 'application/json' } : {}),
        },
        body: upload ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      }).catch(() => {
        throw Error(
          'Cannot reach the server. Check your connection and refresh before resubmitting.',
        )
      })
      if (result.status === 401) continue
      if (result.status === 403)
        throw new Denied('You do not have permission for this action.')
      if (!result.ok)
        throw Error(
          messages[result.status] ||
            'Server error. Refresh before trying again.',
        )
      return result.status === 204 ? (undefined as T) : result.json()
    }
    expired()
    throw Error('Session expired.')
  }
}
export type Api = ReturnType<typeof client>
