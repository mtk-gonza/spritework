export interface ClientFiles {
  kind: 'dat' | 'assets'
  dir: string
  datPath: string
  sprPath: string
  cwmPath?: string
  exePath?: string
  assetsDir?: string
  appearancesPath?: string
  catalogPath?: string
}

export interface RecentEntry {
  path: string
  label: string
  version?: number
  openedAt: number
}

export interface ClientMeta {
  dir: string
  name: string
  datName: string
  sprName: string
  datPath: string
  sprPath: string
  version: number
  label: string
  counts: { item: number; outfit: number; effect: number; missile: number }
  spriteCount: number
  datSignature: number
  sprSignature: number
  ambiguous: boolean
  hasHiRes: boolean
  datSize: number
  sprSize: number
}

export type Rail = 'catalog' | 'sprites' | 'recent' | 'tools' | 'settings'

export type Tab =
  | { id: 'catalog'; kind: 'view'; title: 'Catálogo' }
  | { id: 'sprites'; kind: 'view'; title: 'Sprites' }
  | { id: 'recent'; kind: 'view'; title: 'Recientes' }
  | { id: 'tools'; kind: 'view'; title: 'Herramientas' }
  | { id: 'settings'; kind: 'view'; title: 'Ajustes' }
  | { id: string; kind: 'thing'; title: string; category: string; thingId: number }
  | { id: string; kind: 'sprite'; title: string; spriteId: number }

export interface Toast {
  id: number
  kind: 'info' | 'success' | 'error'
  message: string
}
