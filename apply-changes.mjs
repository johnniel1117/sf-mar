// Usage: node update-accrual-report.mjs components/tabs/YourAccrualReportTab.tsx
import { readFileSync, writeFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) throw new Error('Pass the path to your Accrual Report file')
const original = readFileSync(file, 'utf8')
let src = original.replace(/\r\n/g, '\n')
if (src.includes('const PANEL_BG')) throw new Error('Already updated, nothing changed')

function step(name, find, make) {
  if (!(typeof find === 'string' ? src.includes(find) : find.test(src))) throw new Error(`Could not find the ${name}, nothing changed`)
  src = src.replace(find, make)
}

step('surface color', /\bsurface:\s+'#161B22'/, () => "surface:      'rgba(255,255,255,0.035)'")
step('border color', /\bborder:\s+'#30363D'/, () => "border:       'rgba(255,255,255,0.12)'")
step('divider color', /\bdivider:\s+'#21262D'/, () => "divider:      'rgba(255,255,255,0.07)'")
step('accent color', /\baccent:\s+'#9d7bf8'/i, () => "accent:       '#FFFFFF'")
step('focus color', /\binputFocus:\s+'#1F6FEB'/, () => "inputFocus:   '#FFFFFF'")
step('even stripe', /\bstripeEven:\s+'#161B22'/, () => "stripeEven:   'rgba(255,255,255,0.035)'")
step('odd stripe', /\bstripeOdd:\s+'#0D1117'/, () => "stripeOdd:    'transparent'")

step('Types heading', '// ── Types', () => `const PANEL_BG =
  'radial-gradient(90% 55% at 0% 0%, rgba(157,123,248,0.16), transparent 70%), radial-gradient(70% 45% at 100% 0%, rgba(96,165,250,0.12), transparent 70%), #0D1117'

// ── Types`)

step('outer background', 'min-h-full flex flex-col" style={{ background: C.bg }}', () => 'min-h-full flex flex-col" style={{ background: PANEL_BG }}')
step('sticky header', /background: C\.bg,(\s*)borderBottom: isHeaderCompact \? `/,
  "background: isHeaderCompact ? 'rgba(13,17,23,0.9)' : 'transparent',$1backdropFilter: 'blur(16px)',$1borderBottom: isHeaderCompact ? `")
step('search row', /background: C\.bg,(\s*)borderBottom: isHeaderCompact \? 'none'/,
  "background: 'transparent',$1borderBottom: isHeaderCompact ? 'none'")

// The month list needs a solid color or its options can turn unreadable
step('month picker', 'style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.textSilver }}',
  () => "style={{ background: '#161B22', border: `1px solid ${C.border}`, color: C.textSilver }}")
step('list header', 'background: `${C.surface}80`', () => "background: 'rgba(255,255,255,0.04)'")

writeFileSync(file + '.bak', original)
writeFileSync(file, src)
console.log('Updated. Backup saved to ' + file + '.bak')