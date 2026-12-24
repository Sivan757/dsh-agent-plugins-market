/** Source editor modal for adding or editing a catalog source. */
import { Fragment, createElement as h, useState, type ReactNode } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SourceOverview } from '../../api.js'
import type { Translate } from '../../i18n.js'
import { FormDialog } from '../../ui/DetailModal.js'
import formCss from '../../ui/form.module.css'

export type EditorState = { mode: 'edit'; source: SourceOverview } | { mode: 'add' } | undefined

/** Which acquisition path the editor configures. */
export type SourceEditorKind = 'git' | 'archive' | 'local'

export interface SourceEditorModalProps {
  t: Translate
  editor: Exclude<EditorState, undefined>
  busy: boolean
  alert?: string | undefined
  onClose: () => void
  onSave: (input: { url: string; branch: string; kind: SourceEditorKind; sha256: string }) => Promise<boolean>
}

export function SourceEditorModal(props: SourceEditorModalProps): ReactNode {
  const { t, editor } = props
  const [kind, setKind] = useState<SourceEditorKind>(
    editor.mode === 'edit' ? (editor.source.kind === 'archive' ? 'archive' : editor.source.local === true ? 'local' : 'git') : 'git'
  )
  const [url, setUrl] = useState(editor.mode === 'edit' ? editor.source.url : '')
  const [branch, setBranch] = useState(editor.mode === 'edit' ? (editor.source.branch ?? '') : '')
  const [sha256, setSha256] = useState('')
  const id = editor.mode === 'edit' ? editor.source.id : ''
  const title = editor.mode === 'edit' ? t('editSourceTitle') : t('addSourceTitle')
  // The label names the field; the placeholder shows the shape of an answer.
  const urlLabel = kind === 'local' ? t('sourceUrlLocalPh') : kind === 'archive' ? t('sourceUrlArchivePh') : t('sourceUrlPh')
  const urlEg = kind === 'local' ? t('sourceUrlEgLocal') : kind === 'archive' ? t('sourceUrlEgArchive') : t('sourceUrlEgGit')
  const field = (label: string, control: ReactNode): ReactNode => h('label', { className: formCss.field }, h('span', null, label), control)
  return h(FormDialog, {
    onClose: props.onClose,
    title,
    ...(props.alert === undefined ? {} : { alert: props.alert }),
    frame: false,
    size: 'md',
    height: 'auto',
    closeLabel: t('cancel'),
    actions: [
      h(Button, { key: 'cancel', variant: 'outline', onClick: props.onClose }, t('cancel')),
      h(
        Button,
        {
          key: 'save',
          variant: 'primary',
          disabled: props.busy,
          onClick: () => {
            void props.onSave({ url: url.trim(), branch: branch.trim(), kind, sha256: sha256.trim() })
          }
        },
        editor.mode === 'edit' ? t('save') : t('panelAdd')
      )
    ],
    children: h(
      Fragment,
      null,
      h(SegmentedControl<SourceEditorKind>, {
        id: 'source-editor-kind',
        value: kind,
        options: [
          { value: 'git', label: t('editorKindGit') },
          { value: 'archive', label: t('editorKindArchive') },
          { value: 'local', label: t('editorKindLocal') }
        ],
        label: title,
        disabled: props.busy,
        className: formCss.segSelf,
        onChange: setKind
      }),
      editor.mode === 'edit' ? h('div', { className: formCss.field }, h('span', null, t('sourceIdPh')), h('div', { className: formCss.readonly, title: t('idFixed') }, id)) : null,
      field(urlLabel, h('input', { placeholder: urlEg, value: url, 'aria-label': urlLabel, onChange: (event: { target: HTMLInputElement }) => setUrl(event.target.value) })),
      kind === 'git'
        ? field(
            t('branchPh'),
            h('input', { placeholder: t('branchEg'), value: branch, 'aria-label': t('branchPh'), onChange: (event: { target: HTMLInputElement }) => setBranch(event.target.value) })
          )
        : null,
      kind === 'archive'
        ? field(
            'SHA256',
            h('input', { placeholder: t('sha256Ph'), value: sha256, 'aria-label': 'SHA256', onChange: (event: { target: HTMLInputElement }) => setSha256(event.target.value) })
          )
        : null,
      // Scope is fixed once a source exists: the acquisition path it was
      // registered with decides whether its suites are user- or locally-scoped.
      editor.mode === 'edit'
        ? h(
            'div',
            { className: formCss.field },
            h('span', null, t('editorScope')),
            h(
              'div',
              { className: formCss.readonly },
              `${editor.source.local === true ? t('editorScopeLocal') : t('editorScopeUser')} · ${editor.source.suiteIds.length} ${t('sourceSuiteUnit')}`
            )
          )
        : null
    )
  })
}
