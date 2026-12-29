import { createElement as h, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ServerConfigPayload, ServerPolicyPayload } from '../../../market-contracts/src/contracts/market.js'
import { addLspServer, addMcpServer, fetchServerConfig, saveServerConfig } from '../api.js'
import type { CredentialApi } from '../credentials.js'
import type { Translate } from '../i18n.js'
import { ServerConfigEditor } from './ServerConfigEditor.js'
import {
  composeServerDocument,
  fieldErrorsOf,
  parseServerConfig,
  parseServerDocument,
  policyDocumentOfDraft,
  policyDraftOfDocument,
  policyRequestOfDocuments,
  serverPolicyDocument,
  type ServerDocument,
  type ServerKind,
  type ServerPolicyDraft
} from './server-form.js'
import css from './detail.module.css'
import { DetailFooterAction } from './DetailModal.js'
import { clientErrorMessage } from './error-message.js'

const NEW_LSP_DOCUMENT = '{"command":"","extensionToLanguage":{}}'
const NEW_MCP_DOCUMENT = '{"type":"stdio","command":""}'

/** The name field's copy: one form, each kind's own wording. */
const NAME_COPY: Record<ServerKind, { label: 'mcpServerName' | 'lspServerName'; placeholder: 'mcpServerNamePh' | 'lspServerNamePh' }> = {
  mcp: { label: 'mcpServerName', placeholder: 'mcpServerNamePh' },
  lsp: { label: 'lspServerName', placeholder: 'lspServerNamePh' }
}

/**
 * One service's editor, for a service that exists and for one being created.
 *
 * The editor shows the document the specification seats a service in — the
 * portable definition under `mcpServers` plus this client's policy under the
 * `com.deepseek.harness` namespace — so every setting the client supports is
 * reachable as JSON. The form is a view over the same text and only writes the
 * half it owns, which is why a key the form has no control for survives an edit.
 *
 * A new MCP service loads the backend's defaults and uses its draft name as the
 * document key, then sends its definition in one add request. A personal MCP
 * server is written to `~/.agents/mcp.json`; a plugin override stays in the
 * override record.
 */
export function ServerConfigDetail({
  kind,
  id,
  create = false,
  t,
  credentials,
  onSaved,
  onDirtyChange,
  onError
}: {
  kind: ServerKind
  /** The service's declaration key; absent while creating one. */
  id?: string
  /** Create mode: the name becomes a field and the save adds a new service. */
  create?: boolean
  t: Translate
  /** The host credential wire; the form configures MCP references through it. */
  credentials?: CredentialApi
  onSaved?: () => void
  onDirtyChange?: (dirty: boolean) => void
  onError?: (error: string | undefined) => void
}): ReactNode {
  const localCreate = create
  const template = kind === 'mcp' ? NEW_MCP_DOCUMENT : NEW_LSP_DOCUMENT
  const [text, setText] = useState<string | undefined>(localCreate ? template : undefined)
  const [initialText, setInitialText] = useState<string | undefined>(localCreate ? template : undefined)
  const [name, setName] = useState('')
  const [serverKey, setServerKey] = useState('')
  const [editable, setEditable] = useState(localCreate)
  const [valid, setValid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(!localCreate)
  const [policy, setPolicy] = useState<ServerPolicyPayload>()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>()
  // A late response from an earlier kind/id must not land on this editor, and
  // the reload after a save invalidates whatever read was still in flight.
  const requestToken = useRef(0)
  const dirty = text !== undefined && text !== initialText
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => {
    onError?.(error)
  }, [error, onError])

  const readDocument = (source: string): ServerDocument => parseServerDocument(source, serverKey)

  /** The document's policy half, as the string drafts the timeout fields edit. */
  const policyDraft = (): ServerPolicyDraft => {
    if (kind !== 'mcp' || text === undefined) return { toolCallTimeoutMs: '', startupTimeoutMs: '' }
    try {
      return policyDraftOfDocument(readDocument(text).policy)
    } catch {
      return { toolCallTimeoutMs: '', startupTimeoutMs: '' }
    }
  }
  /**
   * Write the timeout drafts back into the document's policy half. The rewrite
   * composes under the current key and keeps the definition as read, so a bare
   * definition becomes keyed here rather than losing the policy seat.
   */
  const updatePolicy = (draft: ServerPolicyDraft): void => {
    if (text === undefined) return
    try {
      const document = readDocument(text)
      setText(composeServerDocument(serverKey, document.config, policyDocumentOfDraft(document.policy, draft)))
    } catch {
      /* an unparsable document stays as typed; the save reports why */
    }
  }

  /**
   * Take the document the editor just produced. While creating a service the
   * document names its own key: a pasted keyed document decides the name, so
   * the name field mirrors it instead of keeping a draft key the document no
   * longer uses. The document stays exactly as typed.
   */
  const changeText = (next: string): void => {
    setText(next)
  }

  const load = async (silent = false): Promise<void> => {
    if (localCreate || id === undefined) return
    const token = ++requestToken.current
    setError(undefined)
    setFieldErrors(undefined)
    if (!silent) {
      setLoading(true)
      setText(undefined)
      setInitialText(undefined)
      setPolicy(undefined)
    }
    try {
      const result: ServerConfigPayload = await fetchServerConfig(kind, id)
      if (requestToken.current !== token) return
      const key = result.key
      const next = kind === 'mcp' ? composeServerDocument(key, result.config, serverPolicyDocument(result.policy)) : JSON.stringify(result.config, null, 2)
      setEditable(result.editable)
      setServerKey(key)
      setText(next)
      setInitialText(next)
      setPolicy(result.policy)
    } catch (reason) {
      if (requestToken.current === token) setError(String(reason))
    } finally {
      if (!silent && requestToken.current === token) setLoading(false)
    }
  }

  useEffect(() => {
    if (localCreate) return
    void load()
    return () => {
      requestToken.current += 1
    }
  }, [kind, id, localCreate])

  const save = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    setFieldErrors(undefined)
    try {
      if (kind === 'mcp') {
        const document = readDocument(text ?? '')
        const initial = initialText === undefined ? {} : parseServerDocument(initialText, serverKey).policy
        if (localCreate) await addMcpServer(name.trim(), document.config)
        else await saveServerConfig(kind, id ?? '', document.config, policyRequestOfDocuments(initial, document.policy))
      } else if (localCreate) {
        await addLspServer(name.trim(), parseServerConfig(text ?? ''))
      } else {
        await saveServerConfig(kind, id ?? '', parseServerConfig(text ?? ''))
      }
      // Read back so the policy view, the placeholders and the dirty baseline
      // all describe what was stored, not what the form remembered.
      if (!localCreate) await load(true)
      onSaved?.()
    } catch (reason) {
      setError(clientErrorMessage(t, reason))
      setFieldErrors(fieldErrorsOf(reason))
    } finally {
      setBusy(false)
    }
  }
  const saveable = valid && (localCreate ? name.trim() !== '' : dirty)
  const nameCopy = NAME_COPY[kind]
  const changeName = (next: string): void => {
    setName(next)
  }
  return h(
    'section',
    null,
    error && onError === undefined ? h('p', { role: 'alert', className: css.error }, error) : null,
    loading
      ? h('p', { role: 'status' }, t('loading'))
      : text === undefined
        ? null
        : h(ServerConfigEditor, {
            kind,
            text,
            t,
            serverKey,
            disabled: busy || !editable,
            onValidityChange: setValid,
            ...(credentials === undefined ? {} : { credentials }),
            nameField: {
              label: t(nameCopy.label),
              control: h('input', {
                value: localCreate ? name : serverKey,
                placeholder: t(nameCopy.placeholder),
                'aria-label': t(nameCopy.label),
                readOnly: !localCreate,
                disabled: busy,
                onChange: (event: { target: { value: string } }) => {
                  if (localCreate) changeName(event.target.value)
                }
              })
            },
            ...(policy === undefined ? {} : { policy }),
            policyDraft: policyDraft(),
            onPolicyDraftChange: updatePolicy,
            ...(fieldErrors === undefined ? {} : { fieldErrors }),
            onChange: changeText
          }),
    loading || (error && text === undefined)
      ? null
      : editable
        ? h(DetailFooterAction, {
            children: h(
              Button,
              {
                variant: 'primary',
                disabled: busy || !saveable,
                onClick: () => {
                  void save()
                }
              },
              busy ? t('loading') : t(localCreate ? 'editorCreate' : 'save')
            )
          })
        : h('p', null, t('serverConfigReadOnly'))
  )
}
