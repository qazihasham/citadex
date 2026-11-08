import type { Citadex } from '../../shared/citadex'

declare global {
  interface Window {
    citadex: Citadex
  }
}
