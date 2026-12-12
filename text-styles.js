// Only allow predefined decorations and RGB or RGBA hex colors into the chat stylesheet.
import { lettering, stickerBoxes } from './lettering.js';
const tint = amount => `color-mix(in srgb,currentColor ${amount}%,transparent)`;
const line = (style, thickness = '.09em') =>
    `text-decoration:underline ${style} ${tint(80)} ${thickness};text-underline-offset:.15em;text-decoration-skip-ink:none`;
const stripe = (image, height, width = '100%') =>
    `background:${image} left bottom / ${width} ${height} repeat-x`;
const frame = (style, radius = '.32em') =>
    `border:1px ${style} ${tint(58)};border-radius:${radius};padding:0 .22em`;

export const marks = new Map([
    ['line', ['下划线', line('solid')]],
    ['wave', ['波浪线', line('wavy','.07em')]],
    ['double', ['双横线', line('double','.07em')]],
    ['dots', ['点点线', line('dotted','.13em')]],
    ['dash', ['短虚线', line('dashed')]],
    ['fade', ['渐隐线', stripe('linear-gradient(90deg,transparent,currentColor,transparent)', '.13em')]],
    ['beads', ['珍珠链', stripe(`radial-gradient(circle,${tint(70)} 44%,transparent 51%)`, '.25em', '.38em')]],
    ['stripe', ['斜纹线', stripe(`repeating-linear-gradient(120deg,${tint(55)} 0 2px,transparent 2px 4px)`, '.25em')]],
    ['lace', ['花瓣边', stripe(`radial-gradient(ellipse at bottom,${tint(38)} 62%,transparent 67%)`, '.35em', '.56em')]],
    ['marker', ['荧光笔', `box-shadow:inset 0 -.42em ${tint(25)}`]],
    ['mist', ['渐变底', `background:linear-gradient(transparent 30%,${tint(28)})`]],
    ['ribbon', ['丝带底', `background:linear-gradient(transparent 50%,${tint(22)} 50% 88%,transparent 88% 94%,${tint(65)} 94%)`]],
    ['tape', ['纸胶带', `background:repeating-linear-gradient(125deg,${tint(8)} 0 4px,${tint(17)} 4px 8px);padding:0 .16em`]],
    ['glow', ['柔光影', `text-shadow:0 .12em .24em ${tint(55)}`]],
    ['echo', ['错位影', `text-shadow:.09em .12em ${tint(28)}`]],
    ['frame', ['引用框', frame('solid')]],
    ['stitch', ['虚线框', frame('dashed')]],
    ['pill', ['胶囊底', `background:${tint(14)};border-radius:1em;padding:0 .42em`]],
    ['side', ['侧边签', `background:${tint(10)};box-shadow:inset .18em 0 ${tint(70)};padding:0 .25em 0 .42em;border-radius:.14em`]],
    ['note', ['便签框', `${frame('solid','.16em')};background:${tint(7)};box-shadow:.12em .14em ${tint(32)}`]],
]);

// The frame surrounds the whole passage. All ornaments are backgrounds, so
// q::before / q::after remain available for the host's quotation marks.
const box = (edge, radius, paint, shadow = 'none') =>
    `border:${edge};border-radius:${radius};padding:.04em .52em;background:${paint};box-shadow:${shadow}`;
const hairline = amount => `1px solid ${tint(amount)}`;
const pin = (at, color) => `radial-gradient(circle at ${at},${color} 0 .095em,transparent .115em)`;
// These small ornaments sit in the padding, without overwriting quote glyphs.
function ornament(shapes) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${shapes}</svg>`;
    return `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
}
const twinkle = ornament('<path fill="#ffd77c" stroke="#b88844" stroke-width="1.5" stroke-linejoin="round" d="M11 1Q12 10 21 11Q12 12 11 23Q10 12 1 11Q10 10 11 1Z"/><circle cx="20" cy="4" r="2" fill="#e99f58"/>');
const blossom = ornament('<g fill="#ffb6c7" stroke="#c76889" stroke-width="1.4"><path d="M12 5C17-2 24 6 18 10C27 14 20 23 15 18C13 27 3 21 7 15C-2 16 0 5 7 8C3 1 10-1 12 5Z"/></g><circle cx="12" cy="12" r="3" fill="#fff3b2"/>');
const bookmark = ornament('<path d="M5 0H19V22L12 16L5 22Z" fill="#cd7d60" stroke="#995c49"/><path d="M8 0V15L12 12L16 15V0" stroke="#ffdda1" fill="none" stroke-width="1.3"/>');

export const frames = new Map([
    ['bubble', ['软糖气泡', box(hairline(48), '.85em .85em .85em .13em',
        `linear-gradient(145deg,${tint(6)},${tint(20)})`, `0 .1em .22em ${tint(14)}`)]],
    ['comic', ['漫画对白', box('1.5px solid currentColor', '.58em .58em .12em .58em',
        `radial-gradient(${tint(16)} .045em,transparent .058em) 0 0 / .31em .31em`, `.12em .13em 0 ${tint(72)}`)]],
    ['letter', ['双线信笺', box(`3px double ${tint(73)}`, '.18em',
        `linear-gradient(90deg,${tint(13)},transparent 35% 65%,${tint(13)})`)]],
    ['patch', ['手缝布贴', box(`1px dashed ${tint(84)}`, '.44em',
        `repeating-linear-gradient(45deg,${tint(9)} 0 2px,${tint(15)} 2px 4px)`, `0 0 0 2px ${tint(19)}`)]],
    ['postage', ['花边邮票', box(`2px dotted ${tint(75)}`, '.12em',
        tint(7), `inset 0 0 0 1px ${tint(38)}`)]],
    ['fold', ['折角便签', box(hairline(52), '.22em .5em .22em .22em',
        `linear-gradient(225deg,${tint(55)} .43em,transparent .45em),linear-gradient(110deg,${tint(18)},${tint(4)})`, `0 2px 0 ${tint(16)}`)]],
    ['ticket', ['电影票根', box(hairline(58), '.22em',
        `${pin('left center','currentColor')},${pin('right center','currentColor')},repeating-linear-gradient(${tint(70)} 0 2px,transparent 2px 4px) .38em 0 / 1px 100% no-repeat,${tint(11)}`) + ';padding-inline:.72em .48em']],
    ['stack', ['叠页手账', box(hairline(60), '.32em',
        tint(5), `.11em .11em 0 #ebafbaab,.22em .22em 0 #73beb0a6`)]],
    ['petal', ['樱花手札', box(hairline(54), '.75em .16em',
        `${blossom} left .15em center / .83em .83em no-repeat,${blossom} right .15em center / .83em .83em no-repeat,linear-gradient(120deg,#f9aeca54,transparent 50%,#f9aeca54)`) + ';padding-inline:1.05em']],
    ['stars', ['星光胶囊', box(hairline(55), '1em',
        `${twinkle} left .16em center / .83em .83em no-repeat,${twinkle} right .16em center / .83em .83em no-repeat,${tint(11)}`) + ';padding-inline:1.05em']],
    ['prism', ['极光玻璃', box(hairline(42), '.48em',
        'linear-gradient(120deg,#64dacd55,#bda4ff3b 52%,#ffa6c651)', 'inset 0 1px 0 #ffffff70,0 .09em .26em #a077ea3d')]],
    ['ledger', ['复古书签', box(hairline(62), '.14em',
        `${bookmark} left .12em top / .92em .92em no-repeat,linear-gradient(90deg,#dea45333,transparent 65%),${tint(6)}`) + ';padding-inline:1.12em .42em']],
]);

export const colorPattern = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;
const styles = new Map([...marks, ...frames, ...lettering]);

export function effectiveInk(id, value) {
    return typeof value === 'string' && colorPattern.test(value) ? value : lettering.get(id)?.[2] || '';
}

export function brushColor(value) {
    return typeof value === 'string' && colorPattern.test(value) ? value : '#ffff0066';
}

// Missing fields inherit individually. "none" opts out of a global setting.
export function appearance(records = [], theme) {
    const result = {};
    const global = records.find(row => row.theme === null);
    const local = records.find(row => row.theme === theme);
    for (const key of ['bodyColor','quoteColor','italicColor','quoteMark','italicMark','quoteBrushColor','italicBrushColor']) {
        const value = local?.[key] ?? global?.[key];
        if (value === 'none' || (typeof value === 'string' &&
            (key.endsWith('Color') ? colorPattern.test(value) : styles.has(value)))) result[key] = value;
    }
    return result;
}

export function markStyle(id, ink, fill) {
    if (!styles.has(id)) return '';
    // Paint every line of a wrapped inline phrase. Leave the original DOM untouched.
    const base = '-webkit-box-decoration-break:clone;box-decoration-break:clone;background:none;border:0;box-shadow:none;text-decoration:none;text-shadow:none';
    let css = styles.get(id)[1];
    if (id === 'brush') css = css(brushColor(fill));
    if (lettering.has(id) && typeof ink === 'string' && ink.length === 9 && colorPattern.test(ink)) {
        // Fade the outline with the glyphs. Do not dim nested text or the backing paper.
        css = css.replace(/(?:-webkit-text-stroke|text-shadow):[^;]*/g, rule =>
            rule.replace(/#[a-f0-9]{6}\b/ig, hex => hex + ink.slice(7)));
    }
    return (base + ';' + css).split(';').map(rule => rule + '!important;').join('');
}

export function appearanceCSS(root, settings) {
    const except = ':where(:not(pre,pre *,code,code *,kbd,samp,a,a *,button,button *,[class*="fa-"],.fa,.icon,[class*="icon-"],[contenteditable="true"],[contenteditable="true"] *))';
    const normal = ':is(p,span,b,strong,div,li,td,small)';
    const quote = ':is(q,blockquote)';
    const italic = ':is(em,i)';
    const color = value => typeof value === 'string' && colorPattern.test(value) ? `color:${value}!important;` : '';
    const body = color(settings.bodyColor);
    let css = body ? `${root},${root} ${normal}:where(:not(q *,blockquote *,em *,i *))${except}{${body}}` : '';
    for (const [key, selector] of [['quote',quote],['italic',italic]]) {
        const id = settings[key+'Mark'];
        const hex = effectiveInk(id, settings[key+'Color']);
        const ink = color(hex);
        const mark = markStyle(id, hex, settings[key+'BrushColor']);
        const target = `${root} ${selector}${except}`;
        if (!ink && !mark) continue;
        if (ink) css += `${target}{${ink}}`;
        // A blockquote can contain its own q, and authors can nest emphasis.
        const outer = `${target}:where(:not(${selector} *))`;
        if (frames.has(id) || stickerBoxes.has(id)) {
            css += `${outer}{${mark}display:inline-block!important;vertical-align:middle;box-sizing:border-box!important;max-width:100%!important;overflow-wrap:anywhere!important;white-space:normal!important;margin-block:.12em!important}`;
            if (key === 'quote') css += `${outer}:is(blockquote){display:block!important;padding-block:.22em!important}
                ${outer}:is(blockquote)>p:first-child{margin-top:0!important}
                ${outer}:is(blockquote)>p:last-child{margin-bottom:0!important}`;
        } else if (lettering.has(id)) {
            if (key === 'quote' && (id.startsWith('wax') || id === 'brush')) {
                // Keep the decoration on the text of a single paragraph.
                // Multiple paragraphs share one shape, or a line-height wax tile.
                const block = `${outer}:is(blockquote)`;
                css += `${outer},${block}>p:only-child{${mark}overflow-wrap:anywhere!important}
                    ${block}>p:only-child{display:inline!important}
                    ${block}:has(>p:only-child){background:none!important;border-image:none!important}`;
                if (id.startsWith('wax')) css += `${block}:not(:has(>p:only-child)){background-position:0 0!important;background-repeat:repeat!important;background-size:6em 1lh!important}`;
            } else css += `${outer}{${mark}overflow-wrap:anywhere!important}`;
        } else if (mark) css += `${target}{${mark}}`;
        // A blockquote often contains its own paragraphs with explicit theme colors.
        // Inherit the nearest styled text so italics inside a quote stay independent.
        if (ink) css += `${root} ${selector}${except} ${normal}${except}{color:inherit!important}`;
    }
    return css;
}
