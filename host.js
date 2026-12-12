import { getThemeObject } from '/scripts/power-user.js';
import { getCurrentUserHandle } from '/scripts/user.js';
import { is_send_press, saveSettings } from '/script.js';
import { avatarCSS, diskKey, prepareFiles, removeReferences, transition } from './core.js';
import { FontLibrary } from './fonts.js';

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

export class Wardrobe {
    constructor() {
        this.state = context().extensionSettings.jijiWardrobe ??= { links: [], profiles: [], previous: null };
        this.avatarStyle = css('jiji-avatar-styles');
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
    effective() { return this.profile(card()?.avatar || '') || this.profile(); }
    setPersonal(enabled) {
        const avatar = card()?.avatar;
        if (!avatar) return;
        this.state.profiles = this.state.profiles.filter(p => p.theme !== active() || p.avatar !== avatar);
        if (enabled) this.state.profiles.push({ ...this.profile(), theme: active(), avatar });
        this.applyAvatar();
        this.save();
    }
    edit(side, patch) {
        let p = this.effective();
        if (!p) {
            p = { theme: active(), avatar: '' };
            this.state.profiles.push(p);
        }
        if (patch) p[side] = { ...p[side], ...patch };
        else delete p[side];
        if (!p.avatar && !p.bot && !p.user) this.state.profiles = this.state.profiles.filter(x => x !== p);
        this.applyAvatar();
        this.save();
    }
    applyAvatar() { this.avatarStyle.textContent = avatarCSS(this.effective()); }
    sync(force = false) {
        if (!force && this.lastTheme === active()) return;
        this.lastTheme = active();
        this.applyAvatar();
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
        select().addEventListener('change', () => queueMicrotask(() => this.sync()));
        new MutationObserver(() => this.sync()).observe(select(), { childList: true });
        this.sync(true);
    }
    async palettes() {
        const color = s => typeof s === 'string' && CSS.supports('color', s) && /^[a-z0-9%,. #()+/-]+$/i.test(s) ? s : '#b2c8bb';
        const list = await savedThemes();
        return new Map(list.map(t => [t.name, [t.blur_tint_color, t.main_text_color, t.quote_text_color].map(color)]));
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
