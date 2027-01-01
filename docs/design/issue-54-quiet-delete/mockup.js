// Only for the mockups: tabs, the "⋯" menu and the confirm dialog react to clicks and keys.
const $ = (selector) => document.querySelector(selector)
const dialog = $('.backdrop')
const menuButton = $('#more')
const menu = $('.menu')
let returnTo = null

function setMenu(open) {
  menu.hidden = !open
  menuButton.setAttribute('aria-expanded', String(open))
  if (open) menu.querySelector('button').focus()
}

function setDialog(open) {
  dialog.hidden = !open
  $('#page').inert = open
  if (open) $('#keep').focus()
  else returnTo?.focus()
}

menuButton?.addEventListener('click', () => setMenu(menu.hidden))

for (const button of document.querySelectorAll('[data-delete]')) {
  button.addEventListener('click', () => {
    // The menu entry is gone after the click, so the focus goes back to "⋯".
    returnTo = menuButton ?? button
    if (menuButton) setMenu(false)
    setDialog(true)
  })
}
for (const button of document.querySelectorAll('.dialog button')) {
  button.addEventListener('click', () => setDialog(false))
}

document.addEventListener('click', (event) => {
  if (menu && !menu.hidden && !event.target.closest('.menu-wrap')) setMenu(false)
})
document.addEventListener('keydown', (event) => {
  // Tab closes the menu and moves on from "⋯", so the menu never stays open behind the focus.
  if (event.key === 'Tab' && menu && !menu.hidden) {
    menuButton.focus()
    setMenu(false)
  }
  if (event.key !== 'Escape') return
  if (dialog && !dialog.hidden) setDialog(false)
  else if (menu && !menu.hidden) {
    setMenu(false)
    menuButton.focus()
  }
})

const tabs = [...document.querySelectorAll('.tabs button')]
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => {
    tabs.forEach((other) => other.setAttribute('aria-selected', String(other === tab)))
    document.querySelectorAll('.panel').forEach((panel, i) => (panel.hidden = i !== index))
  })
})
