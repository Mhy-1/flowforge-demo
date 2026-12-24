import type { Simulation } from '@/lib/fulfillment/engine';
import { sku } from '@/lib/fulfillment/orders';

export function ParcelArt({ sim: { input, shipment, status } }: { sim: Simulation }) {
  const colors =
    input.stock < input.qty
      ? ['#eacda3', '#C49F78', '#917457', '#be7b2c']
      : ['#ffdcc1', '#efaf80', '#cf8053', '#f45b22'];
  return (
    <svg
      className={'parcelPic ' + status}
      style={{ direction: 'ltr' }}
      aria-hidden="true"
      viewBox="0 0 430 267"
      fill="none"
    >
      <defs>
        <linearGradient id="top" x2="0.9" y2="1">
          <stop stopColor="#fff6e9" />
          <stop offset="1" stopColor={colors[0]} />
        </linearGradient>
        <linearGradient id="side" x1="0" x2="1" y2=".22">
          <stop stopColor={colors[1]} />
          <stop offset="1" stopColor="#ffd0a2" />
        </linearGradient>
        <linearGradient id="end">
          <stop stopColor={colors[2]} />
          <stop offset="1" stopColor="#eca56f" />
        </linearGradient>
        <pattern id="bar" width="8" height="16" patternUnits="userSpaceOnUse">
          <path stroke="#152a40" strokeWidth="1.5" d="M1 0v16m3-16v16m1-16v16" />
          <path stroke="#152a40" d="M7 0v16" />
        </pattern>
        <filter id="blur">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <g opacity=".28" stroke="#b7c0c7" strokeWidth="1" strokeDasharray="3 4">
        <path d="M8 183L305 39M99 246L426 84M12 94L307 237M116 39L410 181" />
      </g>
      <path d="M81 173l136 73 161-62-128-76z" fill="#070811" opacity=".68" filter="url(#blur)" />
      <g className="parcelBody" stroke="#723d1f" strokeWidth=".9" strokeLinejoin="round">
        <path d="M90 81l139 66v99L90 177Z" fill="url(#side)" />
        <path d="M229 147L344 91v98L229 246z" fill="url(#end)" />
        <path d="M90 81l117-54 137 64-115 56z" fill="url(#top)" />
        <path d="M148 54l138 65v29l-5-2-6 6-6-1-6 6-3-1v-25L123 66Z" fill={colors[3]} stroke="none" />
        <path d="M136 60l138 65v28" stroke="#954222" strokeWidth="1" opacity=".6" />
        <path d="M90 81l139 66 115-56" stroke="#fff7e0" strokeWidth="1.5" opacity=".9" />
        <path d="M229 147v98" stroke="#885035" />
      </g>
      <g transform="matrix(1 .49 0 1 104 126)">
        <rect width="72" height="36" fill="#fff8e9" rx="1" />
        <rect x="5" y="5" width="62" height="15" fill="url(#bar)" />
        <text x="5" y="31" fill="#182d40" fontFamily="Mono" fontSize="11">
          {shipment ?? input.id}
        </text>
      </g>
      <g transform="matrix(1 -.49 0 1 303 135)" fill="#63371f">
        <path d="m0 10 6-10 6 10h-4v15H4V10Zm15 0 6-10 6 10h-4v15h-4V10zM0 28h28v3H0z" />
      </g>
      {/* The carrier label exists only once a shipment does. Until then the box shows its empty slot. */}
      {shipment ? (
        <g className="carrierLabel">
          <g transform="matrix(.94 .44 -.84 .4 216 51)">
            <rect width="80" height="45" rx="1" fill="white" stroke="#c9b69f" />
            <path d="M5 6h46M5 12h55M5 18h28" stroke="#4f545b" strokeWidth="2" />
            <rect x="5" y="25" width="34" height="13" fill="url(#bar)" />
            <rect x="61" y="26" width="12" height="12" fill="#263a48" />
            <path className="scanBeam" d="M0 0v45" stroke="#12a678" strokeWidth="3" />
          </g>
        </g>
      ) : (
        <g className="labelSlot" transform="matrix(.94 .44 -.84 .4 216 51)">
          <rect width="80" height="45" rx="2" />
          {status === 'failed' && <path d="m31 13 18 19m0-19L31 32" />}
        </g>
      )}
      <g fill="#bec4d7" fontFamily="Mono" fontSize="15">
        <path d="M294 58h29l19-20h68M123 193H90l-20 18H16" stroke="#9098b3" fill="none" />
        <circle r="3" cx="294" cy="58" />
        <circle r="3" cx="123" cy="193" />
        <text x="349" y="31">
          {sku(input)}
        </text>
        <text x="16" y="229" direction="ltr">
          {String(input.qty).padStart(2, '0')}
          {input.qty === 1 ? ' PC' : ' PCS'}
        </text>
      </g>
    </svg>
  );
}
