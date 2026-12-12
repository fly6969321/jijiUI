// All artwork is local. The backgrounds leave the host's quote marks, text
// selection and copy behavior intact, and scale with the reader's font size.
function drawing(body, viewBox = '0 0 180 44', size = '') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="none"${size}>${body}</svg>`;
    return `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
}

// The line returns to the same height at the tile boundary. Repeat the first
// stroke beyond each edge, so the diagonal sweep continues across long lines.
const rim = 'paint-order:stroke fill;-webkit-text-stroke:.105em #fffaf3;text-shadow:0 0 .08em #fffaf3';
function wax(ink, accent, width, height, offset) {
    const sweep = 'M0 32 19 6 12 30 30 3 24 34 43 5 36 30 53 7 48 32 66 4 60 33 80 6 72 29 91 3 84 31 102 6 96 34 117 5 108 30 128 4 120 33 138 7 132 30 151 4 144 32';
    const tile = drawing(`<defs><path id="scrawl" d="${sweep}"/>
        <g id="wax" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <use href="#scrawl" stroke="${ink}" stroke-width="8" opacity=".46"/>
        <use href="#scrawl" stroke="${ink}" stroke-width="4.6" opacity=".76"/>
        <use href="#scrawl" x="1.8" y="-.7" stroke="${accent}" stroke-width="1.9" stroke-dasharray="10 1 3 1.5 7 2" opacity=".68"/>
        <use href="#scrawl" x="-2.6" y=".8" stroke="${ink}" stroke-width="1.1" stroke-dasharray="13 3 7 2"/>
        <use href="#scrawl" stroke="#fff" stroke-dasharray=".5 6 2 4 3 5 1 2" stroke-width="1.5" opacity=".53"/>
        </g></defs><use href="#wax" x="-144"/><use href="#wax"/><use href="#wax" x="144"/>`, '0 0 144 38');
    return `background:${tile} left ${offset} / ${width}em ${height}em repeat-x;padding:0;${rim}`;
}

// A nine-slice image repeats the middle but preserves the two end strokes.
// Explicit SVG dimensions keep the repeats to ~3em. The small outset paints
// past the first/last glyph without inline padding overflowing on Android.
function brush(fill) {
    const start = 'M16 125 Q29 87 42 46 Q38 83 29 114 Q50 64 72 32 Q51 105 48 145';
    const middle = 'Q66 99 96 47 Q75 110 77 138 Q98 62 121 17 Q110 84 101 153 Q138 82 156 28 Q122 92 114 149 Q158 97 175 55 Q155 114 154 143 Q177 84 204 36 Q197 79 182 141 L229 40 Q229 74 214 135 Q244 88 250 52 Q241 92 232 144 Q261 80 284 27 Q275 93 265 151 Q290 95 319 46 Q303 109 295 136';
    const end = 'Q321 85 342 46 Q338 83 329 114 Q350 64 372 32 Q351 105 348 145 Q377 107 392 46 Q385 87 370 135 Q394 110 405 55';
    const art = drawing(`<path fill="none" stroke="${fill}" stroke-linecap="round" stroke-linejoin="round" stroke-width="33" d="${start}${middle}${end}"/>`,
        '0 0 420 170', ' width="420" height="170"');
    return `padding:0;border-radius:0;border-image:${art} 20 60 fill / .2em .46em / 0 .12em round stretch`;
}

const sweep = drawing(`<path fill="#ffe76d" d="M4 21 146 18 151 23 147 35 8 38 2 35Z"/>
    <path d="M153 11 156 3m6 13 7-7m-3 14 10-1m-12 8 7 5" stroke="#ffce36" stroke-width="4" stroke-linecap="round"/>
    <g fill="#ee7962"><circle cx="32" cy="41" r="2.6"/><circle cx="77" cy="41" r="2.6"/><circle cx="123" cy="41" r="2.6"/></g>`);
const candy = drawing(`<path d="M12 4 167 3 170 39 11 41Z" fill="#fff18c" stroke="#55c8df" stroke-width="4"/>
    <path d="M14 33 160 29 156 35 7 37Z" fill="#ffa4ca"/>
    <path d="m3 8 11 11M12 4l9 9m141 17 8 10m-1-16 9 10" stroke="#f784ae" stroke-width="4" stroke-linecap="round"/>`);
const burst = drawing(`<path fill="#ffe458" stroke="#e64035" stroke-width="3.4" stroke-linejoin="round" d="M4 11 35 12 32 2 62 8 81 2 94 8 115 2 119 10 155 3 145 13 177 12 158 24 173 35 142 32 144 42 112 35 95 42 77 36 54 42 50 34 21 40 28 30 4 32 19 21Z"/>`);
const pop = drawing(`<path d="M4 22Q25 19 15 9Q39 16 43 3Q63 10 78 2Q92 12 115 3Q114 12 149 4Q142 13 177 11Q155 21 178 27Q155 25 161 38Q130 30 124 42Q102 34 90 42Q68 36 53 42Q54 34 23 40Q39 27 4 31Q20 26 4 22Z" fill="#ffe568" stroke="#382d39" stroke-width="2.5"/>`);
const paper = drawing(`<path d="M5 4 53 5 87 3 109 5 177 3 174 9 180 14 174 20 179 26 175 32 178 40 116 39 74 41 42 38 2 41 5 34 1 26 5 20 0 12 6 10Z" fill="#fce1ef"/>
    <path d="m57 5 5 33m59 1 3-35" stroke="#f5badc" opacity=".46" stroke-width="2"/>`);
const sparkle = drawing(`<path d="M10 9Q11 19 20 20Q11 21 10 31Q9 21 2 20Q9 19 10 9ZM170 13Q171 23 178 24Q171 25 170 35Q169 25 160 24Q169 23 170 13Z" stroke="#643f61" stroke-width="1.4" fill="#fff"/>`);

const backed = (art, padding, vertical = '100%') =>
    `background:${art} center / 100% ${vertical} no-repeat;padding:0 ${padding}em`;
const sticker = (edge, depth, weight = '.17em') =>
    `font-weight:800;paint-order:stroke fill;-webkit-text-stroke:${weight} ${edge};text-shadow:0 .105em 0 ${depth},.065em .07em 0 ${depth}`;
const strip = (edge, fill) => `padding:0;background:linear-gradient(94deg,${edge} 0 .2em,${fill} .22em 97%,transparent 98%) center 78% / 100% 67% no-repeat;${sticker('#303844','#45505b','.13em')}`;

// The complete silhouette has to fit around the whole sentence. Crayon
// and outlined lettering can instead flow with the other text on each line.
export const stickerBoxes = new Set(['focus','dopamine','flash','boom','washi','jelly']);

// The brush preserves the current text. Other samples suggest an ink, which
// the user's own color and opacity can override.
export const lettering = new Map([
    ['brush', ['手涂底色', brush]],
    ['waxRose', ['蜜桃蜡笔', wax('#ffa5ba','#ed627c',6.1,1.13,'65%'), '#693643']],
    ['waxLemon', ['柠檬斜涂', wax('#ffe271','#ffb633',5.2,.76,'95%'), '#533c24']],
    ['waxMint', ['薄荷轻涂', wax('#84e4c6','#35bcaa',7,.85,'84%'), '#184b48']],
    ['waxBerry', ['粉紫叠涂', wax('#ccb2ff','#fa82ba',5,1.25,'65%'), '#432960']],
    ['sugar', ['草莓奶霜', sticker('#ee88a6','#a3476d','.21em'), '#fff8ed']],
    ['soda', ['蓝莓汽水', sticker('#598bef','#3557b4'), '#f8fbff']],
    ['cherry', ['樱桃软糖', sticker('#cb4339','#672428','.19em'), '#fff2d3']],
    ['toast', ['焦糖烤奶', sticker('#ffd16f','#dd8735','.18em'), '#93432a']],
    ['focus', ['划重点', backed(sweep,.32) + ';padding-right:1em;font-weight:700;' + rim, '#392f36']],
    ['dopamine', ['多巴胺', backed(candy,.83) + ';font-weight:750;paint-order:stroke fill;-webkit-text-stroke:.08em #fffaf3', '#403245']],
    ['lime', ['青柠贴纸', strip('#95cb45','#d6f68d'), '#ffffff']],
    ['ice', ['冰蓝贴条', strip('#60b4df','#b8e3f7'), '#ffffff']],
    ['flash', ['爆炸头条', backed(burst,1) + ';' + sticker('#362329','#392a25','.13em'), '#fff58a']],
    ['boom', ['漫画惊叹', backed(pop,.97) + ';' + sticker('#292328','#292328','.115em'), '#ffffff']],
    ['washi', ['樱粉胶带', backed(paper,.5,'94%') + ';' + rim, '#693957']],
    ['jelly', ['甜心胶囊', `background:${sparkle} center / 100% 100% no-repeat,linear-gradient(#fff9fd,#ffb3df);border:1px solid #895478;border-radius:1em;padding:0 1.05em;box-shadow:inset 0 -2px #f282bf59`, '#663351']],
]);
