(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLSprites = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const CHAR_SPRITE_SPECS = [
    // Heroes (blue team)
    'isagi', 'rin', 'nagi', 'bachira', 'chigiri', 'yukimiya', 'kurona', 'hiori',
    // Rivals (red team)
    'sae', 'shidou', 'reo', 'kunigami', 'barou', 'aiku', 'karasu', 'otoya',
    'aryu', 'tokimitsu', 'naruhaya',
    // Goalkeepers
    { key: 'gagamaru', awakenExt: 'webp' },
    'rival_gk',
    // BM / Ubers heroes
    'kaiser', 'ness', 'kiyora'
  ];

  const HIORI_SNOWFLAKE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 40 432 432">
  <g fill="#8ecae6">
    <g id="arm">
      <path d="M246 256 L251 86 L256 76 L261 86 L266 256 Z"/>
      <path d="M256 40 L274 72 L256 94 L238 72 Z"/>
      <path d="M250 170 L196 116 L204 106 L258 158 Z"/>
      <path d="M262 170 L316 116 L308 106 L254 158 Z"/>
      <path d="M200 97 L214 111 L200 125 L186 111 Z"/>
      <path d="M312 97 L326 111 L312 125 L298 111 Z"/>
      <path d="M252 128 L214 88 L222 78 L260 118 Z"/>
      <path d="M260 128 L298 88 L290 78 L252 118 Z"/>
      <path d="M218 69 L230 81 L218 93 L206 81 Z"/>
      <path d="M294 69 L306 81 L294 93 L282 81 Z"/>
    </g>
    <use href="#arm" transform="rotate(60 256 256)"/>
    <use href="#arm" transform="rotate(120 256 256)"/>
    <use href="#arm" transform="rotate(180 256 256)"/>
    <use href="#arm" transform="rotate(240 256 256)"/>
    <use href="#arm" transform="rotate(300 256 256)"/>
    <path d="M256 226 L282 241 L282 271 L256 286 L230 271 L230 241 Z"/>
  </g>
</svg>`;

  const KURONA_BLACKHOLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="khShadow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.95"/>
      <stop offset="52%" stop-color="#03000a" stop-opacity="0.72"/>
      <stop offset="78%" stop-color="#0b0020" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#0b0020" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="khGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#b026ff" stop-opacity="0.42"/>
      <stop offset="38%" stop-color="#5b2bff" stop-opacity="0.28"/>
      <stop offset="68%" stop-color="#00d4ff" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#00d4ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="khCore" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000000"/>
      <stop offset="58%" stop-color="#020008"/>
      <stop offset="80%" stop-color="#16002e"/>
      <stop offset="100%" stop-color="#3a0a5e" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="khArmA" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00e5ff" stop-opacity="0"/>
      <stop offset="28%" stop-color="#00e5ff" stop-opacity="0.9"/>
      <stop offset="58%" stop-color="#5b2bff" stop-opacity="0.9"/>
      <stop offset="82%" stop-color="#b026ff" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#ff4fd8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="khArmB" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ff4fd8" stop-opacity="0"/>
      <stop offset="26%" stop-color="#ff4fd8" stop-opacity="0.85"/>
      <stop offset="56%" stop-color="#b026ff" stop-opacity="0.9"/>
      <stop offset="80%" stop-color="#5b2bff" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#00e5ff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="khRing" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00e5ff"/>
      <stop offset="30%" stop-color="#5b2bff"/>
      <stop offset="58%" stop-color="#b026ff"/>
      <stop offset="78%" stop-color="#ff4fd8"/>
      <stop offset="100%" stop-color="#00e5ff"/>
    </linearGradient>
    <filter id="khGlowFilter" x="-70%" y="-70%" width="240%" height="240%">
      <feGaussianBlur stdDeviation="7" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="khSoftFilter" x="-90%" y="-90%" width="280%" height="280%">
      <feGaussianBlur stdDeviation="16"/>
    </filter>
  </defs>
  <circle cx="256" cy="256" r="250" fill="url(#khShadow)"/>
  <circle cx="256" cy="256" r="250" fill="url(#khGlow)"/>
  <g filter="url(#khSoftFilter)" opacity="0.9">
    <ellipse cx="256" cy="256" rx="196" ry="196" fill="none" stroke="#5b2bff" stroke-width="26" opacity="0.34"/>
    <ellipse cx="256" cy="256" rx="158" ry="158" fill="none" stroke="#00e5ff" stroke-width="16" opacity="0.28"/>
    <ellipse cx="256" cy="256" rx="120" ry="120" fill="none" stroke="#ff4fd8" stroke-width="12" opacity="0.22"/>
  </g>
  <g filter="url(#khGlowFilter)" fill="none" stroke-linecap="round">
    <path d="M256 256 C304 206 374 188 424 228 C466 262 458 332 410 360 C354 392 282 364 260 312 C242 270 270 228 316 218 C356 210 390 240 396 278" stroke="url(#khArmA)" stroke-width="22" opacity="0.9"/>
    <path d="M256 256 C208 306 138 324 88 284 C46 250 54 180 102 152 C158 120 230 148 252 200 C270 242 242 284 196 294 C156 302 122 272 116 234" stroke="url(#khArmB)" stroke-width="22" opacity="0.9"/>
    <path d="M256 256 C292 220 344 206 382 234 C416 258 412 308 378 332 C340 358 294 340 278 304 C264 272 284 242 316 234" stroke="url(#khArmA)" stroke-width="11" opacity="0.8"/>
    <path d="M256 256 C220 292 168 306 130 278 C96 254 100 204 134 180 C172 154 218 172 234 208 C248 240 228 270 196 278" stroke="url(#khArmB)" stroke-width="11" opacity="0.8"/>
    <path d="M256 256 C286 226 336 212 372 238 C402 260 398 304 368 326" stroke="#d8ffff" stroke-width="2.5" opacity="0.75"/>
    <path d="M256 256 C226 286 176 300 140 274 C110 252 114 208 144 186" stroke="#ffd6ff" stroke-width="2.5" opacity="0.7"/>
  </g>
  <g filter="url(#khGlowFilter)">
    <ellipse cx="256" cy="256" rx="138" ry="138" fill="none" stroke="url(#khRing)" stroke-width="9" opacity="0.95"/>
    <ellipse cx="256" cy="256" rx="112" ry="112" fill="none" stroke="#ffffff" stroke-width="2.2" opacity="0.82"/>
    <ellipse cx="256" cy="256" rx="158" ry="158" fill="none" stroke="#00e5ff" stroke-width="3" opacity="0.42" stroke-dasharray="7 15"/>
    <ellipse cx="256" cy="256" rx="178" ry="178" fill="none" stroke="#b026ff" stroke-width="2" opacity="0.32" stroke-dasharray="4 22"/>
  </g>
  <circle cx="256" cy="256" r="88" fill="url(#khCore)"/>
  <circle cx="256" cy="256" r="62" fill="#000000"/>
  <circle cx="256" cy="256" r="65" fill="none" stroke="#1a0033" stroke-width="4" opacity="0.95"/>
  <circle cx="256" cy="256" r="72" fill="none" stroke="#5b2bff" stroke-width="1.5" opacity="0.5"/>
  <g fill="#ffffff">
    <circle cx="118" cy="154" r="3" opacity="0.9"/>
    <circle cx="392" cy="138" r="2.2" opacity="0.75"/>
    <circle cx="410" cy="342" r="2.8" opacity="0.8"/>
    <circle cx="150" cy="386" r="2" opacity="0.7"/>
    <circle cx="330" cy="410" r="1.8" opacity="0.65"/>
    <circle cx="96" cy="286" r="1.6" opacity="0.6"/>
    <circle cx="368" cy="96" r="1.7" opacity="0.6"/>
  </g>
  <g fill="#00e5ff">
    <circle cx="180" cy="120" r="2.4" opacity="0.8"/>
    <circle cx="402" cy="260" r="2" opacity="0.7"/>
    <circle cx="120" cy="330" r="2.2" opacity="0.7"/>
    <circle cx="286" cy="404" r="1.7" opacity="0.6"/>
  </g>
  <g fill="#ff4fd8">
    <circle cx="300" cy="112" r="2.2" opacity="0.8"/>
    <circle cx="420" cy="210" r="1.8" opacity="0.7"/>
    <circle cx="160" cy="420" r="2" opacity="0.65"/>
    <circle cx="206" cy="98" r="1.6" opacity="0.6"/>
  </g>
</svg>`;

  const KARASU_CROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">
  <defs>
    <radialGradient id="kcAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#2a0a4a" stop-opacity="0.9"/>
      <stop offset="52%" stop-color="#120022" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#120022" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="kcWingL" x1="100%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#0b0018"/>
      <stop offset="55%" stop-color="#1a0033"/>
      <stop offset="100%" stop-color="#4b1a8a"/>
    </linearGradient>
    <linearGradient id="kcBody" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b0018"/>
      <stop offset="45%" stop-color="#1a0033"/>
      <stop offset="100%" stop-color="#3a0a5e"/>
    </linearGradient>
    <linearGradient id="kcClaw" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ff8af5"/>
      <stop offset="42%" stop-color="#ff4fd8"/>
      <stop offset="72%" stop-color="#b026ff"/>
      <stop offset="100%" stop-color="#00e5ff"/>
    </linearGradient>
    <linearGradient id="kcEye" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#e9d8ff"/>
      <stop offset="100%" stop-color="#b026ff"/>
    </linearGradient>
    <linearGradient id="kcBeak" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#3a0a5e"/>
      <stop offset="45%" stop-color="#7b3cff"/>
      <stop offset="100%" stop-color="#f0e6ff"/>
    </linearGradient>
    <filter id="kcGlow" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="5" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="kcSoft" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
  </defs>

  <ellipse cx="320" cy="220" rx="315" ry="205" fill="url(#kcAura)"/>

  <!-- left wing -->
  <path d="M350 210 C270 150 165 95 30 70 C75 135 100 180 55 235 C145 235 195 265 145 320 C235 315 290 290 345 265 Z" fill="url(#kcWingL)" stroke="#2a0a4a" stroke-width="2"/>
  <g fill="url(#kcWingL)" stroke="#3a0a5e" stroke-width="2">
    <path d="M340 220 C250 170 145 120 18 92 C110 150 180 195 330 260 Z"/>
    <path d="M340 232 C235 195 125 165 5 160 C100 205 190 240 330 275 Z"/>
    <path d="M340 244 C235 235 125 235 10 252 C110 275 200 290 330 292 Z"/>
    <path d="M342 256 C245 275 155 305 65 345 C165 340 255 318 335 300 Z"/>
    <path d="M338 235 C260 210 180 185 105 160 C175 210 245 240 330 265 Z"/>
    <path d="M340 250 C270 250 195 255 125 270 C195 290 265 295 335 292 Z"/>
  </g>
  <g fill="none" stroke="#6b2bd9" stroke-width="2.5" opacity="0.65" stroke-linecap="round">
    <path d="M325 228 C240 185 145 135 45 100"/>
    <path d="M325 242 C225 210 125 185 20 175"/>
    <path d="M325 256 C225 250 125 255 25 268"/>
    <path d="M325 270 C235 290 155 315 85 340"/>
    <path d="M330 238 C255 215 180 195 110 175"/>
    <path d="M330 253 C265 258 200 270 140 288"/>
  </g>

  <!-- folded right wing, kept behind the body -->
  <path d="M410 205 C450 195 485 210 495 240 C505 270 485 300 450 315 C440 280 425 240 410 205 Z" fill="#120022" stroke="#2a0a4a" stroke-width="2"/>
  <g fill="none" stroke="#5b2bff" stroke-width="2.2" opacity="0.55" stroke-linecap="round">
    <path d="M430 225 C455 230 470 250 472 275"/>
    <path d="M420 245 C445 255 455 275 455 298"/>
  </g>

  <!-- tail feathers -->
  <g fill="#120022" stroke="#3a0a5e" stroke-width="2">
    <path d="M320 270 L235 345 L290 335 L255 390 L330 330 Z"/>
    <path d="M345 280 L290 365 L335 345 L320 398 L365 335 Z"/>
    <path d="M370 280 L345 370 L380 345 L395 395 L405 330 Z"/>
  </g>

  <!-- body -->
  <path d="M335 190 C355 148 398 126 438 146 C470 162 480 198 466 234 C451 276 416 308 372 318 C332 327 305 298 300 258 C296 228 312 204 335 190 Z" fill="url(#kcBody)" stroke="#2a0a4a" stroke-width="2"/>
  <path d="M340 200 C360 165 392 150 420 160 C445 169 455 193 448 220 C440 252 415 282 382 292 C352 302 330 280 322 250 C315 228 320 212 340 200 Z" fill="#16002b" opacity="0.8"/>

  <!-- neck + head: smaller skull with a clear long beak -->
  <path d="M405 205 C415 168 442 140 478 136 C510 133 536 150 546 176 C554 197 548 218 530 232 C510 248 480 248 456 234 C432 220 416 212 405 205 Z" fill="#0b0018" stroke="#2a0a4a" stroke-width="2"/>
  <path d="M432 185 C440 160 462 148 486 152 C507 156 521 172 523 192 C525 211 512 225 492 229 C470 233 450 220 442 202 C437 194 431 190 432 185 Z" fill="#1a0033" opacity="0.85"/>
  <path d="M408 203 C418 168 444 143 478 139 C507 136 531 150 543 172" fill="none" stroke="#6b2bd9" stroke-width="3" opacity="0.7" stroke-linecap="round"/>
  <path d="M338 188 C358 150 397 129 435 148" fill="none" stroke="#6b2bd9" stroke-width="3" opacity="0.55" stroke-linecap="round"/>

  <!-- head crest: swept-back feathers -->
  <g fill="#120022" stroke="#3a0a5e" stroke-width="2">
    <path d="M450 145 L438 100 L470 132 Z"/>
    <path d="M475 138 L482 92 L504 130 Z"/>
    <path d="M500 142 L532 104 L524 148 Z"/>
    <path d="M518 150 L548 120 L540 158 Z"/>
  </g>

  <!-- forehead mark -->
  <path d="M488 126 L498 102 L508 126 L498 150 Z" fill="#e9d8ff" opacity="0.9" filter="url(#kcGlow)"/>

  <!-- eyes: narrow almond-shaped glowing slits -->
  <g filter="url(#kcGlow)">
    <path d="M451 171 C461 159 478 152 490 152 C487 161 480 170 468 177 C459 182 453 178 451 171 Z" fill="url(#kcEye)"/>
    <path d="M499 157 C509 147 524 142 536 144 C532 153 525 161 514 167 C506 171 501 165 499 157 Z" fill="url(#kcEye)"/>
  </g>
  <path d="M451 170 C461 160 477 155 487 155" fill="none" stroke="#ffffff" stroke-width="2.2" opacity="0.9"/>
  <path d="M500 157 C510 149 523 145 533 146" fill="none" stroke="#ffffff" stroke-width="2.2" opacity="0.9"/>

  <!-- long hooked beak -->
  <path d="M532 168 L640 182 L620 191 L532 206 L550 186 Z" fill="url(#kcBeak)" stroke="#2a0a4a" stroke-width="2"/>
  <path d="M548 180 L616 184 L548 196 L560 188 Z" fill="#b14aed" opacity="0.6"/>
  <path d="M532 168 L640 182 L535 178 Z" fill="#f0e6ff" opacity="0.5"/>
  <path d="M532 199 L574 192 L537 205 Z" fill="#ff4fd8" opacity="0.4"/>
  <path d="M542 187 L585 188" stroke="#0b0018" stroke-width="2.2" opacity="0.85"/>
  <path d="M620 191 L632 199 L618 203 Z" fill="#0b0018" opacity="0.9"/>

  <!-- chest feather lines, no teeth-like triangles -->
  <g fill="none" stroke="#4b1a8a" stroke-width="2.2" opacity="0.65" stroke-linecap="round">
    <path d="M350 250 C372 268 400 278 428 270"/>
    <path d="M342 266 C365 284 395 294 425 286"/>
    <path d="M336 282 C360 300 390 306 418 298"/>
  </g>

  <!-- legs -->
  <g stroke="#1a0033" stroke-width="9" stroke-linecap="round">
    <path d="M350 300 L342 338 L325 356"/>
    <path d="M405 300 L415 338 L432 356"/>
  </g>

  <!-- claws -->
  <g filter="url(#kcGlow)">
    <path d="M325 340 C310 362 300 380 310 400 C326 382 338 362 348 344 Z" fill="url(#kcClaw)"/>
    <path d="M345 345 C334 370 332 388 344 406 C356 386 362 366 364 344 Z" fill="url(#kcClaw)"/>
    <path d="M365 340 C367 365 373 386 387 402 C393 380 389 360 385 338 Z" fill="url(#kcClaw)"/>
    <path d="M405 340 C390 362 382 380 392 400 C408 382 420 362 432 344 Z" fill="url(#kcClaw)"/>
    <path d="M425 345 C414 370 412 388 424 406 C436 386 442 366 444 344 Z" fill="url(#kcClaw)"/>
    <path d="M445 340 C447 365 453 386 467 402 C473 380 469 360 465 338 Z" fill="url(#kcClaw)"/>
  </g>
  <g fill="none" stroke="#00e5ff" stroke-width="2" opacity="0.75" stroke-linecap="round">
    <path d="M325 340 C310 362 300 380 310 400"/>
    <path d="M345 345 C334 370 332 388 344 406"/>
    <path d="M365 340 C367 365 373 386 387 402"/>
    <path d="M405 340 C390 362 382 380 392 400"/>
    <path d="M425 345 C414 370 412 388 424 406"/>
    <path d="M445 340 C447 365 453 386 467 402"/>
  </g>

  <!-- magenta base glow -->
  <ellipse cx="390" cy="360" rx="125" ry="42" fill="#ff4fd8" opacity="0.25" filter="url(#kcSoft)"/>

  <!-- floating feathers / particles -->
  <g fill="#b14aed" opacity="0.85">
    <circle cx="70" cy="70" r="3"/>
    <circle cx="135" cy="45" r="2"/>
    <circle cx="205" cy="90" r="2.5"/>
    <circle cx="580" cy="70" r="2.5"/>
    <circle cx="610" cy="120" r="2"/>
    <circle cx="540" cy="45" r="3"/>
    <circle cx="110" cy="370" r="2"/>
    <circle cx="230" cy="350" r="2.5"/>
  </g>
  <g fill="#ff4fd8" opacity="0.75">
    <circle cx="160" cy="110" r="2"/>
    <circle cx="260" cy="70" r="2.5"/>
    <circle cx="500" cy="250" r="2"/>
    <circle cx="560" cy="300" r="2.5"/>
    <circle cx="90" cy="260" r="2"/>
  </g>
  <g fill="#00e5ff" opacity="0.65">
    <circle cx="300" cy="55" r="2"/>
    <circle cx="610" cy="230" r="2"/>
    <circle cx="180" cy="300" r="2"/>
  </g>
</svg>`;

  const BAROU_LION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 520">
  <defs>
    <radialGradient id="blAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ff2a2a" stop-opacity="0.45"/>
      <stop offset="48%" stop-color="#a00000" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#3a0000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="blManeOuter" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3a0000"/>
      <stop offset="45%" stop-color="#780000"/>
      <stop offset="100%" stop-color="#c41414"/>
    </linearGradient>
    <linearGradient id="blManeMid" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#4d0000"/>
      <stop offset="45%" stop-color="#a30808"/>
      <stop offset="100%" stop-color="#e32626"/>
    </linearGradient>
    <linearGradient id="blManeInner" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#6b0000"/>
      <stop offset="55%" stop-color="#c91414"/>
      <stop offset="100%" stop-color="#ff5a4a"/>
    </linearGradient>
    <linearGradient id="blFace" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6e0000"/>
      <stop offset="42%" stop-color="#b30d0d"/>
      <stop offset="100%" stop-color="#e23a2e"/>
    </linearGradient>
    <linearGradient id="blMuzzle" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#d43a2e"/>
      <stop offset="100%" stop-color="#8e0909"/>
    </linearGradient>
    <linearGradient id="blTongue" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ff7a86"/>
      <stop offset="55%" stop-color="#e3263f"/>
      <stop offset="100%" stop-color="#8f001b"/>
    </linearGradient>
    <linearGradient id="blFang" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff8f4"/>
      <stop offset="55%" stop-color="#ffd8d0"/>
      <stop offset="100%" stop-color="#ff9f9f"/>
    </linearGradient>
    <linearGradient id="blClaw" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#fff4ef"/>
      <stop offset="55%" stop-color="#ffb7b0"/>
      <stop offset="100%" stop-color="#b31a1a"/>
    </linearGradient>
    <radialGradient id="blEye" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="32%" stop-color="#fff1a8"/>
      <stop offset="65%" stop-color="#ff7a00"/>
      <stop offset="100%" stop-color="#ff0000" stop-opacity="0.2"/>
    </radialGradient>
    <filter id="blGlow" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="5" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="blSoft" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
  </defs>

  <ellipse cx="320" cy="260" rx="300" ry="245" fill="url(#blAura)"/>

  <!-- outer mane: jagged flame locks -->
  <path d="M320 18 L368 66 L428 26 L456 88 L526 56 L532 128 L608 116 L578 188 L640 218 L580 258 L622 328 L540 328 L562 398 L482 378 L472 450 L402 408 L352 470 L300 410 L232 458 L212 390 L132 420 L150 340 L70 330 L110 260 L44 220 L104 184 L58 120 L134 126 L130 60 L204 90 L230 30 L290 74 Z"
        fill="url(#blManeOuter)" stroke="#2a0000" stroke-width="3"/>
  <path d="M320 52 L360 96 L412 64 L438 118 L498 94 L500 154 L566 148 L536 204 L592 232 L540 268 L574 324 L504 322 L520 382 L452 362 L444 420 L386 386 L346 436 L302 388 L246 432 L230 374 L166 398 L180 334 L116 326 L150 272 L96 240 L148 208 L112 156 L174 160 L170 106 L232 130 L254 82 L304 112 Z"
        fill="url(#blManeMid)" stroke="#3d0000" stroke-width="2.5"/>
  <g fill="url(#blManeInner)" stroke="#5a0000" stroke-width="2">
    <path d="M320 78 L350 128 L392 96 L410 150 L462 132 L462 186 L518 188 L490 232 L536 260 L492 294 L518 342 L458 338 L470 392 L414 366 L404 414 L356 384 L326 428 L290 382 L246 414 L236 362 L184 378 L196 326 L144 320 L172 276 L128 250 L170 220 L144 176 L198 180 L196 134 L248 156 L268 110 L306 140 Z"/>
  </g>

  <!-- mane lock highlights -->
  <g fill="none" stroke="#ff6a4a" stroke-width="3" opacity="0.55" stroke-linecap="round">
    <path d="M292 82 C278 120 264 150 238 176"/>
    <path d="M346 78 C360 112 376 140 402 162"/>
    <path d="M404 108 C414 142 432 164 462 178"/>
    <path d="M238 200 C208 224 190 250 184 286"/>
    <path d="M404 206 C432 224 452 250 462 286"/>
    <path d="M220 312 C202 338 198 362 202 388"/>
    <path d="M420 314 C438 340 444 366 438 392"/>
    <path d="M286 118 C270 148 262 172 262 198"/>
    <path d="M356 120 C374 148 382 174 382 200"/>
  </g>

  <!-- inner mane ring and cheek tufts -->
  <path d="M180 150 C200 96 260 70 320 74 C380 70 440 96 460 150 C490 200 486 268 456 312 C430 350 382 382 320 382 C258 382 210 350 184 312 C154 268 150 200 180 150 Z"
        fill="#3a0000" opacity="0.88"/>
  <!-- face base -->
  <path d="M208 150 C228 102 278 84 320 88 C368 84 418 104 438 150 C468 190 466 250 440 292 C418 330 378 362 320 362 C262 362 220 330 198 292 C172 250 176 190 208 150 Z"
        fill="url(#blFace)" stroke="#380000" stroke-width="4"/>
  <path d="M220 166 C238 124 278 108 320 112 C362 108 402 126 420 166 C442 202 440 250 418 284 C398 316 364 342 320 342 C276 342 240 316 220 284 C198 250 196 202 220 166 Z"
        fill="#a80a0a" opacity="0.72"/>

  <!-- cheek fur tufts, visible over the face edge -->
  <g fill="url(#blManeInner)" stroke="#5a0000" stroke-width="2">
    <path d="M206 246 L174 264 L198 272 L168 294 L204 292 L184 318 L220 306 Z"/>
    <path d="M434 246 L466 264 L442 272 L472 294 L436 292 L456 318 L420 306 Z"/>
  </g>

  <!-- brow ridges -->
  <g fill="#4a0000" stroke="#2a0000" stroke-width="3">
    <path d="M208 178 C230 146 268 136 300 148 L292 170 C266 160 238 166 216 190 Z"/>
    <path d="M432 178 C410 146 372 136 340 148 L348 170 C374 160 402 166 424 190 Z"/>
  </g>

  <!-- eyes: large, fierce, glowing -->
  <g filter="url(#blGlow)">
    <path d="M216 190 C236 164 272 160 298 178 C284 204 252 216 226 208 C218 205 214 198 216 190 Z" fill="#ff1a1a"/>
    <path d="M424 190 C404 164 368 160 342 178 C356 204 388 216 414 208 C422 205 426 198 424 190 Z" fill="#ff1a1a"/>
    <path d="M228 190 C244 174 268 172 286 182 C274 198 252 204 236 200 C230 198 227 195 228 190 Z" fill="url(#blEye)"/>
    <path d="M412 190 C396 174 372 172 354 182 C366 198 388 204 404 200 C410 198 413 195 412 190 Z" fill="url(#blEye)"/>
  </g>
  <path d="M232 190 C246 178 266 176 282 183" fill="none" stroke="#fff8e0" stroke-width="3" opacity="0.95" stroke-linecap="round"/>
  <path d="M408 190 C394 178 374 176 358 183" fill="none" stroke="#fff8e0" stroke-width="3" opacity="0.95" stroke-linecap="round"/>
  <path d="M236 194 C250 186 266 185 278 189" fill="none" stroke="#ff9a00" stroke-width="2" opacity="0.8" stroke-linecap="round"/>
  <path d="M404 194 C390 186 374 185 362 189" fill="none" stroke="#ff9a00" stroke-width="2" opacity="0.8" stroke-linecap="round"/>
  <g fill="none" stroke="#ff2a2a" stroke-width="3" opacity="0.9" stroke-linecap="round">
    <path d="M244 174 L230 138 L246 146 L256 112"/>
    <path d="M270 166 L272 132 L284 144"/>
    <path d="M396 174 L410 138 L394 146 L384 112"/>
    <path d="M370 166 L368 132 L356 144"/>
  </g>

  <!-- face cracks -->
  <g fill="none" stroke="#4a0000" stroke-width="3" opacity="0.85" stroke-linecap="round">
    <path d="M232 228 L212 246 L222 266"/>
    <path d="M408 228 L428 246 L418 266"/>
    <path d="M286 330 L278 352 L290 360"/>
    <path d="M354 330 L362 352 L350 360"/>
  </g>
  <path d="M306 200 L320 230 L334 200" fill="none" stroke="#ff6a5a" stroke-width="3" opacity="0.4" stroke-linecap="round"/>

  <!-- muzzle / nose -->
  <path d="M260 246 C286 226 354 226 380 246 C392 258 390 276 374 286 C352 300 288 300 266 286 C250 276 248 258 260 246 Z"
        fill="url(#blMuzzle)" stroke="#4a0000" stroke-width="3"/>
  <path d="M304 240 L336 240 L326 260 L314 260 Z" fill="#2a0000" stroke="#160000" stroke-width="2"/>
  <ellipse cx="310" cy="252" rx="5" ry="3" fill="#ff7a6a" opacity="0.65"/>
  <ellipse cx="330" cy="252" rx="5" ry="3" fill="#ff7a6a" opacity="0.65"/>
  <path d="M320 260 L320 274" stroke="#3a0000" stroke-width="3"/>
  <path d="M296 276 C306 268 334 268 344 276" fill="none" stroke="#3a0000" stroke-width="3" stroke-linecap="round"/>

  <!-- open roaring mouth -->
  <path d="M252 286 C268 264 372 264 388 286 C408 318 396 382 320 400 C244 382 232 318 252 286 Z"
        fill="#220000" stroke="#3a0000" stroke-width="4"/>
  <path d="M278 308 C296 290 344 290 362 308 C374 348 354 378 320 384 C286 378 266 348 278 308 Z"
        fill="url(#blTongue)"/>
  <path d="M300 316 C312 304 328 304 340 316 C344 342 334 360 320 364 C306 360 296 342 300 316 Z"
        fill="#ff8a94" opacity="0.55"/>

  <!-- fangs -->
  <g fill="url(#blFang)" stroke="#6b0000" stroke-width="2">
    <path d="M262 288 L280 288 L272 330 Z"/>
    <path d="M300 290 L318 290 L309 334 Z"/>
    <path d="M322 290 L340 290 L331 334 Z"/>
    <path d="M360 288 L378 288 L368 330 Z"/>
    <path d="M282 384 L296 384 L289 356 Z"/>
    <path d="M344 384 L358 384 L351 356 Z"/>
    <path d="M312 386 L326 386 L319 360 Z"/>
  </g>

  <!-- whiskers -->
  <g fill="none" stroke="#ff7a6a" stroke-width="2.2" opacity="0.65" stroke-linecap="round">
    <path d="M252 258 C220 252 198 244 178 230"/>
    <path d="M254 270 C222 272 198 278 174 288"/>
    <path d="M388 258 C420 252 442 244 462 230"/>
    <path d="M386 270 C418 272 442 278 466 288"/>
  </g>

  <!-- shoulders / cracked rock body -->
  <g stroke="#2a0000" stroke-width="4">
    <path d="M92 520 L116 422 L184 382 L246 410 L286 458 L306 520 Z" fill="#5a0000"/>
    <path d="M548 520 L524 422 L456 382 L394 410 L354 458 L334 520 Z" fill="#5a0000"/>
    <path d="M116 422 L184 382 L246 410 L286 458 L306 520 L92 520 Z" fill="#7a0808" opacity="0.7"/>
    <path d="M524 422 L456 382 L394 410 L354 458 L334 520 L548 520 Z" fill="#7a0808" opacity="0.7"/>
  </g>
  <g fill="none" stroke="#2a0000" stroke-width="3" opacity="0.9" stroke-linecap="round">
    <path d="M140 430 L168 466 L154 502"/>
    <path d="M194 402 L214 442 L244 456"/>
    <path d="M500 430 L472 466 L486 502"/>
    <path d="M446 402 L426 442 L396 456"/>
    <path d="M258 426 L276 460 L264 506"/>
    <path d="M382 426 L364 460 L376 506"/>
  </g>

  <!-- claws -->
  <g filter="url(#blGlow)">
    <path d="M118 478 C102 498 98 514 106 520 C120 508 132 494 140 478 Z" fill="url(#blClaw)"/>
    <path d="M142 482 C130 504 130 518 142 520 C154 506 160 492 164 478 Z" fill="url(#blClaw)"/>
    <path d="M166 478 C160 500 166 516 180 520 C186 502 184 488 186 474 Z" fill="url(#blClaw)"/>
    <path d="M522 478 C538 498 542 514 534 520 C520 508 508 494 500 478 Z" fill="url(#blClaw)"/>
    <path d="M498 482 C510 504 510 518 498 520 C486 506 480 492 476 478 Z" fill="url(#blClaw)"/>
    <path d="M474 478 C480 500 474 516 460 520 C454 502 456 488 454 474 Z" fill="url(#blClaw)"/>
  </g>

  <!-- red lightning cracks over the mane -->
  <g fill="none" stroke="#ff3a2a" stroke-width="3" opacity="0.8" stroke-linecap="round" filter="url(#blGlow)">
    <path d="M180 150 L160 126 L172 120 L150 92"/>
    <path d="M460 150 L480 126 L468 120 L490 92"/>
    <path d="M188 330 L164 350 L176 358 L156 386"/>
    <path d="M452 330 L476 350 L464 358 L484 386"/>
  </g>

  <!-- floating shards / embers -->
  <g fill="#ff3a2a" opacity="0.8">
    <path d="M72 160 L86 150 L82 170 Z"/>
    <path d="M566 160 L552 150 L556 170 Z"/>
    <path d="M60 300 L78 292 L70 312 Z"/>
    <path d="M580 300 L562 292 L570 312 Z"/>
    <path d="M116 78 L128 66 L128 86 Z"/>
    <path d="M524 78 L512 66 L512 86 Z"/>
    <circle cx="92" cy="230" r="3"/>
    <circle cx="548" cy="230" r="3"/>
    <circle cx="150" cy="356" r="2.5"/>
    <circle cx="490" cy="356" r="2.5"/>
  </g>
  <g fill="#ffb3a0" opacity="0.7">
    <circle cx="132" cy="120" r="2"/>
    <circle cx="508" cy="120" r="2"/>
    <circle cx="80" cy="390" r="2"/>
    <circle cx="560" cy="390" r="2"/>
    <circle cx="320" cy="34" r="2.5"/>
  </g>

  <!-- base ember glow -->
  <ellipse cx="320" cy="500" rx="230" ry="36" fill="#ff2a2a" opacity="0.28" filter="url(#blSoft)"/>
</svg>`;

  const VFX_SVG_SPECS = {
    hioriSnowflake: { svg: HIORI_SNOWFLAKE_SVG, width: 512, height: 512 },
    kuronaBlackHole: { svg: KURONA_BLACKHOLE_SVG, width: 512, height: 512 },
    karasuCrow: { svg: KARASU_CROW_SVG, width: 640, height: 400 },
    barouLion: { svg: BAROU_LION_SVG, width: 640, height: 520 }
  };

  function createSvgSprite(spec, runtime) {
    const ImageCtor = runtime.Image;
    const doc = runtime.document;
    const sprite = {
      canvas: null,
      ready: false
    };
    if (!ImageCtor || !doc || typeof doc.createElement !== 'function') {
      return sprite;
    }
    const img = new ImageCtor();
    const canvas = doc.createElement('canvas');
    canvas.width = spec.width;
    canvas.height = spec.height;
    sprite.canvas = canvas;

    function render() {
      if (!img.complete || img.naturalWidth <= 0) return;
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(img, 0, 0, canvas.width, canvas.height);
      sprite.ready = true;
    }

    img.onload = render;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(spec.svg);
    if (img.complete) render();
    return sprite;
  }

  function createCharacterImages(runtime) {
    const ImageCtor = runtime && runtime.Image;
    const basePath = (runtime && runtime.basePath) || 'characters/';
    const images = {};
    for (let i = 0; i < CHAR_SPRITE_SPECS.length; i++) {
      const entry = CHAR_SPRITE_SPECS[i];
      const key = typeof entry === 'string' ? entry : entry.key;
      const ext = typeof entry === 'string' ? 'jpg' : (entry.ext || 'jpg');
      const awakenExt = typeof entry === 'string' ? 'jpg' : (entry.awakenExt || ext);

      const baseImg = ImageCtor ? new ImageCtor() : { src: '' };
      baseImg.src = basePath + key + '.' + ext;
      images[key] = baseImg;

      const awakenImg = ImageCtor ? new ImageCtor() : { src: '' };
      awakenImg.src = basePath + key + '_awaken.' + awakenExt;
      images[key + '_awaken'] = awakenImg;
    }
    return images;
  }

  function createSprites(runtime) {
    const rt = runtime || {
      Image: typeof Image !== 'undefined' ? Image : null,
      document: typeof document !== 'undefined' ? document : null
    };
    const charImages = createCharacterImages(rt);
    const vfx = {};
    const keys = Object.keys(VFX_SVG_SPECS);
    for (let i = 0; i < keys.length; i++) {
      vfx[keys[i]] = createSvgSprite(VFX_SVG_SPECS[keys[i]], rt);
    }
    return { charImages, vfx };
  }

  return {
    CHAR_SPRITE_SPECS,
    VFX_SVG_SPECS,
    createCharacterImages,
    createSvgSprite,
    createSprites
  };
});
