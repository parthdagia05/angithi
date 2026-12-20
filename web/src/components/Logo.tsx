import { useId } from 'react';

/** Angithi mark: a brazier (the angithi itself) with a layered, flickering flame and a few sparks. */
export default function Logo({ size = 44, animated = true }: { size?: number; animated?: boolean }) {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `${n}-${id}`;
  return (
    <svg className={'logo-mark' + (animated ? ' live' : '')} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Angithi">
      <defs>
        <linearGradient id={u('tile')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b1c12" /><stop offset="1" stopColor="#0d0907" />
        </linearGradient>
        <radialGradient id={u('halo')} cx="32" cy="36" r="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff8a3a" stopOpacity=".6" /><stop offset=".55" stopColor="#ff6a1f" stopOpacity=".14" /><stop offset="1" stopColor="#ff6a1f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={u('outer')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#d9340f" /><stop offset=".55" stopColor="#ff7a1c" /><stop offset="1" stopColor="#ffb347" />
        </linearGradient>
        <linearGradient id={u('mid')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff8a1f" /><stop offset="1" stopColor="#ffd25e" />
        </linearGradient>
        <linearGradient id={u('core')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ffe27a" /><stop offset="1" stopColor="#fffbe8" />
        </linearGradient>
        <linearGradient id={u('bowl')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1b110a" /><stop offset=".3" stopColor="#6b5039" /><stop offset=".55" stopColor="#3b2a1d" /><stop offset="1" stopColor="#140c07" />
        </linearGradient>
        <radialGradient id={u('coal')} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffb25c" /><stop offset=".6" stopColor="#ff5a14" /><stop offset="1" stopColor="#7a1d06" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="17" fill={`url(#${u('tile')})`} />
      <rect x="1" y="1" width="62" height="62" rx="17" fill={`url(#${u('halo')})`} />
      <rect x="1.5" y="1.5" width="61" height="61" rx="16.5" fill="none" stroke="#ffe2c2" strokeOpacity=".14" />
      {/* coals inside the bowl */}
      <ellipse cx="32" cy="44" rx="19" ry="4" fill="#1a0f08" />
      <ellipse cx="32" cy="44" rx="15" ry="2.8" fill={`url(#${u('coal')})`} />
      {/* flame: outer, middle, core */}
      <g className="flame">
        <path fill={`url(#${u('outer')})`} d="M32 6C33 14 42 19 43 30C44 39 38 45 32 45C26 45 20 39 21 31C21.5 26 24 22 27 19C27 24 28.5 26 31 27C30 19 30 12 32 6Z" />
        <path className="flame-mid" fill={`url(#${u('mid')})`} d="M32 16C33 22 39 26 39.5 33C40 39 36 43.5 32 43.5C28 43.5 24.5 39 25 34C25.3 30 27.5 27.5 29 25.5C29.5 28 30.5 29 31.5 29.5C31 24 31 20 32 16Z" />
        <path className="flame-core" fill={`url(#${u('core')})`} d="M32 28C33 31 36 33 36 37C36 40.5 34 42.5 32 42.5C30 42.5 28 40.5 28 37.5C28 34.5 30.5 32.5 32 28Z" />
      </g>
      {/* bowl body hides the base of the flame */}
      <path d="M11.5 44H52.5C52.5 53 44.5 58.5 32 58.5C19.5 58.5 11.5 53 11.5 44Z" fill={`url(#${u('bowl')})`} />
      <path d="M11.5 44H52.5" stroke="#d9b48a" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M16 49.5C21 54 27 55.4 32 55.4" stroke="#fff" strokeOpacity=".12" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {/* sparks */}
      <g fill="#ffc067">
        <circle className="spark s1" cx="22" cy="24" r="1" /><circle className="spark s2" cx="43" cy="20" r=".9" /><circle className="spark s3" cx="35" cy="12" r=".8" />
      </g>
    </svg>
  );
}
