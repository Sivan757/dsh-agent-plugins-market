/**
 * The core market settings the host carries in this plugin's own config: the
 * loader projects the entry's `Config` schema into the `dsh-agent-plugins-market`
 * settings namespace, so the Plugins panel's configuration page reads and
 * writes these two fields, and the host updates the volatile references in
 * place on every change (emitting `loader/volatile-update`).
 *
 * Every consumer reads through {@link MarketSettingsNamespace.settings} so
 * "the field is absent" has exactly one answer —
 * {@link resolveMarketSettings} — instead of each caller inventing its own
 * fallback for the window before the host applies its first value.
 *
 * @module runtime/settings-namespace
 */
import type { Context } from '@deepseek-ai/cordis'
import { resolveMarketSettings, type DownloadRegionSetting, type MarketSettings } from '../../../market-contracts/src/contracts/settings.js'

/** The volatile references the entry's config carries for this namespace. */
export interface MarketSettingRefs {
  scanProjectLayouts: { get(): boolean | undefined }
  downloadRegion: { get(): DownloadRegionSetting | undefined }
}

/** Runtime reactions the namespace drives. */
export interface SettingsNamespaceHost {
  /** Apply the project-layout discovery switch; rejection is logged and contained. */
  setScanProjectLayouts(enabled: boolean): Promise<void>
}

export class MarketSettingsNamespace {
  private readonly watchers: Array<() => void> = []

  constructor(
    private readonly ctx: Context,
    private readonly refs: MarketSettingRefs,
    private readonly host: SettingsNamespaceHost
  ) {}

  /** Subscribe the runtime reactions to live settings updates. */
  mount(): void {
    this.syncProjectLayouts()
    const watcher = this.ctx.on('loader/volatile-update' as Parameters<Context['on']>[0], () => {
      this.syncProjectLayouts()
    })
    this.watchers.push(watcher)
  }

  /** Release every watcher. */
  dispose(): void {
    for (const release of this.watchers.splice(0)) release()
  }

  /**
   * The resolved settings, from the volatile references the host updates in
   * place. A field whose reference has no value yet takes the contract default.
   */
  private settings(): MarketSettings {
    return resolveMarketSettings({
      scanProjectLayouts: this.refs.scanProjectLayouts.get(),
      downloadRegion: this.refs.downloadRegion.get()
    })
  }

  /** The persisted download-region setting. */
  async downloadRegion(): Promise<DownloadRegionSetting> {
    return this.settings().downloadRegion
  }

  private syncProjectLayouts(): void {
    void this.host.setScanProjectLayouts(this.settings().scanProjectLayouts).catch(error => {
      this.ctx.logger?.error?.(`[dsh-agent-plugins-market] project layout reconciliation failed: ${String(error)}`)
    })
  }
}
