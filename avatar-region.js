// The browser resolves the active theme's var(), calc(), media queries and
// cascade. Read used CSS lengths before installing any local overrides.
function region(style, id, label, suffix, inner = false) {
    const width = parseFloat(style.width), height = parseFloat(style.height);
    if (!(width > 0 && height > 0) || style.display === 'none' || style.display === 'contents') return;
    const positioned = style.position !== 'static';
    return {
        id, label, suffix, inner, width, height, position:style.position,
        x:positioned ? parseFloat(style.left) || 0 : 0,
        y:positioned ? parseFloat(style.top) || 0 : 0,
        marginRight:parseFloat(style.marginRight) || 0,
        marginBottom:parseFloat(style.marginBottom) || 0,
    };
}

// Pseudo-element left/top are relative to the containing block's padding edge.
function origin(node, face) {
    const box = face.getBoundingClientRect();
    for (let parent = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.position === 'static' && style.transform === 'none' && style.filter === 'none'
            && style.perspective === 'none' && style.contain === 'none') continue;
        const rect = parent.getBoundingClientRect();
        return {x:box.left-rect.left-parent.clientLeft, y:box.top-rect.top-parent.clientTop};
    }
    return {x:box.left + scrollX, y:box.top + scrollY};
}

export function measureRegions(face) {
    const header = face.closest('.mesAvatarWrapper');
    const style = getComputedStyle(face);
    const container = region(style, 'container', '头像容器', '');
    if (container) container.blockParent = face.parentElement === header && getComputedStyle(header).display === 'block';
    const decorations = [];
    // A header can also contain names, timers and counters. Only expose
    // independently positioned artwork. Never resize the header itself.
    for (const [node, part, label] of [[header,'outer','外层'], [face,'inner','容器']]) {
        for (const layer of ['before','after']) {
            const s = getComputedStyle(node, '::'+layer);
            if (s.content === 'none' || s.content === 'normal' || s.display === 'none' ||
                s.position !== 'absolute' || (!/^"\s*"$/.test(s.content) && !s.content.startsWith('url('))) continue;
            const artwork = s.backgroundImage !== 'none' || (s.maskImage && s.maskImage !== 'none') ||
                s.content.startsWith('url(') || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) ||
                s.filter !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none') ||
                s.backgroundColor !== 'rgba(0, 0, 0, 0)';
            if (!artwork) continue;
            const item = region(s, part+'-'+layer, label+(layer === 'before' ? '①' : '②'),
                '::'+layer, node === face && (style.position !== 'static' || style.transform !== 'none'));
            if (item) {
                item.origin = item.inner ? {x:0,y:0} : origin(node, face);
                if (s.backgroundImage !== 'none') item.background = s.backgroundSize;
                if (s.maskImage && s.maskImage !== 'none') item.mask = s.maskSize;
                decorations.push(item);
            }
        }
    }
    return {container, decorations};
}

const axes = ['width', 'height', 'x', 'y'];
export function regionControls(source, item) {
    const limits = {}, values = {};
    if (source) {
        const delta = item?.regions?.[source.id];
        for (const key of axes) {
            const original = Math.round(source[key]);
            const [min,max] = limits[key] = key === 'width' || key === 'height'
                ? [Math.min(8,original), Math.max(160,original*2)]
                : [original-150,original+150];
            values[key] = Math.max(min, Math.min(max, original + Math.round(Number(delta?.[key]) || 0)));
        }
    }
    return { limits, values };
}

function changes(source, item) {
    if (!source || !item?.regions?.[source.id]) return;
    const {values} = regionControls(source, item);
    const delta = {};
    for (const axis of axes) delta[axis] = values[axis] - Math.round(source[axis]);
    if (Object.values(delta).some(Boolean)) return delta;
}

const px = value => Math.round(value * 1000) / 1000 + 'px';
function rule(selector, props) {
    return selector + '{' + Object.entries(props).map(([k,v]) => k+':'+v+'!important').join(';') + '}';
}

// Scale each ornament about the original container, including its distance
// from the top-left corner. Inner layers already inherit the parent's motion.
export function decorationRegion(source, base, item, shift) {
    const delta = changes(base.container, item);
    if (!delta) return source;
    const follow = item.followDecor !== false;
    const result = {...source};
    for (const [axis, pos] of [['width','x'], ['height','y']]) {
        const scale = follow ? 1 + delta[axis] / base.container[axis] : 1;
        const move = shift?.container[pos] ?? delta[pos];
        result[axis] = source[axis] * scale;
        result[pos] += (source[pos] - source.origin[pos]) * (scale - 1);
        if (follow && !source.inner) result[pos] += move;
        if (!follow && source.inner) result[pos] -= move;
    }
    return result;
}

function dimensions(source, d, pin = false) {
    const props = {
        width:px(source.width + (d?.width || 0)), height:px(source.height + (d?.height || 0)),
        'min-width':'0', 'min-height':'0', 'max-width':'none', 'max-height':'none', transition:'none',
    };
    if (d?.x || pin) {
        props.left = px(source.x + (d?.x || 0));
        props.right = 'auto';
    }
    if (d?.y || pin) {
        props.top = px(source.y + (d?.y || 0));
        props.bottom = 'auto';
    }
    return props;
}

export function regionCSS(selector, item, base, shift) {
    if (!item?.regions || !base) return '';
    const {container, decorations = []} = base;
    const delta = changes(container, item);
    let css = '';
    if (delta) {
        const props = dimensions(container, delta);
        props.flex = 'none';
        if (container.position === 'static' && (delta.x || delta.y)) props.position = 'relative';
        if (!['absolute','fixed'].includes(container.position)) {
            // Reserve the original space in normal flow for the message and counters.
            if (delta.width) props['margin-right'] = px(container.marginRight - delta.width);
            if (delta.height) props['margin-bottom'] = px(container.marginBottom - delta.height);
            // A last child's margin can collapse out of a plain block header.
            if (delta.height && container.blockParent) css += rule(selector.slice(0,-' .avatar'.length), {display:'flow-root'});
        }
        // Keep overhanging artwork visible on themes with their own inner decoration.
        if (!decorations.some(s => s.id.startsWith('inner-'))) props.overflow = 'hidden';
        css += rule(selector, props);
        // Defeat percentage sizing of the child, without scaling the picture
        // or replacing a mask, border radius, object-fit or clip-path.
        if (base.imageWidth && base.imageHeight) {
            css += rule(selector+' img', {width:base.imageWidth, height:base.imageHeight, flex:'none',
                'min-width':'0','min-height':'0','max-width':'none','max-height':'none',transition:'none'});
        }
    }
    for (const source of decorations) {
        const linked = decorationRegion(source, base, item, shift);
        const d = changes(linked, item);
        if (!d && !delta) continue;
        const target = source.id.startsWith('outer-') ? selector.slice(0,-' .avatar'.length) : selector;
        const props = dimensions(linked, d, !!delta);
        // A fixed background-size can otherwise leave the artwork unchanged
        // even though its positioning box is larger. Percentages scale natively.
        for (const name of ['background','mask']) {
            const size = source[name];
            if (!size || !/^[\d.]+px(?: (?:[\d.]+px|auto))?$/.test(size)) continue;
            const [w,h] = size.split(' ');
            const width = px(parseFloat(w)*parseFloat(props.width)/source.width);
            const height = !h || h === 'auto' ? 'auto' : px(parseFloat(h)*parseFloat(props.height)/source.height);
            props[name+'-size'] = width+' '+height;
        }
        css += rule(target+source.suffix, props);
    }
    return css;
}
