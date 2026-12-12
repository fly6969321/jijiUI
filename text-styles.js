// Only allow predefined decorations and six-digit colors into the chat stylesheet.
// All marks use the text color, so they work with light and dark themes.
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

export const colorPattern = /^#[0-9a-f]{6}$/i;

// Missing fields inherit individually. "none" opts out of a global setting.
export function appearance(records = [], theme) {
    const result = {};
    const global = records.find(row => row.theme === null);
    const local = records.find(row => row.theme === theme);
    for (const key of ['bodyColor','quoteColor','italicColor','quoteMark','italicMark']) {
        const value = local?.[key] ?? global?.[key];
        if (value === 'none' || (typeof value === 'string' &&
            (key.endsWith('Color') ? colorPattern.test(value) : marks.has(value)))) result[key] = value;
    }
    return result;
}

export function markStyle(id) {
    if (!marks.has(id)) return '';
    // Paint every line of a wrapped inline phrase. Leave the original DOM untouched.
    const base = '-webkit-box-decoration-break:clone;box-decoration-break:clone;background:none;border:0;box-shadow:none;text-decoration:none;text-shadow:none';
    return (base + ';' + marks.get(id)[1]).split(';').map(rule => rule + '!important;').join('');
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
        const ink = color(settings[key+'Color']);
        const mark = markStyle(settings[key+'Mark']);
        if (!ink && !mark) continue;
        css += `${root} ${selector}${except}{${ink}${mark}}`;
        // A blockquote often contains its own paragraphs with explicit theme colors.
        // Inherit the nearest styled text so italics inside a quote stay independent.
        if (ink) css += `${root} ${selector}${except} ${normal}${except}{color:inherit!important}`;
    }
    return css;
}
