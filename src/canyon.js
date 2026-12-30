// Level II art, built as its own file (dist/canyon.js) and loaded only when that level is chosen.
import strip from '../assets/canyon.webp';
import map from '../assets/canyon.json';
import land4 from '../assets/land4.webp';
import land5 from '../assets/land5.webp';
import land6 from '../assets/land6.webp';
import land7 from '../assets/land7.webp';
window.STRATA_CANYON = { strip, map, land: [land4, land5, land6, land7] };
