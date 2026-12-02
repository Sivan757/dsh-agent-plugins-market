import type {
  ExtensionHookRunInput,
  ExtensionHookRunResult,
  ExtensionHooksOverview,
  ExtensionPresetCatalogPayload,
  ExtensionWindowPayload,
  ExtensionPresetInput
} from '../../market-contracts/src/contracts/extension-presets.js'

export interface ExtensionRouteService {
  window(sessionId: string): Promise<ExtensionWindowPayload>
  create(sessionId: string, revision: number, input: ExtensionPresetInput): Promise<void>
  update(sessionId: string, revision: number, id: string, input: ExtensionPresetInput): Promise<void>
  delete(sessionId: string, revision: number, id: string): Promise<void>
  setDefault(sessionId: string, revision: number, id: string | null): Promise<void>
  select(sessionId: string, revision: number, id: string | null): Promise<void>
  recover?(sessionId: string, revision: number): Promise<void>
  /** Sessionless directory of saved presets for settings-side selectors (e.g. role binding). */
  presetCatalog?(): Promise<ExtensionPresetCatalogPayload>
  /** The settings Hooks tab reads the configured declarations; no session owns them. */
  hooksOverview?(): Promise<ExtensionHooksOverview>
  /** Run one declared hook as a dry run; the declaration is resolved server-side. */
  hookRun?(input: ExtensionHookRunInput): Promise<ExtensionHookRunResult>
}
