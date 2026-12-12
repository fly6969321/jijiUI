import { colorPattern } from './text-styles.js';

const clamp = n => Math.min(1, Math.max(0, n));
const byte = n => Math.round(clamp(n) * 255).toString(16).padStart(2, '0');

export function fromHex(rgb, hue = 270) {
    const [r, g, b] = rgb.slice(1, 7).match(/../g).map(v => parseInt(v, 16) / 255);
    const v = Math.max(r, g, b);
    const delta = v - Math.min(r, g, b);
    if (!delta) return { h:hue, s:0, v };
    const sector = v === r ? (g - b) / delta : v === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    return { h:(sector * 60 + 360) % 360, s:delta / v, v };
}

export function toHex({ h, s, v }) {
    const channel = n => {
        const k = (n + h / 60) % 6;
        return byte(v * (1 - s * clamp(Math.min(k, 4 - k))));
    };
    return '#' + channel(5) + channel(3) + channel(1);
}

export function withOpacity(rgb, percent) {
    return rgb.slice(0, 7) + (percent === 100 ? '' : byte(percent / 100));
}

export function parseHex(text) {
    let raw = text.trim().replace(/^#/, '').toLowerCase();
    if (raw.length === 3 || raw.length === 4) raw = raw.replace(/./g, '$&$&');
    return colorPattern.test('#' + raw) ? '#' + raw : '';
}

// When only opacity is changed, start with the color displayed in chat.
export function originalColor(key, dark) {
    const part = {body:'p', quote:'q,blockquote', italic:'em,i:not([class])'}[key];
    const node = document.querySelector(`#chat .mes .mes_text :is(${part})`) || document.querySelector('#chat .mes_text');
    const fallback = dark ? '#faf7ed' : '#383543';
    if (!node) return fallback;
    const css = getComputedStyle(node).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return css ? '#' + css.slice(1).map(n => byte(+n / 255)).join('') : fallback;
}

// Bind once per rendered editor. Keep the exact cursor position during a drag,
// including the hue at zero saturation and saturation at the black edge.
export function bindPalette(root, key, change, notice) {
    const get = id => root.querySelector('#ink' + id);
    const panel = root.querySelector('.inkPalette');
    const pad = get('Pad'), hue = get('Hue'), alpha = get('Alpha');
    const input = get('Hex'), picker = get('Picker');
    let hsv, rgb, suffix, original;
    function sync(value) {
        const hex = colorPattern.test(value) ? value : '';
        const next = hex.slice(0, 7) || (original ??= originalColor(key, root.closest('.dark')));
        if (next !== rgb) {
            hsv = fromHex(next, hsv?.h);
            rgb = next;
        }
        suffix = hex.slice(7);
        const opacity = suffix ? Math.round(parseInt(suffix,16) * 100 / 255) : 100;
        input.dataset.saved = hex.toUpperCase();
        if (root.getRootNode().activeElement !== input) input.value = input.dataset.saved;
        picker.value = rgb;
        hue.value = Math.round(hsv.h);
        alpha.value = opacity;
        get('HueText').textContent = hue.value + '°';
        get('AlphaText').textContent = opacity + '%';
        panel.style.setProperty('--hue', hsv.h);
        panel.style.setProperty('--rgb', rgb);
        panel.style.setProperty('--sat', hsv.s * 100 + '%');
        panel.style.setProperty('--val', (1 - hsv.v) * 100 + '%');
        pad.setAttribute('aria-label', `饱和度 ${Math.round(hsv.s*100)}%，明度 ${Math.round(hsv.v*100)}%，可用方向键调节`);
        for (const item of panel.querySelectorAll('.inkSwatches button')) {
            const chosen = !!hex && item.dataset.value === rgb;
            item.setAttribute('aria-pressed', String(chosen));
        }
    }
    function pick(hex, preview = false) {
        change(hex.length === 9 ? hex : hex + suffix, preview);
    }
    function update(preview) {
        rgb = toHex(hsv);
        pick(rgb, preview);
    }
    // Only the final gesture writes to IndexedDB. Pointer capture lets the
    // finger travel beyond the edges while the rest of the panel stays scrollable.
    function move(e) {
        if (!pad.hasPointerCapture(e.pointerId)) return;
        const box = pad.getBoundingClientRect();
        hsv.s = clamp((e.clientX - box.left) / box.width);
        hsv.v = clamp(1 - (e.clientY - box.top) / box.height);
        update(true);
    }
    pad.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        pad.setPointerCapture(e.pointerId);
        move(e);
    });
    pad.addEventListener('pointermove', move);
    pad.addEventListener('lostpointercapture', () => update(false));
    pad.addEventListener('keydown', e => {
        const step = e.shiftKey ? .1 : .01;
        if (e.key === 'ArrowLeft') hsv.s = clamp(hsv.s - step);
        else if (e.key === 'ArrowRight') hsv.s = clamp(hsv.s + step);
        else if (e.key === 'ArrowDown') hsv.v = clamp(hsv.v - step);
        else if (e.key === 'ArrowUp') hsv.v = clamp(hsv.v + step);
        else return;
        e.preventDefault();
        update(false);
    });
    hue.addEventListener('input', () => {
        hsv.h = hue.valueAsNumber;
        if (!hsv.s) hsv.s = .65;
        if (!hsv.v) hsv.v = .8;
        update(true);
    });
    alpha.addEventListener('input', () => change(withOpacity(rgb, alpha.valueAsNumber), true));
    for (const range of [hue, alpha]) range.addEventListener('change', () => pick(rgb));
    picker.addEventListener('input', () => pick(picker.value));
    input.addEventListener('input', () => {
        const hex = parseHex(input.value);
        if (hex && input.value.trim().length >= 6) pick(hex);
    });
    input.addEventListener('change', () => {
        const hex = parseHex(input.value);
        if (!input.value.trim()) change('none');
        else if (!hex) notice('请输入 3、4、6 或 8 位十六进制色号');
        else pick(hex);
        input.value = input.dataset.saved;
    });
    return { sync, pick };
}
