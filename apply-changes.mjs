import { readFileSync, writeFileSync } from 'node:fs'

const file = process.argv[2] ?? 'components/OutboundAnalytics.tsx'
const original = readFileSync(file, 'utf8')
let s = original.replace(/\r\n/g, '\n')

function edit(name, re, to) {
  if (!re.test(s)) throw new Error('Not found, nothing written: ' + name)
  s = s.replace(re, to)
}

edit('width state', /const \[width, setWidth\]\s*=\s*useState\(0\)/,
  m => m + '\n  const [height, setHeight] = useState(0)')
edit('resize observer', /const ro = new ResizeObserver\(\(\[e\]\) => setWidth\(e\.contentRect\.width\)\)/,
  'const ro = new ResizeObserver(([e]) => { setWidth(e.contentRect.width); setHeight(e.contentRect.height) })')
edit('chart height', /const H\s*=\s*width < 480 \? \d+ : \d+/, 'const H = Math.max(height, 180)')
edit('chart wrapper', /<div ref=\{wrapRef\} className="[^"]*">/,
  '<div ref={wrapRef} className="relative w-full flex-1 min-h-[180px]">')
edit('chart svg', /className="block touch-none cursor-pointer"/, 'className="absolute left-0 top-0 touch-none cursor-pointer"')
edit('tab wrapper', /<div data-motion key=\{activeTab\}/, m => m + ' className="lg:h-full"')
edit('overview', /(activeTab === 'overview' && \(\s*<div className=")([^"]*)"/, '$1$2 lg:h-full"')
edit('grid', /lg:grid-cols-2 gap-4 sm:gap-6 items-stretch/, m => m + ' lg:h-full')
edit('table card', /min-h-0 flex-1 rounded-2xl sm:rounded-3xl overflow-hidden/, m => m + ' flex flex-col')
edit('table body', /<div>(\s*\{\[\.\.\.monthlyBreakdown\])/, '<div className="flex-1 flex flex-col">$1')
edit('table rows', /className="grid grid-cols-6 gap-1 (py-[^"]*)"(\s*style=\{\{\s*borderBottom: `1px solid \$\{C\.divider\}`,\s*background: isCurr)/,
  'className="grid grid-cols-6 gap-1 flex-1 items-center $1"$2')

writeFileSync(file + '.before-fill', original)
writeFileSync(file, s)
console.log('Updated ' + file)