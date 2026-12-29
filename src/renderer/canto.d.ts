import type { CantoApi } from '../shared/types'

declare global {
  interface Window {
    canto: CantoApi
    EXCALIDRAW_ASSET_PATH?: string | string[]
  }
}
