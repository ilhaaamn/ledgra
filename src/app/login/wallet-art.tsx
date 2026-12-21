export function WalletArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 440 334" className="w-24 md:w-full" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <path id="spark" d="M0 -22 Q3 -3 18 0 Q3 3 0 22 Q-3 3 -18 0 Q-3 -3 0 -22Z" />
        <g id="coin">
          <ellipse cx="5" cy="4" rx="30" ry="36" fill="#ee9228"/>
          <ellipse rx="30" ry="36" fill="#ffdb48"/>
          <ellipse rx="22" ry="28" strokeWidth="2.5"/>
          <path d="M7 -10 C-5 -18 -15 -3 0 0 S5 19 -8 10 M0 -17 V17" strokeWidth="4"/>
        </g>
      </defs>
      <ellipse cx="224" cy="310" rx="103" ry="9" fill="currentColor" stroke="none"/>
      <use href="#spark" transform="translate(80 73) rotate(10)" fill="#fff9ed"/>
      <use href="#spark" transform="translate(385 228) scale(.9)" fill="#fff9ed"/>
      <use href="#spark" transform="translate(327 26) scale(.5)" fill="currentColor"/>
      <use href="#spark" transform="translate(48 187) scale(.45)" fill="currentColor"/>
      <use href="#coin" transform="translate(368 90) rotate(27)"/>
      <use href="#coin" transform="translate(66 254) rotate(-28) scale(.82)"/>
      <path d="M397 45 l10 -13 M408 58 l16 -4 M27 231 l-12 -5 M34 218 l-8 -11 M112 43 l-12 -19 M130 34 l-4 -21"/>
      <g transform="rotate(-10 220 178)">
        <path d="M107 138 Q106 118 128 114 L299 91 Q318 88 318 109 V230 H107Z" fill="#e4427f"/>
        <g transform="rotate(25 237 123)">
          <rect x="198" y="32" width="96" height="163" rx="6" fill="#43d5b4"/>
          <path d="M210 147 V54 Q221 54 221 44 H271 Q271 55 282 55 V147" strokeWidth="3"/>
          <circle cx="246" cy="63" r="5" fill="currentColor"/>
          <circle cx="246" cy="111" r="27" fill="#88f1bf" strokeWidth="3"/>
        </g>
        <g transform="rotate(-13 202 116)">
          <rect x="149" y="28" width="102" height="159" rx="6" fill="#56deb1"/>
          <path d="M161 148 V52 Q173 52 173 40 H227 Q227 52 239 52 V148" strokeWidth="3"/>
          <circle cx="200" cy="59" r="5" fill="currentColor"/>
          <circle cx="200" cy="107" r="28" fill="#acfac6" strokeWidth="3"/>
          <path d="M208 96 C195 88 184 103 200 107 S205 126 191 117 M200 89 V125" strokeWidth="4"/>
        </g>
        <path d="M107 134 Q108 151 129 151 H315 Q337 151 337 171 V258 Q337 278 317 278 H136 Q107 278 107 251Z" fill="currentColor"/>
        <path d="M107 132 Q108 145 126 145 H308 Q330 145 330 165 V250 Q330 270 310 270 H129 Q107 270 107 247Z" fill="#ff76a9"/>
        <path d="M127 158 H304 Q317 158 317 170 V243 Q317 257 304 257 H133 Q120 257 120 244 V160" strokeWidth="2.5" strokeDasharray="6 7"/>
        <path d="M342 184 H295 A24 24 0 0 0 295 232 H342Z" fill="#ffdb48"/>
        <circle cx="296" cy="208" r="9" fill="#fff8eb"/>
        <g fill="currentColor" stroke="none">
          <ellipse cx="174" cy="197" rx="7" ry="14"/>
          <ellipse cx="230" cy="197" rx="7" ry="14"/>
          <ellipse cx="158" cy="217" rx="11" ry="6" fill="#f44378"/>
          <ellipse cx="245" cy="217" rx="11" ry="6" fill="#f44378"/>
        </g>
        <path d="M178 219 Q202 248 226 219 M174 222 l7 -6 M223 216 l7 6"/>
      </g>
    </svg>
  )
}
