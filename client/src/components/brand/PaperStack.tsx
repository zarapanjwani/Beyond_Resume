import { cx } from '@/utils/format';

/**
 * The house illustration: a resume, a match report and an offer letter fanned out on the desk,
 * the offer on top with a gilt seal. Pure SVG drawn from the product itself, so it needs no image
 * files, loads instantly and stays sharp at any size. Used on the auth pages and as the 3D hero's poster.
 */
export function PaperStack({ className, title = 'A resume, a match report and an offer letter' }: { className?: string; title?: string }) {
  const line = (x: number, y: number, w: number, o = 0.28) => <rect x={x} y={y} width={w} height="3.2" rx="1.6" fill="rgb(20 33 30)" opacity={o} />;
  return (
    <svg viewBox="0 0 420 360" className={cx('h-auto w-full', className)} role="img" aria-label={title}>
      <defs>
        <filter id="ps-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="rgb(8 16 14)" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* Resume, back left */}
      <g transform="rotate(-11 130 190)" filter="url(#ps-shadow)">
        <rect x="40" y="56" width="190" height="250" rx="6" fill="#F7F7F4" />
        <rect x="58" y="76" width="70" height="7" rx="3.5" fill="rgb(22 48 43)" />
        {line(58, 92, 110)}
        <rect x="58" y="112" width="154" height="1" fill="rgb(184 148 62)" opacity=".7" />
        {line(58, 124, 150)}{line(58, 134, 132)}{line(58, 144, 142)}
        <rect x="58" y="164" width="44" height="5" rx="2.5" fill="rgb(22 48 43)" opacity=".75" />
        {line(58, 178, 146)}{line(58, 188, 120)}{line(58, 198, 138)}
        <rect x="58" y="218" width="44" height="5" rx="2.5" fill="rgb(22 48 43)" opacity=".75" />
        {[58, 92, 126, 160].map((x) => <rect key={x} x={x} y="232" width="28" height="11" rx="5.5" fill="rgb(228 236 233)" />)}
      </g>

      {/* Match report, back right */}
      <g transform="rotate(9 300 180)" filter="url(#ps-shadow)">
        <rect x="200" y="50" width="180" height="236" rx="6" fill="#FFFFFF" />
        <circle cx="290" cy="120" r="38" fill="none" stroke="rgb(240 240 235)" strokeWidth="9" />
        <circle cx="290" cy="120" r="38" fill="none" stroke="rgb(40 102 60)" strokeWidth="9" strokeDasharray="239" strokeDashoffset="62" strokeLinecap="round" transform="rotate(-90 290 120)" />
        <text x="290" y="128" textAnchor="middle" fontFamily="Libre Caslon Display, Georgia, serif" fontSize="26" fill="rgb(20 33 30)">74</text>
        {[184, 202, 220, 238].map((y, i) => (
          <g key={y}>
            {line(220, y, 52, 0.3)}
            <rect x="282" y={y} width="78" height="3.2" rx="1.6" fill="rgb(240 240 235)" />
            <rect x="282" y={y} width={[66, 48, 58, 30][i]} height="3.2" rx="1.6" fill={i === 3 ? 'rgb(146 92 14)' : 'rgb(22 48 43)'} />
          </g>
        ))}
      </g>

      {/* Offer letter, on top */}
      <g transform="rotate(-2 215 200)" filter="url(#ps-shadow)">
        <rect x="112" y="96" width="206" height="248" rx="6" fill="#FFFFFF" />
        <rect x="118" y="102" width="194" height="236" rx="3" fill="none" stroke="rgb(184 148 62)" strokeWidth="1" opacity=".75" />
        <text x="215" y="140" textAnchor="middle" fontFamily="Libre Caslon Display, Georgia, serif" fontSize="19" fill="rgb(22 48 43)">Offer of Employment</text>
        <rect x="165" y="150" width="100" height="1" fill="rgb(184 148 62)" />
        {line(136, 170, 158)}{line(136, 180, 150)}{line(136, 190, 160)}{line(136, 200, 118)}
        {line(136, 220, 154)}{line(136, 230, 140)}
        <path d="M140 286 q12 -14 22 0 t22 -2 t18 4" fill="none" stroke="rgb(22 48 43)" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="136" y="296" width="74" height="1" fill="rgb(20 33 30)" opacity=".3" />
        {/* Gilt seal */}
        <g transform="translate(268 284)">
          <circle r="25" fill="rgb(184 148 62)" />
          <circle r="20" fill="none" stroke="#FFFFFF" strokeOpacity=".6" strokeWidth="1" />
          <circle r="16.5" fill="none" stroke="#FFFFFF" strokeOpacity=".35" strokeWidth=".8" strokeDasharray="2 2.5" />
          <path d="M-7 0.5 L-2 5.5 L8 -5" fill="none" stroke="rgb(22 48 43)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M-14 20 L-20 38 L-11 33 L-6 41 L-2 22 Z M14 20 L20 38 L11 33 L6 41 L2 22 Z" fill="rgb(122 46 46)" />
        </g>
      </g>
    </svg>
  );
}
