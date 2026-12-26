import { runtime } from './runtime.js'
import { DS_CSS, installCss } from './styles.js'
import { labelsEn, labelsZh } from './labels.js'
import { StudioView } from './studio-view.js'
import { SettingsView } from './settings.js'

export const inject = ['slots']

class StudioBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    try { console.error('Design Studio render error', error, info) } catch (_) {}
  }

  render() {
    const error = this.state.error
    if (error) {
      const text = String((error && error.stack) || error || 'unknown error')
      return h(
        'div',
        { className: 'ds-empty', style: { display: 'block', padding: '18px' } },
        h('div', { className: 'ds-hint' }, 'Design Studio failed to render. This is a bug — the error is below.'),
        h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '11px', maxHeight: '320px', overflow: 'auto' } }, text),
      )
    }
    // Keyed by conversation: retained Studio choices are per conversation, so another conversation
    // must mount a fresh view that reads its own.
    return h(StudioView, { ...this.props, key: String((this.props && this.props.sessionId) || '') })
  }
}

export function apply(ctx) {
  const slots = ctx.slots
  if (slots === undefined) return

  runtime.ctx = ctx

  // Optional locale seat: the tab/section labels follow the active language
  // without a remount. The rest of the studio UI is English-only.
  let t = (key) => labelsEn[key] || key
  const locale = ctx.get('locale')
  if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
    ctx.effect(() => locale.register('dsh-design-studio', 'en', labelsEn))
    ctx.effect(() => locale.register('dsh-design-studio', 'zh', labelsZh))
    t = locale.bind('dsh-design-studio')
  }
  runtime.t = t

  // One style tag for the plugin's classes; owned by apply(), not the factory.
  if (typeof document !== 'undefined') {
    ctx.effect(() => installCss(DS_CSS))
  }

  slots.inject('conversation.view', () =>
    slots.register({
      name: 'conversation.view',
      id: 'design-studio',
      order: 20,
      label: () => t('tab.designStudio'),
    }, StudioBoundary),
  )



  slots.inject('settings.section', () =>
    slots.register({ name: 'settings.section', id: 'design-studio', order: 25, label: () => t('section.designStudio') }, SettingsView),
  )
}
