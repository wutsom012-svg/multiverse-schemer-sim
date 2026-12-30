import {
  Archive,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Cpu,
  Feather,
  Image,
  Mountain,
  PackageMinus,
  PackagePlus,
  RefreshCw,
  SendHorizontal,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
  X,
  createElement,
  type IconNode,
} from 'lucide';

export const ICONS = {
  archive: Archive,
  arrowUpRight: ArrowUpRight,
  bookOpen: BookOpen,
  building: Building2,
  check: Check,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  compass: Compass,
  copy: Copy,
  cpu: Cpu,
  feather: Feather,
  image: Image,
  mountain: Mountain,
  packageMinus: PackageMinus,
  packagePlus: PackagePlus,
  refresh: RefreshCw,
  send: SendHorizontal,
  settings: SlidersHorizontal,
  sparkles: Sparkles,
  trash: Trash2,
  wifi: Wifi,
  wifiOff: WifiOff,
  close: X,
} as const;

export type IconName = keyof typeof ICONS;

/**
 * Renders a Lucide icon node into a crisp inline SVG markup string.
 * Zero emojis — all UI icons flow through this helper.
 */
export function iconSvg(name: IconName, size = 18, className = ''): string {
  const node: IconNode = ICONS[name];
  const el = createElement(node, {
    width: String(size),
    height: String(size),
    'stroke-width': '1.65',
    'aria-hidden': 'true',
    class: className ? `lucide-icon ${className}` : 'lucide-icon',
  });
  return el.outerHTML;
}
