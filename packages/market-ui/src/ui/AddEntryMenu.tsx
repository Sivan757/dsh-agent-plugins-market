import { createElement as h, useState, type ReactNode } from 'react'
import { IconEditOutlineMedium, IconPlusOutlineMedium, IconSparkleMedium, Menu, type MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import cardCss from './resource-card.module.css'

/** One manual creation item (e.g. an instruction chain candidate). */
export interface AddFormSubmenuItem {
  id: string
  label: string
  onSelect: () => void
}

export interface AddEntryMenuProps {
  addLabel: string
  /** Opens the manual form / editor directly. */
  onAddForm?: (() => void) | undefined
  /** Optional submenu items when manual creation chooses among targets (e.g. Instructions). */
  formItems?: readonly AddFormSubmenuItem[] | undefined
  /** Launches a DSH conversation prefilled with a creation prompt. */
  onStartChat?: (() => void) | undefined
  createByFormLabel?: string | undefined
  createViaChatLabel?: string | undefined
  /** Optional non-interactive guidance label at the bottom of the menu. */
  menuHint?: string | undefined
  busy?: boolean | undefined
}

/**
 * Shared 24px `+` header button that offers "Create via form" / "Create via chat"
 * when conversational creation is available, falling back directly to `onAddForm`
 * (or the manual submenu) when absent.
 */
export function AddEntryMenu({
  addLabel,
  onAddForm,
  formItems,
  onStartChat,
  createByFormLabel = 'Create via form',
  createViaChatLabel = 'Create via chat',
  menuHint,
  busy
}: AddEntryMenuProps): ReactNode {
  const [open, setOpen] = useState(false)
  const hasManualItems = formItems !== undefined
  const manualAvailable = hasManualItems ? formItems.length > 0 : onAddForm !== undefined

  if (onStartChat === undefined) {
    if (hasManualItems) {
      return h(Menu, {
        open,
        onClose: () => setOpen(false),
        portal: true,
        compact: true,
        align: 'end',
        anchor: h(
          'button',
          {
            type: 'button',
            className: cardCss.iconBtn,
            title: addLabel,
            'aria-label': addLabel,
            'aria-haspopup': 'menu',
            'aria-expanded': open,
            disabled: busy === true || formItems.length === 0,
            onClick: () => setOpen(value => !value)
          },
          h(IconPlusOutlineMedium, { size: 16 })
        ),
        items: formItems.map(item => ({ id: item.id, label: item.label })),
        onSelect: (id: string) => {
          setOpen(false)
          formItems.find(item => item.id === id)?.onSelect()
        }
      })
    }
    if (onAddForm === undefined) return null
    return h(
      'button',
      { type: 'button', className: cardCss.iconBtn, disabled: busy, title: addLabel, 'aria-label': addLabel, onClick: onAddForm },
      h(IconPlusOutlineMedium, { size: 16 })
    )
  }

  const items: MenuEntry[] = []
  if (hasManualItems) {
    items.push({
      id: 'form',
      label: createByFormLabel,
      icon: h(IconEditOutlineMedium),
      disabled: formItems.length === 0,
      ...(formItems.length > 0 ? { submenu: formItems.map(item => ({ id: `form:${item.id}`, label: item.label })) } : {})
    })
  } else if (manualAvailable) {
    items.push({ id: 'form', label: createByFormLabel, icon: h(IconEditOutlineMedium) })
  }
  items.push({ id: 'chat', label: createViaChatLabel, icon: h(IconSparkleMedium) })
  if (menuHint !== undefined && menuHint !== '') {
    items.push({ type: 'separator', id: 'hint-sep' }, { type: 'label', id: 'hint', text: menuHint })
  }

  return h(Menu, {
    open,
    onClose: () => setOpen(false),
    portal: true,
    compact: true,
    align: 'end',
    anchor: h(
      'button',
      {
        type: 'button',
        className: cardCss.iconBtn,
        title: addLabel,
        'aria-label': addLabel,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        disabled: busy === true,
        onClick: () => setOpen(value => !value)
      },
      h(IconPlusOutlineMedium, { size: 16 })
    ),
    items,
    onSelect: (id: string) => {
      setOpen(false)
      if (id === 'chat') {
        onStartChat()
        return
      }
      if (id === 'form') {
        onAddForm?.()
        return
      }
      if (id.startsWith('form:')) {
        const subId = id.slice('form:'.length)
        formItems?.find(item => item.id === subId)?.onSelect()
      }
    }
  })
}
