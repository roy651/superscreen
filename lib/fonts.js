// The font pairs, served as /api/fonts.css?pair=<id>. Each page remembers the chosen pair in localStorage, so
// asking for the fonts never wakes the database.
// Every font here covers Hebrew, Latin and digits, so nothing falls back to a third one.
import { FONTS } from './config.js';

export const FONT_PAIRS = {
  rubik: { label: 'מודרני ונקי', display: 'Rubik', text: 'Heebo', load: 'Rubik:wght@300..900&family=Heebo:wght@100..900' },            // modern, clean
  fredoka: { label: 'עגול ושובב', display: 'Fredoka', text: 'Assistant', load: 'Fredoka:wght@300..700&family=Assistant:wght@200..800' }, // round, playful
  frank: { label: 'כמו עיתון', display: 'Frank Ruhl Libre', text: 'Heebo', load: 'Frank+Ruhl+Libre:wght@300..900&family=Heebo:wght@100..900' }, // newspaper
};

export function fontsCss(choice) {
  const p = FONT_PAIRS[choice] || FONT_PAIRS[FONTS] || FONT_PAIRS.rubik;
  return `@import url('https://fonts.googleapis.com/css2?family=${p.load}&display=swap');
:root { --display: '${p.display}', system-ui, sans-serif; --sans: '${p.text}', system-ui, sans-serif; }
`;
}
