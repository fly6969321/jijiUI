// Pure helpers. Nothing in this file reads or mutates the SillyTavern DOM.
export const SIDES = ['bot', 'user'];
export const keyOf = name => String(name).normalize('NFC').toLowerCase();
const utf8 = new TextEncoder();
const invalid = /[\x00-\x1f\x7f-\x9f<>:"/\\|?*]/g;
const reserved = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i;

// ST sanitizes the filename on save. Resolve collisions *before* posting instead
// of letting two names collapse onto the same file, including on Windows.
export function diskKey(name) {
    return keyOf(String(name).replace(invalid, ''));
}
export function availableName(value, taken) {
    let base = value.normalize('NFC').replace(invalid, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    if (!base) throw Error('缺少有效的美化名称');
    if (reserved.test(base)) base = '_' + base;
    const chars = [...base];
    while (chars.length > 160) chars.length = 160;
    while (utf8.encode(chars.join('')).length > 220) chars.pop();
    base = chars.join('').trimEnd();
    let result = base;
    for (let i = 2; taken.has(diskKey(result)); ++i) result = `${base} (${i})`;
    taken.add(diskKey(result));
    return result;
}

function property(key, value, model) {
    // Dark Lite stores empty strings for these flags. Other stock themes use booleans.
    if (key === 'enableZenSliders' || key === 'enableLabMode') {
        if (value === '') return false;
        model = false;
    }
    if (key === 'custom_css') {
        if (typeof value !== 'string') throw Error('custom_css 应为文本');
        return value;
    }
    if (key.endsWith('_color')) {
        if (typeof value !== 'string' || !/^(?:#[a-f\d]{3,8}|(?:rgba?|hsla?)\([\d.,%+\- /\s]+\)|[a-z]+)$/i.test(value.trim())
            || (globalThis.CSS && !CSS.supports('color', value.trim()))) throw Error(`${key} 颜色无效`);
        // ST 1.19 splits the primary text color at parentheses and commas.
        if (key === 'main_text_color' && !/^rgba?\([\d.]+,/.test(value.replace(/\s/g, ''))) {
            if (!globalThis.document) throw Error('主文字颜色需要 RGB 格式');
            const brush = document.createElement('canvas').getContext('2d');
            brush.fillStyle = value;
            brush.fillRect(0,0,1,1);
            const [r,g,b,a] = brush.getImageData(0,0,1,1).data;
            return 'rgba(' + [r,g,b,a/255].join(',') + ')';
        }
        return value.trim();
    }
    if (key === 'media_display' && !['list','gallery'].includes(value)) throw Error('媒体样式无效');
    if (key === 'toastr_position' && !/^toast-(top|bottom)-(left|right|center)$/.test(value)) throw Error('通知位置无效');
    if (typeof model === 'boolean' && (value === 'false' || value === 'true')) return value === 'true';
    if (typeof model === 'number') {
        if (typeof value === 'string' && value.trim()) value = Number(value);
        const [min, max] = ({
            font_scale: [0.25, 4], chat_width: [1, 100], avatar_style: [0, 3],
            chat_display: [0, 2], shadow_width: [0, 100], blur_strength: [0, 200],
        })[key] || [-10000, 10000];
        if (!Number.isFinite(value) || value < min || value > max ||
            (['avatar_style','chat_display'].includes(key) && !Number.isInteger(value))) throw Error(`${key} 数值不合适`);
    }
    if (typeof value !== typeof model || !['boolean','number','string'].includes(typeof value)) throw Error(`${key} 格式不对`);
    return value;
}

export function normalizeTheme(raw, fallback, snapshot, taken) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('不是美化对象');
    // Only accept native theme properties. Do not carry Chat Completion presets,
    // extension settings or a previous theme's custom CSS into a new file.
    const item = { ...snapshot, custom_css: '' };
    let recognized = false;
    for (const key of Object.keys(snapshot)) {
        if (key === 'name' || !Object.hasOwn(raw, key) || raw[key] == null) continue;
        item[key] = property(key, raw[key], snapshot[key]);
        if (key.endsWith('_color') || ['font_scale','custom_css','avatar_style','chat_display','blur_strength','chat_width','fast_ui_mode'].includes(key)) recognized = true;
    }
    if (!recognized) throw Error('找不到酒馆美化字段');
    const requested = typeof raw.name === 'string' && raw.name.trim() ? raw.name : fallback;
    item.name = availableName(requested, taken);
    return { item, renamed: item.name !== requested, external: /@import\b|url\s*\(/i.test(item.custom_css) };
}

export async function prepareFiles(files, snapshot, names) {
    const taken = new Set(names.map(diskKey));
    const rows = [], skipped = [];
    for (const file of files) {
        try {
            const base = file.name.replace(/\.(json|css)$/i, '');
            const source = (await file.text()).replace(/^\uFEFF/, '').trim();
            if (!source) throw Error('文件为空');
            const data = /\.css$/i.test(file.name) ? { name: base, custom_css: source } : JSON.parse(source);
            const items = Array.isArray(data) ? data : Array.isArray(data?.themes) ? data.themes : [data];
            if (!items.length) throw Error('美化列表为空');
            for (const [i, raw] of items.entries()) {
                try {
                    rows.push(normalizeTheme(raw, items.length > 1 ? `${base} ${i + 1}` : base, snapshot, taken));
                } catch (e) {
                    skipped.push(`${file.name}${items.length > 1 ? ' #' + (i + 1) : ''} · ${e.message}`);
                }
            }
        } catch (e) {
            skipped.push(`${file.name} · ${e instanceof SyntaxError ? 'JSON 格式有误' : e.message}`);
        }
    }
    return { rows, skipped };
}

// Banner themes may already start well above 160px. Keep the original
// fine-grained range for small portraits and room to enlarge wide ones.
export function avatarLimits(width) {
    const pixels = Math.max(1, Math.round(width));
    return { size:[Math.min(16, pixels), Math.max(160, Math.ceil(pixels * 1.5))], x:[-150, 150], y:[-150, 150] };
}

export function clamp([min, max], n) {
    return Math.max(min, Math.min(max, Math.round(Number(n) || 0)));
}

export const avatarSelector = side =>
    `#chat .mes[is_user="${side === 'user'}"]:not([is_system="true"]) .mesAvatarWrapper .avatar`;

// Only picture settings may change the photo's position or scale.
function adjustment(item, base) {
    const limits = avatarLimits(base?.width ?? 0);
    const x = clamp(limits.x, item?.x), y = clamp(limits.y, item?.y);
    // Keep fractional layout pixels so the first step is exactly 1px.
    const delta = item?.size != null && base?.width ? clamp(limits.size, item.size) - Math.round(base.width) : 0;
    return { x, y, ratio:delta ? (base.width + delta) / base.width : 1 };
}

function transformCSS(selector, { x, y, ratio }, base) {
    if (!x && !y && ratio === 1) return '';
    const rules = [];
    let move = '';
    if (x || y) {
        // Leave the theme's own translate (often -50% for centering) intact.
        if (base?.translated) move = `translate(${x}px,${y}px) `;
        else rules.push(`translate:${x}px ${y}px!important`);
    }
    if (ratio !== 1 || move) {
        const dx = base.dx * (1 - ratio), dy = base.dy * (1 - ratio);
        const center = dx || dy ? `translate(${dx}px,${dy}px) ` : '';
        const scale = ratio !== 1 ? `scale(${ratio})` : '';
        rules.push(`transform:${move}${base.matrix} ${center}${scale}!important`);
    }
    return `${selector}{${rules.join(';')};transition:none!important}`;
}

// Start with the currently visible photo, including any previous zoom or pan.
// After the first edit all four values stay fixed in chat pixels.
export function cropControls(base, item, picture = adjustment(item, base)) {
    const box = base.frame;
    const { size, x, y } = avatarLimits(base.width);
    const limits = { x, y }, values = {width:0, height:0, x:0, y:0};
    for (const [axis, pos] of [['width','x'], ['height','y']]) {
        const length = base[axis] * picture.ratio;
        const offset = picture[pos] - (box[pos] || 0);
        const half = box.clipped ? box[axis] / 2 : Infinity;
        const start = Math.max(-half, offset - length / 2);
        const end = Math.min(half, offset + length / 2);
        const visible = Math.max(1, Math.round(end > start ? end - start : box[axis]));
        const center = end > start ? (start + end) / 2 : 0;
        // A smaller photo must not contract an already saved window.
        const saved = clamp([0, Math.ceil(base[axis] * size[1] / base.width)], item?.crop?.[axis]);
        limits[axis] = [Math.min(8, visible, saved || Infinity), Math.max(visible, Math.round(length), saved)];
        values[axis] = saved || visible;
        values[pos] = clamp(limits[pos], item?.crop?.[pos] ?? center);
    }
    return { limits, values };
}

function cropCSS(selector, item, base, picture) {
    if (!item.crop || !base?.frame) return '';
    const { values:crop } = cropControls(base, item, picture);
    const box = base.frame;
    // Keep subpixel dimensions so each step changes the total span by 1px.
    const width = base.width + crop.width - Math.round(base.width);
    const height = base.height + crop.height - Math.round(base.height);
    const w = base.width * picture.ratio, h = base.height * picture.ratio;
    const dx = box.x + crop.x - picture.x, dy = box.y + crop.y - picture.y;
    const left = ((w - width) / 2 + dx) / w;
    const top = ((h - height) / 2 + dy) / h;
    const right = ((w - width) / 2 - dx) / w;
    const bottom = ((h - height) / 2 - dy) / h;
    const pct = n => (n * 100) + '%';
    let rule;
    if (base.hasClipPath) {
        // Intersect with a theme's existing irregular clip, never replace it.
        const previous = base.mask ? ' intersect, ' + base.mask : '';
        rule = `mask:linear-gradient(black,black) ${left * base.localWidth}px ${top * base.localHeight}px` +
            ` / ${pct(width/w)} ${pct(height/h)} no-repeat${previous}!important`;
    } else {
        const round = box.radius ? ' round ' + box.radius : '';
        rule = `clip-path:inset(${pct(top)} ${pct(right)} ${pct(bottom)} ${pct(left)}${round})!important`;
    }
    // Keep native overflow unless the new window reaches outside the old one.
    const extendsBox = width + 2 * Math.abs(crop.x) > box.width || height + 2 * Math.abs(crop.y) > box.height;
    const open = box.clipped && (extendsBox || box.radius) ? `${selector}{overflow:visible!important}` : '';
    return `${open}${selector} img{${rule};transition:none!important}`;
}

export function avatarCSS(profile, bases = {}) {
    return SIDES.flatMap(side => {
        const item = profile?.[side];
        if (!item) return [];
        const selector = avatarSelector(side).replace('#chat', '#chat#chat');
        const base = bases[side];
        // Legacy area/frame transforms must not be reinterpreted as a crop.
        const picture = adjustment(item, base);
        return [
            transformCSS(selector + ' img', picture, base),
            cropCSS(selector, item, base, picture),
        ];
    }).filter(Boolean).join('\n');
}

// Retain the initial unbound theme across A → B → group transitions. A user's
// manual switch during a bound chat becomes their new baseline on leaving it.
export function transition(current, target, previous, available) {
    const returning = previous?.applied === current ? previous.before : '';
    if (target && available.has(target)) {
        return { next: target, previous: { before: returning || current, applied: target } };
    }
    return { next: available.has(returning) ? returning : current, previous: null };
}

export function removeReferences(state, names) {
    state.links = state.links.filter(l => !names.has(l.theme));
    state.profiles = state.profiles.filter(p => !names.has(p.theme));
    if (state.previous && (names.has(state.previous.before) || names.has(state.previous.applied))) state.previous = null;
}
