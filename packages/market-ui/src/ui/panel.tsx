/**
 * Shared panel building blocks for the plugin workspace surfaces.
 *
 * Everything a workspace panel repeats lives here: the header, the trailing
 * header commands, the busy indicator, the entry editor modal, the
 * danger-confirm modal, and the source badge. The pieces are intentionally
 * small and prop-driven so a panel composes them instead of re-implementing the
 * geometry.
 * @module client/ui/panel
 */
import { createElement as h, useEffect, useState, type ReactNode } from 'react'
import { Button, IconLoadingOutlineMedium, IconRefreshOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives'
import css from './panel.module.css'
import cardCss from './resource-card.module.css'
import formCss from './form.module.css'
import { AddEntryMenu, type AddFormSubmenuItem } from './AddEntryMenu.js'
import { beginBusyOperation } from './busy-operation.js'
import { CodeEditor } from './CodeEditor.js'
import { DetailModal, FormDialog } from './DetailModal.js'
import { MarkdownDocument } from './MarkdownDocument.js'
import type { Translate } from '../i18n.js'
import { clientErrorMessage } from './error-message.js'

/** The trailing header commands have one position and one visual treatment. */
export function PanelActions(props: {
  addLabel?: string
  onAdd?: (() => void) | undefined
  formItems?: readonly AddFormSubmenuItem[] | undefined
  onStartChat?: (() => void) | undefined
  createByFormLabel?: string | undefined
  createViaChatLabel?: string | undefined
  chatMenuHint?: string | undefined
  refreshLabel?: string
  onRefresh?: () => void
  /**
   * One extra action, already shaped as a 24px icon button by the caller.
   *
   * It holds the surface's own AI action, which is a row-level idea rather than a shared one,
   * so the shared component carries the slot and the caller carries the behaviour.
   */
  extra?: ReactNode
  busy?: boolean
}): ReactNode {
  // Flat 24px icon buttons, the same geometry as the actions inside a card: the
  // header holds two icons instead of a text button, so its width no longer
  // changes with the language. The labels move to `title` and `aria-label`.
  return h(
    'div',
    { className: css.headerActions },
    props.extra,
    props.onAdd === undefined && props.formItems === undefined && props.onStartChat === undefined
      ? null
      : h(AddEntryMenu, {
          addLabel: props.addLabel ?? '',
          onAddForm: props.onAdd,
          formItems: props.formItems,
          onStartChat: props.onStartChat,
          createByFormLabel: props.createByFormLabel,
          createViaChatLabel: props.createViaChatLabel,
          menuHint: props.chatMenuHint,
          busy: props.busy
        }),
    props.onRefresh === undefined
      ? null
      : h(
          'button',
          { type: 'button', className: cardCss.iconBtn, disabled: props.busy, title: props.refreshLabel, 'aria-label': props.refreshLabel, onClick: props.onRefresh },
          h(IconRefreshOutlineMedium, { size: 16 })
        )
  )
}

/**
 * Shared heading geometry for all resource tabs.
 *
 * A panel whose tab row already names it drops the heading and keeps the
 * description, which is the part that says something the tab does not.
 */
export function PanelHeader(props: { title?: string; subtitle?: string; actions?: ReactNode }): ReactNode {
  // Without a heading the row holds one line, so the two-line floor it carries
  // for a title and its description would only leave a band of empty space.
  const compact = props.title === undefined && props.subtitle !== undefined
  return h(
    'header',
    { className: compact ? `${css.header} ${css.headerCompact}` : css.header, 'data-panel-header': true },
    h(
      'div',
      { className: css.headerText },
      props.title === undefined ? null : h('h2', { className: css.title }, props.title),
      props.subtitle === undefined ? null : h('p', { className: css.subtitle }, props.subtitle)
    ),
    props.actions === undefined ? null : h('div', { className: css.headerActions }, props.actions)
  )
}

/**
 * One sentence for a panel that could not read its data, with the retry beside it.
 *
 * Every panel that reads something can fail to read it, and before this each one
 * drew its own line: some as `role="alert"`, one as `role="status"`, some with a
 * title and the raw error after it, some with a retry and some without. The words
 * differ per panel because the cause does; everything around them does not.
 */
export function ReadFailed(props: { message: string; retryLabel: string; onRetry: () => void }): ReactNode {
  return h(
    'div',
    { className: css.readFailed, role: 'alert', 'data-read-failed': '' },
    h('span', { className: css.readFailedText }, props.message),
    h('button', { type: 'button', className: css.readFailedRetry, onClick: props.onRetry }, props.retryLabel)
  )
}

/**
 * Inline loading feedback, or a lease on the client's shared blocking overlay.
 * Overlay leases render no layout element and can span request + refresh work.
 */
export function BusyIndicator(props: { label?: string; overlay?: boolean }): ReactNode {
  if (props.overlay) return h(BusyLease)
  return h(
    'div',
    { className: css.busyLine, role: 'status' },
    h('span', { className: `${css.spinner} ${css.spinning}`, 'aria-hidden': true }, h(IconLoadingOutlineMedium)),
    props.label === undefined ? null : h('span', { className: css.busyLabel }, props.label)
  )
}

/** Hold the shared mask through local refresh/validation after the HTTP mutation finishes. */
function BusyLease(): ReactNode {
  useEffect(() => beginBusyOperation(), [])
  return null
}

/** Editor state for the shared entry editor modal. */
export interface PanelEditorState {
  /** 'create' starts a blank draft; 'edit' loads the entry's raw text. */
  mode: 'create' | 'edit'
  name: string
  id?: string
  path?: string
  text: string
  /** Show renderFields alone: the entry's body is not editable here. */
  routingOnly?: boolean
}

/** The shared Markdown entry editor: name (create only) + raw text. */
export function EntryEditorModal(props: {
  t: Translate
  open: boolean
  state: PanelEditorState | undefined
  title: string
  /** One line above the body: the segmented control that swaps edit and preview. */
  modeControl?: ReactNode
  nameLabel: string
  /** Placeholder for the name field; defaults to the label. */
  namePlaceholder?: string
  textLabel: string
  /** Shown opposite the dialog's buttons; says what happens after saving. */
  description?: string
  /** A short field that pairs with the name on the create row (e.g. argument hint). */
  renderNamePairField?: (text: string, onChange: (text: string) => void) => ReactNode
  /** True once the caller has switched the body to the rendered draft. */
  showPreview?: boolean
  busy?: boolean
  saveError?: string
  saveLabel?: string
  cancelLabel?: string
  renderFields?: (text: string, onChange: (text: string) => void) => ReactNode
  /**
   * A row above the document, used for the AI draft that fills it.
   *
   * A render prop like `renderFields`, because the draft replaces the editor's own draft
   * text: a node rendered once could not write into it.
   */
  onClose: () => void
  onSave: (state: PanelEditorState) => Promise<boolean>
}): ReactNode {
  const [draft, setDraft] = useState<PanelEditorState | undefined>(props.state)
  const [error, setError] = useState<string | undefined>(undefined)
  useEffect(() => {
    setDraft(props.state)
    setError(undefined)
  }, [props.state, props.open])
  if (!props.open || props.state === undefined) return null
  const current = draft ?? props.state
  const submit = (): void => {
    if (current.name.trim() === '') {
      setError(props.nameLabel)
      return
    }
    setError(undefined)
    void props
      .onSave({ ...current, name: current.name.trim() })
      .then(ok => {
        // A failed save keeps the modal open; the panel-level error strip also
        // carries the message, so only clear a stale inline validation error.
        if (ok) setError(undefined)
      })
      .catch(reason => setError(clientErrorMessage(props.t, reason)))
  }
  const nameControl = h('input', {
    value: current.name,
    disabled: props.busy,
    placeholder: props.namePlaceholder ?? props.nameLabel,
    'aria-label': props.nameLabel,
    onChange: (event: { target: HTMLInputElement }) => setDraft({ ...current, name: event.target.value })
  })
  return h(
    FormDialog,
    {
      onClose: () => {
        if (props.busy !== true) props.onClose()
      },
      size: 'lg',
      title: props.title,
      closeLabel: props.cancelLabel ?? '×',
      // What saving does belongs under the title; the footer carries only the
      // two buttons, and a refused save reports in the same block.
      ...(props.description === undefined ? {} : { description: props.description }),
      ...((error ?? props.saveError) === undefined ? {} : { alert: error ?? props.saveError }),
      actions: [
        h(Button, { key: 'cancel', variant: 'outline', disabled: props.busy, onClick: props.onClose }, props.cancelLabel ?? '×'),
        h(Button, { key: 'save', variant: 'primary', disabled: props.busy === true, onClick: submit }, props.saveLabel ?? '✓')
      ]
    },
    h(
      'div',
      { className: formCss.editorStack },
      // The identity row sits above the body: an entry's name is the one field
      // the document cannot supply. Paired fields (such as command argument-hint)
      // stay editable in edit mode when the body is editable.
      props.state.mode !== 'create'
        ? props.state.routingOnly === true || props.renderNamePairField === undefined
          ? null
          : props.renderNamePairField(current.text, text => setDraft({ ...current, text }))
        : props.renderNamePairField === undefined
          ? h('label', { className: formCss.field }, h('span', null, props.nameLabel), nameControl)
          : h(
              'div',
              { className: formCss.formGrid },
              h('label', { className: formCss.field }, h('span', null, props.nameLabel), nameControl),
              props.renderNamePairField(current.text, text => setDraft({ ...current, text }))
            ),
      props.renderFields?.(current.text, text => setDraft({ ...current, text })),
      // A routing-only editor exposes no document surface at all: the suite owns
      // the body, and the row's label would be a lie without an editor under it.
      props.state.routingOnly === true
        ? null
        : h(
            'div',
            { className: formCss.documentGroup },
            // The document's own row: its label with the view switch on the same
            // line, then one view at a time. Switching to the preview renders the
            // draft once; nothing re-renders while the author types in the editing view.
            props.modeControl === undefined && props.textLabel === undefined
              ? null
              : h('div', { className: formCss.rowHead }, props.textLabel === undefined ? null : h('span', null, props.textLabel), props.modeControl),
            props.showPreview === true
              ? h('div', { className: formCss.previewBox }, h(MarkdownDocument, { text: current.text, t: props.t }))
              : h(CodeEditor, {
                  value: current.text,
                  onChange: (text: string) => setDraft({ ...current, text }),
                  language: 'markdown',
                  label: props.textLabel,
                  disabled: props.busy,
                  minHeight: 300
                })
          )
    )
  )
}

/** Danger-confirm state for the shared confirm modal. */
export interface PanelConfirmState {
  title: string
  description?: string
  /** Optional per-confirm primary label override. */
  confirmLabel?: string
  /** Optional extra checkbox (e.g. "also delete local files"). */
  checkbox?: { label: string; checked: boolean }
  onConfirm: (checkboxChecked: boolean) => Promise<void> | void
}

/** The shared danger-confirm modal with an optional checkbox. */
export function ConfirmModal(props: { state: PanelConfirmState | undefined; confirmLabel: string; cancelLabel: string; busy?: boolean; onClose: () => void }): ReactNode {
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    setChecked(props.state?.checkbox?.checked === true)
  }, [props.state])
  if (props.state === undefined) return null
  const state = props.state
  return h(
    DetailModal,
    {
      open: true,
      onClose: props.onClose,
      title: state.title,
      ...(state.description === undefined ? {} : { description: state.description }),
      closeLabel: props.cancelLabel,
      // A confirmation is one sentence and one decision: the small frame, and
      // never the settings-sized frame a resource detail rides.
      size: 'sm',
      frame: false,
      actions: [
        h(Button, { key: 'cancel', variant: 'outline', onClick: props.onClose }, props.cancelLabel),
        h(
          Button,
          {
            key: 'confirm',
            variant: 'primary',
            disabled: props.busy === true,
            onClick: () => {
              void Promise.resolve(state.onConfirm(checked)).then(() => props.onClose())
            }
          },
          state.confirmLabel ?? props.confirmLabel
        )
      ]
    },
    props.state.checkbox === undefined
      ? null
      : h(
          'label',
          { className: css.confirmCheck },
          h('input', {
            type: 'checkbox',
            checked,
            onChange: (event: { target: HTMLInputElement }) => setChecked(event.target.checked)
          }),
          props.state.checkbox.label
        )
  )
}
