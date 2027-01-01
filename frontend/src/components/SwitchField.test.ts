import { describe, expect, it } from 'vitest'
import { mountWithPrimeVue } from '../test/mountWithPrimeVue'
import SwitchField from './SwitchField.vue'

function mountSwitch(props: Record<string, unknown> = {}) {
  return mountWithPrimeVue(SwitchField, {
    props: { modelValue: false, id: 'meal-prep', label: 'Meal prep', hint: 'Turn on if the dish is good to cook ahead.', ...props },
  })
}

describe('SwitchField', () => {
  it('renders a native switch with the name and the hint as one label (scenario "Name and hint for screen readers")', () => {
    const wrapper = mountSwitch()

    const input = wrapper.get('input[type="checkbox"]')
    expect(input.attributes('role')).toBe('switch')
    expect(input.attributes('id')).toBe('meal-prep')
    const nameId = input.attributes('aria-labelledby')
    const hintId = input.attributes('aria-describedby')
    expect(wrapper.get(`#${nameId}`).text()).toBe('Meal prep')
    expect(wrapper.get(`#${hintId}`).text()).toBe('Turn on if the dish is good to cook ahead.')
    // The name and the hint are inside the label, so a click or tap on them toggles.
    const label = wrapper.get('label[for="meal-prep"]')
    expect(label.find(`#${nameId}`).exists()).toBe(true)
    expect(label.find(`#${hintId}`).exists()).toBe(true)
  })

  it('shows the state and emits update:modelValue when the switch changes', async () => {
    const wrapper = mountSwitch()
    const input = wrapper.get('input[type="checkbox"]')
    expect((input.element as HTMLInputElement).checked).toBe(false)

    await input.setValue(true)

    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })

  it('puts the switch at the right edge when atEnd is set', () => {
    const wrapper = mountSwitch({ atEnd: true })

    expect(wrapper.get('.switch-field').classes()).toContain('at-end')
    const children = wrapper.get('.switch-field').findAll('input, label')
    expect(children.map((node) => node.element.tagName)).toEqual(['LABEL', 'INPUT'])
  })
})
