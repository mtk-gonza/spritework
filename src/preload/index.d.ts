import type { SpriteworkApi } from './index'

declare global {
  interface Window {
    api: SpriteworkApi
  }
}

export {}
