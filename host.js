import { getThemeObject } from '/scripts/power-user.js';
import { getCurrentUserHandle } from '/scripts/user.js';
import { is_send_press, saveSettings } from '/script.js';
import { SIDES, avatarSelector, avatarCSS, diskKey, prepareFiles, removeReferences, transition } from './core.js';
import { measureRegions } from './avatar-region.js';
import { FontLibrary } from './fonts.js';
import { chatPosition, previewStyles } from './preview.js';

export const context = () => globalThis.SillyTavern.getContext();
export const active = () => context().powerUserSettings.theme || '';
export const select = () => document.getElementById('themes');
export const names = () => [...new Set(Array.from(select().options, o => o.value).filter(Boolean))];
export function card() {
    const { groupId, characterId, characters } = context();
    if (groupId != null && groupId !== '') return null;
    const item = characters[characterId];
    return item?.avatar && item.avatar !== 'none' ? item : null;
}

async function post(url, body) {
    const response = await fetch(url, {
        method: 'POST', headers: context().getRequestHeaders(), body: JSON.stringify(body),
        cache: 'no-store', signal: AbortSignal.timeout?.(45000),
    });
    if (!response.ok) throw Error(`酒馆请求失败 (${response.status})`);
    return response;
}

async function savedThemes() {
    const { themes } = await (await post('/api/settings/get', {})).json();
    if (!Array.isArray(themes)) throw Error('无法读取美化列表，请刷新酒馆');
    return themes.filter(t => typeof t?.name === 'string' && t.name);
}

function css(id) {
    const node = document.createElement('style');
    node.id = id;
    document.head.append(node);
    return node;
}

function transformBase(target, width) {
    const style = getComputedStyle(target);
    const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
    return {
        width,
        matrix:style.transform === 'none' ? '' : style.transform,
        translated:!!style.translate && style.translate !== 'none',
        dx:target.offsetWidth / 2 - ox, dy:target.offsetHeight / 2 - oy,
    };
}

function geometry(face, image) {
    const message = face.closest('.mes').getBoundingClientRect();
    const box = face.getBoundingClientRect(), photo = image?.getBoundingClientRect();
    return {
        left:box.left - message.left, top:box.top - message.top,
        cx:photo && photo.left + photo.width / 2 - message.left,
        cy:photo && photo.top + photo.height / 2 - message.top,
    };
}

function measureAvatar(face) {
    const image = face.querySelector('img');
    const photo = image?.getBoundingClientRect();
    const box = face.getBoundingClientRect();
    if ((!photo?.width || !photo.height) && (!box.width || !box.height)) return null;
    const picture = photo?.width && photo.height ? getComputedStyle(image) : null;
    return {
        face, image, original:geometry(face, image), ...measureRegions(face),
        imageWidth:picture?.width, imageHeight:picture?.height,
        ...(picture ? transformBase(image, photo.width) : {width:box.width,dx:0,dy:0,matrix:''}),
    };
}

// Changing a containing block can re-center a flex child or move a 50%-anchored
// decoration. Cancel just that displacement, keeping the user's own pan/zoom.
function alignment(base, item) {
    const {original, face, image} = base;
    const current = geometry(face, image);
    const x = original.cx + (item.x || 0) - current.cx;
    const y = original.cy + (item.y || 0) - current.cy;
    const container = {x:current.left-original.left, y:current.top-original.top};
    return {x:Math.abs(x) > .001 ? x : 0, y:Math.abs(y) > .001 ? y : 0, container};
}

function avatarBase(side) {
    // Some layouts suppress the opening message's avatar.
    for (const face of document.querySelectorAll(avatarSelector(side))) {
        const base = measureAvatar(face);
        if (base) return base;
    }
    return null;
}

export class Wardrobe {
    constructor() {
        this.state = context().extensionSettings.jijiWardrobe ??= { links: [], profiles: [], previous: null };
        this.avatarStyle = css('jiji-avatar-styles');
        this.bases = {};
        this.fonts = new FontLibrary(getCurrentUserHandle(), css('jiji-font-styles'));
        this.pending = new Set();
        this.removed = new Set();
        this.lastTheme = null;
        this.onUpdate = () => {};
    }
    get needsReload() { return !!(this.pending.size || this.removed.size); }
    link(avatar) { return this.state.links.find(l => l.avatar === avatar)?.theme || ''; }
    save() { context().saveSettingsDebounced(); }
    bind(avatar, theme) {
        if (theme && !names().includes(theme)) throw Error('请先刷新酒馆再选择这套美化');
        this.state.links = this.state.links.filter(l => l.avatar !== avatar);
        if (theme) this.state.links.push({ avatar, theme });
        if (avatar === card()?.avatar) this.follow();
        this.save();
    }
    activate(theme) {
        if (!names().includes(theme)) throw Error('这套美化尚未载入，请刷新酒馆');
        const picker = select();
        picker.value = theme;
        picker.dispatchEvent(new Event('change', { bubbles: true }));
        if (active() !== theme) throw Error('酒馆未能切换美化');
        this.sync();
    }
    follow() {
        const target = this.state.paused ? '' : this.link(card()?.avatar);
        const { next, previous } = transition(active(), target, this.state.previous, new Set(names()));
        if (next && next !== active()) this.activate(next);
        if (JSON.stringify(previous) !== JSON.stringify(this.state.previous)) {
            this.state.previous = previous;
            this.save();
        }
        this.sync(true);
    }
    profile(avatar = '', theme = active()) {
        return this.state.profiles.find(p => p.theme === theme && p.avatar === avatar);
    }
    effective() {
        const theme = this.preview?.name ?? active();
        return this.profile(card()?.avatar || '', theme) || this.profile('', theme);
    }
    setPersonal(enabled) {
        const avatar = card()?.avatar;
        if (!avatar) return;
        this.state.profiles = this.state.profiles.filter(p => p.theme !== active() || p.avatar !== avatar);
        if (enabled) this.state.profiles.push({ ...this.profile(), theme: active(), avatar });
        this.applyAvatar();
        this.save();
    }
    edit(side, patch, region = null) {
        let p = this.effective();
        if (!p) {
            p = { theme: active(), avatar: '' };
            this.state.profiles.push(p);
        }
        // Keep v1.2.6 picture settings at the top level. Copy on write so
        // personal changes cannot leak into the shared theme profile.
        const next = { ...p[side] };
        if (region) {
            // Deltas keep percentage and calc() based themes responsive on rotation.
            const regions = { ...next.regions };
            const changes = { ...regions[region.id] };
            if (patch) {
                for (const [key, value] of Object.entries(patch)) {
                    changes[key] = value - Math.round(region[key]);
                    if (!changes[key]) delete changes[key];
                }
            }
            if (patch && Object.keys(changes).length) regions[region.id] = changes;
            else delete regions[region.id];
            if (Object.keys(regions).length) next.regions = regions;
            else delete next.regions;
            // Old header transforms and image crops have no container equivalent.
            delete next.area; delete next.frame; delete next.crop;
        } else if (patch) Object.assign(next, patch);
        else { delete next.size; delete next.x; delete next.y; }
        if (Object.keys(next).length) p[side] = next;
        else delete p[side];
        if (!p.avatar && !p.bot && !p.user) this.state.profiles = this.state.profiles.filter(x => x !== p);
        this.applyAvatar();
        this.save();
    }
    avatarMetrics(side) {
        const cached = this.bases[side];
        return this.effective()?.[side] && cached?.face.isConnected ? cached : avatarBase(side);
    }
    applyAvatar(refresh = false) {
        const profile = this.effective();
        const sides = SIDES.filter(side => profile?.[side]);
        if (!sides.length) {
            this.bases = {};
            this.avatarStyle.textContent = '';
            return;
        }
        if (refresh || sides.some(side => !this.bases[side]?.face.isConnected)) {
            // Measure once in the untouched theme, never against our previous
            // scale. Disable transitions for this layout read and reuse it while dragging.
            this.avatarStyle.textContent = `
                #chat#chat .mesAvatarWrapper .avatar, #chat#chat .mesAvatarWrapper .avatar img,
                #chat#chat .mesAvatarWrapper::before, #chat#chat .mesAvatarWrapper::after,
                #chat#chat .mesAvatarWrapper .avatar::before, #chat#chat .mesAvatarWrapper .avatar::after {transition:none!important}`;
            this.bases = {};
            for (const side of sides) this.bases[side] = avatarBase(side);
        }
        this.avatarStyle.textContent = avatarCSS(profile, this.bases);
        const shifts = {};
        for (const side of sides) {
            const base = this.bases[side];
            if (!base) continue;
            base.shift = null;
            if (!base.container || !profile[side].regions?.container) continue;
            const shift = base.shift = alignment(base, profile[side]);
            if (shift.x || shift.y || base.decorations.length) shifts[side] = shift;
        }
        if (Object.keys(shifts).length) this.avatarStyle.textContent = avatarCSS(profile, this.bases, shifts);
    }
    sync(force = false) {
        if (!force && this.lastTheme === active()) return;
        this.onPreviewCancel?.();
        this.lastTheme = active();
        this.applyAvatar(true);
        this.fonts.apply(active()).then(() => this.onFontUpdate?.())
            .catch(() => globalThis.toastr?.warning('叽叽主题 · 字体加载失败，请在字体库重新选择'));
        this.onUpdate();
    }
    start() {
        const { eventSource: bus, eventTypes: ev } = context();
        const on = (key, fn) => { if (ev[key]) bus.on(ev[key], fn); };
        on('APP_READY', () => this.follow());
        on('CHAT_CHANGED', () => this.follow());
        on('SETTINGS_UPDATED', () => this.sync());
        on('CHARACTER_RENAMED', (oldId, newId) => {
            if (!oldId || !newId) return;
            for (const entry of [...this.state.links, ...this.state.profiles]) {
                if (entry.avatar === oldId) entry.avatar = newId;
            }
            this.save();
            this.sync(true);
        });
        on('CHARACTER_DELETED', ({ character } = {}) => {
            const avatar = character?.avatar;
            if (!avatar) return;
            this.state.links = this.state.links.filter(l => l.avatar !== avatar);
            this.state.profiles = this.state.profiles.filter(p => p.avatar !== avatar);
            this.save();
        });
        // Restore the old layout before the native theme handler sets the new one.
        select().addEventListener('change', () => this.onPreviewCancel?.(), true);
        select().addEventListener('change', () => queueMicrotask(() => this.sync()));
        new MutationObserver(() => this.sync()).observe(select(), { childList: true });
        // The CSS editor can update the active theme without changing its name.
        const custom = document.getElementById('custom-style');
        if (custom) new MutationObserver(() => {
            this.applyAvatar(true);
            this.onAvatarLayout?.();
        }).observe(custom, {childList:true, characterData:true, subtree:true});
        // A saved theme can activate before its first message has been rendered.
        const chat = document.getElementById('chat');
        if (chat) {
            new MutationObserver(() => {
                const profile = this.effective();
                if (SIDES.some(side => profile?.[side] && !this.bases[side]?.face.isConnected)) this.applyAvatar(true);
                this.onAvatarLayout?.();
            }).observe(chat, { childList:true });
            chat.addEventListener('load', e => {
                const face = e.target.closest?.('.mesAvatarWrapper .avatar');
                if (!face) return;
                const side = face.closest('.mes')?.getAttribute('is_user') === 'true' ? 'user' : 'bot';
                if (this.bases[side] && this.bases[side].face !== face) return;
                if (this.effective()?.[side]) this.applyAvatar(true);
                this.onAvatarLayout?.(side);
            }, true);
        }
        let resizeFrame;
        window.addEventListener('resize', () => {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(() => {
                this.applyAvatar(true);
                this.onAvatarLayout?.();
            });
        });
        this.sync(true);
    }
    async previewTheme(name) {
        const current = getThemeObject(active());
        if (name === active()) return current;
        // 1.19 returns all saved themes in one request. Share it while browsing
        // the library, including when the user backs out during a slow fetch.
        const request = this.previewThemes ??= savedThemes();
        try {
            const theme = (await request).find(t => t.name === name);
            if (!theme) throw Error('找不到这套美化，请刷新酒馆后重试');
            return { ...current, ...theme };
        } catch (error) {
            if (this.previewThemes === request) this.previewThemes = null;
            throw error;
        }
    }
    showPreview(theme) {
        const position = chatPosition();
        const previous = active();
        const preview = this.preview = {
            name:theme.name, previous, position, restore:theme.name === previous ? null : previewStyles(theme),
        };
        if (!preview.restore) return;
        this.applyAvatar(true);
        position();
        this.fonts.preview(theme.name).catch(() => {
            if (this.preview === preview) this.onPreviewFontError?.();
        });
    }
    endPreview() {
        const preview = this.preview;
        if (!preview) return;
        this.preview = null;
        const unchanged = preview.previous === active();
        if (preview.restore) {
            preview.restore(unchanged);
            this.fonts.restore(active()).catch(() => globalThis.toastr?.warning('叽叽主题 · 原字体暂时无法加载'));
            this.applyAvatar(true);
        }
        if (unchanged) preview.position(true);
    }
    async plan(files) {
        const onDisk = await savedThemes();
        return prepareFiles(files, getThemeObject(''), [...names(), ...onDisk.map(t => t.name), ...this.removed]);
    }
    async export(namesToSave) {
        const list = (await savedThemes()).filter(t => namesToSave.has(t.name));
        if (list.length !== namesToSave.size) throw Error('列表有变化，请刷新后再导出');
        const payload = list.length === 1 ? list[0] : { themes: list };
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = list.length === 1 ? list[0].name + '.json' : `叽叽主题-${list.length}套美化.json`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    async batch(kind, items, progress) {
        this.previewThemes = null;
        const deleting = kind === 'delete';
        const disk = (await savedThemes()).map(t => t.name);
        const occupied = new Set(disk.map(diskKey));
        const done = new Set(), failures = [];
        for (const [i, item] of items.entries()) {
            const { name } = item;
            progress(i + 1, items.length);
            try {
                if (deleting) {
                    if (name === active()) throw Error('当前使用中');
                    if (disk.length - done.size <= 1) throw Error('请保留至少一套美化');
                    if (!disk.includes(name) || disk.filter(n => diskKey(n) === diskKey(name)).length !== 1) throw Error('名称已变化或有冲突');
                } else if (occupied.has(diskKey(name))) throw Error('已有同名美化，请重新导入');
                await post('/api/themes/' + (deleting ? 'delete' : 'save'), item);
                done.add(name);
                if (deleting) {
                    this.pending.delete(name);
                    this.removed.add(name);
                    for (const option of Array.from(select().options)) if (option.value === name) option.remove();
                } else {
                    this.pending.add(name);
                    occupied.add(diskKey(name));
                }
            } catch (e) { failures.push(`${name} · ${e.message}`); }
        }
        if (deleting && done.size) {
            removeReferences(this.state, done);
            this.save();
            try { await this.fonts.forgetThemes(done); }
            catch { failures.push('本机的字体关联未能清理'); }
        }
        return { count: done.size, failures };
    }
    async reload() {
        if (is_send_press) throw Error('请等回复生成完毕后再刷新');
        const { eventSource: bus, eventTypes: ev } = context();
        let ok = false;
        const mark = () => { ok = true; };
        bus.on(ev.SETTINGS_UPDATED, mark);
        try { await saveSettings(); }
        finally { bus.removeListener(ev.SETTINGS_UPDATED, mark); }
        if (!ok) throw Error('酒馆设置还未保存，请稍后重试');
        if (is_send_press) throw Error('请等回复生成完毕后再刷新');
        location.reload();
    }
}
