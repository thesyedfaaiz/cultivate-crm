import { divIcon } from 'leaflet'
import { PIN_TONES, type PinTone } from './mapTheme'

const WIDTH = 28
const HEIGHT = 38
/** Room around the teardrop so the coloured bloom is not clipped. */
const PAD = 12

/** Teardrop outline, inset by the stroke width so the border is not clipped. */
const PIN_PATH =
  'M14 1C7.1 1 1.5 6.6 1.5 13.5c0 9 12.5 23 12.5 23s12.5-14 12.5-23C26.5 6.6 20.9 1 14 1z'

let pinSeq = 0

function escapeText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Leaflet's default marker images break under bundlers and cannot be themed,
 * so pins are inline SVG. The body is a bright-to-deep gradient with a light
 * rim, a specular highlight, and a dark lens, plus a soft bloom in the same
 * hue. The anchor sits at the tip of the teardrop.
 */
export function brandPin(tone: PinTone = 'forest', label?: string, theme: 'light' | 'dark' = 'dark') {
  const { from, to, glow } = PIN_TONES[tone]
  const id = `c-pin-${++pinSeq}`
  const boxW = WIDTH + PAD * 2
  const boxH = HEIGHT + PAD * 2
  const glowOpacity = theme === 'dark' ? 0.9 : 0.5
  const blur = theme === 'dark' ? 2.6 : 1.7

  const lens = label
    ? `<text x="14" y="17" text-anchor="middle" font-size="10" font-weight="700" fill="#07110c" font-family="inherit">${escapeText(label)}</text>`
    : `<circle cx="14" cy="13.2" r="4.15" fill="#07110c" />
       <circle cx="14" cy="13.2" r="4.15" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.7" />`

  return divIcon({
    className: 'cultivate-pin',
    html: `<svg width="${boxW}" height="${boxH}" viewBox="0 0 ${boxW} ${boxH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${id}-fill" x1="14" y1="1" x2="14" y2="37" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${from}" />
          <stop offset="100%" stop-color="${to}" />
        </linearGradient>
        <filter id="${id}-glow" x="-60%" y="-40%" width="220%" height="180%">
          <feGaussianBlur stdDeviation="${blur}" />
        </filter>
      </defs>
      <g transform="translate(${PAD} ${PAD})">
        <path d="${PIN_PATH}" fill="${glow}" opacity="${glowOpacity}" filter="url(#${id}-glow)" />
        <path d="${PIN_PATH}" fill="url(#${id}-fill)" stroke="rgba(255,255,255,0.55)" stroke-width="1" stroke-linejoin="round" />
        <ellipse cx="10.2" cy="8.6" rx="3.4" ry="1.7" fill="#ffffff" opacity="0.62" transform="rotate(-28 10.2 8.6)" />
        ${lens}
      </g>
    </svg>`,
    iconSize: [boxW, boxH],
    iconAnchor: [boxW / 2, PAD + 36.5],
    popupAnchor: [0, -(HEIGHT - 2)],
  })
}
