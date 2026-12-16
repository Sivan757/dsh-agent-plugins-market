/**
 * `market-translation` component: translation provider chain registration and
 * translation cache reset HTTP route.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { MARKET_ROUTES } from '../../../market-contracts/src/contracts/market.js'
import { createLlmTranslator, createTranslationProviders } from '../../../market-translation/src/index.js'
import { marketCoreOf } from '../core-service.js'
import { isTrustedMutation, requestTrustAuthoritiesOf } from '../request-trust.js'
import { routeFailurePayload, type RouteLogger } from '../route-errors.js'
import { readJsonBody, sendJson } from '../route-http.js'

interface WebServerHost {
  webServer: {
    register(route: { kind: 'exact' | 'prefix'; path: string; handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void> }): () => void
  }
  logger?: RouteLogger
}

export const name = 'dsh-agent-plugins-market/translation'
export const inject = ['marketCore']

export function apply(ctx: Context): void {
  const core = marketCoreOf(ctx)
  const providers = createTranslationProviders({ host: ctx, llm: createLlmTranslator(ctx) })

  ctx.effect(() => core.registerTranslation({ providers, identity: 'google|microsoft|llm' }), 'market-translation: registration')

  ctx.inject(['webServer', 'loader'], webCtx => {
    const host = webCtx as unknown as WebServerHost
    webCtx.effect(
      () =>
        host.webServer.register({
          kind: 'exact',
          path: MARKET_ROUTES.clearTranslations,
          handler: (request, response) => {
            if (!isTrustedMutation(request, requestTrustAuthoritiesOf(webCtx))) {
              sendJson(response, 403, { ok: false, error: 'cross-origin request rejected' })
              return
            }
            void (async () => {
              const body = await readJsonBody(request)
              if (body === undefined) {
                sendJson(response, 400, { ok: false, error: 'invalid JSON body' })
                return
              }
              try {
                await core.catalog.clearTranslations()
                sendJson(response, 200, { ok: true })
              } catch (error) {
                sendJson(response, 400, routeFailurePayload(error, 'POST ' + MARKET_ROUTES.clearTranslations, host.logger))
              }
            })()
          }
        }),
      'market-translation: clear route'
    )
  })
}
