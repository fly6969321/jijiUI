import { appearance, appearanceCSS } from './text-styles.js';

export const builtins = new Map([
    ['霞鹜文楷', 'wk'], ['朱雀仿宋', 'zq'],
    ['寒蝉全圆体', 'round'], ['抖音美好体', 'douyin'],
    ['霞鹜漫黑', 'marker'], ['得意黑', 'smiley'],
    ['站酷小薇体', 'xiaowei'], ['站酷庆科黄油体', 'qingke'],
    ['钟齐志莽行书', 'zhimang'], ['钟齐流江毛笔草体', 'maocao'],
    ['芫荽 · 繁中', 'iansui'], ['俐方体 11 号 · 像素', 'cubic'],
    ['Noto 黑体', 'sans'], ['Noto 宋体', 'serif'],
    ['马善政楷书', 'mashan'], ['站酷快乐体', 'kuaile'],
    ['龙藏手写体', 'longcang'], ['粉圆体 · 繁中', 'huninn'],
]);
// Font IDs and family names from the publisher's Web embed snippets.
export const online = new Map([
    ['京华老宋体', [309,'KingHwaOldSong','老式铅印宋体']],
    ['汇文明朝体', [256,'Huiwen-mincho','复古书刊']],
    ['寒蝉活宋体', [875,'ChillHuoSong_F','活字印刷风格']],
    ['屏显臻宋', [79,'Clear Han Serif','屏幕阅读']],
    ['呆萌手写体', [638,'DymonShouXieTi','圆润手写']],
    ['霞鹜臻楷', [2,'LXGW ZhenKai GB','厚实楷书']],
    ['寒蝉正楷体', [5,'ChillKai','端正楷书']],
    ['江城圆体', [59,'JiangChengYuanTi','柔和圆体']],
]);

// A preview and the active chat can share a sheet, including its in-flight load.
const sheets = new Map();
export function requestOnline(name) {
    const [id, family] = online.get(name);
    let entry = sheets.get(id);
    if (!entry) {
        const sheet = document.createElement('link');
        entry = { sheet, refs:0, ready:loadOnline(sheet, id, family) };
        sheets.set(id, entry);
    }
    entry.refs++;
    let released = false;
    const release = () => {
        if (released) return;
        released = true;
        if (--entry.refs === 0) {
            entry.sheet.remove();
            sheets.delete(id);
        }
    };
    const ready = entry.ready.then(() => ({ family, release }), e => { release(); throw e; });
    return { ready, release };
}

async function loadOnline(sheet, id, family) {
    sheet.rel = 'stylesheet';
    sheet.referrerPolicy = 'no-referrer';
    sheet.href = 'https://fontsapi.zeoseven.com/' + id + '/main/result.css';
    let timer;
    try {
        const loaded = new Promise((resolve, reject) => {
            sheet.onload = resolve;
            sheet.onerror = reject;
            document.head.append(sheet);
        }).then(() => document.fonts.load('16px "' + family + '"', '月色落在窗前'));
        const timeout = new Promise((_,reject) => { timer = setTimeout(reject, 12000); });
        const faces = await Promise.race([loaded,timeout]);
        if (!faces.length) throw Error('missing web font');
    } catch {
        sheet.remove();
        throw Error('在线字体加载失败，请检查网络或改用内置字体');
    } finally {
        clearTimeout(timer);
    }
}
export const typeFields = {
    size: { label:'字号', min:12, max:36, step:1, initial:16 },
    weight: { label:'粗细', min:100, max:900, step:100, initial:400 },
};
export function textStyle(records = [], theme) {
    const global = records.find(o => o.theme === null);
    const local = records.find(o => o.theme === theme);
    const result = {};
    for (const [key, {min, max, step}] of Object.entries(typeFields)) {
        const n = local?.[key] ?? global?.[key];
        if (Number.isInteger(n) && n >= min && n <= max && n % step === 0) result[key] = n;
    }
    return result;
}
export const fontURL = id => new URL('./fonts/' + id + '.woff2', import.meta.url).href;
// Font binaries stay on this device. Each ST account gets its own database.
// List keys only: loading every CJK font on startup would be costly on phones.
export class FontLibrary {
    constructor(handle, style) {
        this.handle = handle;
        this.style = style;
        this.names = [];
        this.prefs = { choices: [], whole: false };
        this.version = 0;
        this.ready = this.init().catch(() => {
            this.error = '浏览器无法打开字体库。请允许本站存储数据后刷新。';
        });
    }
    async init() {
        this.db = await new Promise((resolve, reject) => {
            const open = indexedDB.open('jiji-wardrobe:' + this.handle, 1);
            open.onupgradeneeded = () => {
                open.result.createObjectStore('fonts');
                open.result.createObjectStore('settings');
            };
            open.onerror = () => reject(open.error);
            open.onblocked = () => reject(Error('数据库忙'));
            open.onsuccess = () => resolve(open.result);
        });
        this.db.onversionchange = () => this.db.close();
        this.names = await this.request('fonts', false, s => s.getAllKeys());
        this.prefs = await this.request('settings', false, s => s.get('prefs')) || this.prefs;
    }
    request(store, write, run) {
        return new Promise((resolve, reject) => {
            const tx = this.db.transaction(store, write ? 'readwrite' : 'readonly');
            const request = run(tx.objectStore(store));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error || Error('写入失败'));
        });
    }
    record(theme) { return this.prefs.choices.find(x => x.theme === theme); }
    // Missing entries inherit. In 1.2.2 an empty local choice meant original.
    mode(theme, item = this.record(theme)) {
        if (theme === null) return 'global';
        if (item?.original) return 'original';
        if (!item || item.follow) return 'follow';
        return item.name ? 'local' : 'original';
    }
    follows(theme) { return this.mode(theme) === 'follow'; }
    original(theme) { return this.mode(theme) === 'original'; }
    choice(theme) {
        const item = this.record(theme);
        if (!item) return '';
        return theme === null || this.mode(theme, item) === 'local' ? item.name || '' : '';
    }
    current(theme) { return this.choice(this.follows(theme) ? null : theme); }
    typography(theme) { return textStyle(this.prefs.typography, theme); }
    appearance(theme, rows = this.prefs.appearance) { return appearance(rows, theme); }
    patchedAppearance(theme, patch) {
        const records = this.prefs.appearance || [];
        const next = records.filter(row => row.theme !== theme);
        if (patch) {
            const row = { ...records.find(r => r.theme === theme), ...patch, theme };
            // Validate this scope alone. Never copy inherited values into a local override.
            const values = appearance([row], theme);
            if (Object.keys(values).length) next.push({ theme, ...values });
        }
        return next;
    }
    async setAppearance(theme, patch) {
        await this.save({ ...this.prefs, appearance:this.patchedAppearance(theme, patch) });
    }
    async setTypography(theme, patch) {
        const records = this.prefs.typography || [];
        const typography = records.filter(o => o.theme !== theme);
        if (patch) typography.push({ ...records.find(o => o.theme === theme), ...patch, theme });
        await this.save({ ...this.prefs, typography });
    }
    async save(prefs) {
        // Range input events can arrive faster than IndexedDB commits. Put the
        // newest preferences in memory before the next event merges its patch.
        // Writes to the same IndexedDB store settle in order. An earlier
        // optimistic slider value may also fail, so keep the last durable copy.
        this.savedPrefs ??= this.prefs;
        this.prefs = prefs;
        try {
            await this.request('settings', true, store => store.put(prefs, 'prefs'));
            this.savedPrefs = prefs;
        } catch (error) {
            if (this.prefs === prefs) this.prefs = this.savedPrefs;
            throw error;
        }
    }
    async setChoice(theme, record) {
        const choices = this.prefs.choices.filter(x => x.theme !== theme);
        if (record) choices.push({ ...record, theme });
        await this.save({ ...this.prefs, choices });
    }
    async useOriginal(theme, enabled) {
        if (theme === null) return;
        const item = this.record(theme);
        // Remember both the last local face and whether global was in use.
        // Old empty local records already mean "original", with no face to restore.
        const name = item?.name || '';
        if (enabled) return this.setChoice(theme, { name, original:true, follow:this.follows(theme) });
        await this.setChoice(theme, name ? { name, follow:!!item.follow } : null);
    }
    async setWhole(enabled) {
        // Scope is independent of the selected face and any saved theme default.
        await this.ready;
        await this.save({ ...this.prefs, whole:enabled });
    }
    async forgetThemes(names) {
        await this.ready;
        const choices = this.prefs.choices.filter(c => !names.has(c.theme));
        const records = this.prefs.typography || [];
        const typography = records.filter(c => !names.has(c.theme));
        const colors = this.prefs.appearance || [];
        const appearance = colors.filter(c => !names.has(c.theme));
        if (choices.length !== this.prefs.choices.length || typography.length !== records.length || appearance.length !== colors.length) {
            await this.save({ ...this.prefs, choices, typography, appearance });
        }
    }
    async add(title, bytes) {
        if (!bytes?.byteLength) throw Error('字体文件为空');
        try { await new FontFace('JijiTest', bytes).load(); }
        catch { throw Error('无法识别，请选用 TTF、OTF、WOFF 或 WOFF2 文件'); }
        const base = title.replace(/\.(otf|ttf|woff2?)$/i, '').trim() || '新字体';
        let name = base;
        for (let i = 2; this.names.includes(name) || builtins.has(name) || online.has(name); i++) name = `${base} (${i})`;
        await this.request('fonts', true, store => store.add(bytes, name));
        this.names.push(name);
        return name;
    }
    async remove(names) {
        const choices = this.prefs.choices.flatMap(c => {
            if (!names.has(c.name)) return [c];
            // "Original" may remember a local face just for switching back.
            return c.original ? [{ ...c, name:'' }] : [];
        });
        const prefs = { ...this.prefs, choices };
        await new Promise((resolve, reject) => {
            const tx = this.db.transaction(['fonts','settings'], 'readwrite');
            for (const name of names) tx.objectStore('fonts').delete(name);
            tx.objectStore('settings').put(prefs, 'prefs');
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
        });
        this.names = this.names.filter(n => !names.has(n));
        this.savedPrefs = this.prefs = prefs;
    }
    preview(theme) {
        // Keep the original face loaded, including an online face's reference.
        // Cancelling must work instantly even if the network has gone offline.
        this.beforePreview = { active:this.active, face:this.face };
        return this.apply(theme);
    }
    async restore(theme) {
        if (!this.beforePreview) return;
        ++this.version;
        this.releaseFace();
        this.active = this.beforePreview.active;
        this.face = this.beforePreview.face;
        this.beforePreview = null;
        this.updateStyle(theme);
        if (this.active !== this.current(theme)) return this.apply(theme);
    }
    releaseFace() {
        if (!this.face || this.face === this.beforePreview?.face) return;
        if (this.face.release) this.face.release();
        else document.fonts.delete(this.face);
    }
    async apply(theme) {
        const version = ++this.version;
        await this.ready;
        if (this.error || version !== this.version) return;
        const name = this.current(theme);
        if (name !== this.active) {
            // Saved text size and weight also work while a remote face loads or is offline.
            this.updateStyle(theme);
            let face = null;
            if (online.has(name) && !this.names.includes(name)) {
                try { face = await requestOnline(name).ready; }
                catch (e) { if (version !== this.version) return; throw e; }
            } else if (name) {
                const id = !this.names.includes(name) && builtins.get(name);
                try {
                    const bytes = id ? 'url("' + fontURL(id) + '")' : await this.request('fonts', false, store => store.get(name));
                    if (version !== this.version) return;
                    if (!bytes) throw Error('未找到字体，请重新导入');
                    face = await new FontFace('JijiWardrobe' + version, bytes).load();
                } catch (error) {
                    if (version !== this.version) return;
                    throw error;
                }
            }
            if (version !== this.version) { face?.release?.(); return; }
            this.releaseFace();
            if (face && !face.release) document.fonts.add(face);
            this.active = name;
            this.face = face;
        }
        this.updateStyle(theme);
    }
    updateStyle(theme, rows) {
        const family = this.face && this.active === this.current(theme) ? `"${this.face.family}", sans-serif` : '';
        const { size, weight } = this.typography(theme);
        const normal = ':not([class*="fa-"],.fa,.icon,code,pre,kbd,samp,pre *,code *,[class*="icon-"])';
        const ui = family && this.prefs.whole ? `html:root,body{--mainFontFamily:${family}!important}
            body,body :is(input,textarea,select,button,label,option,.ch_name .name_text,.menu_button,.inline-drawer-header b)${normal}{font-family:${family}!important}` : '';
        const body = '#chat#chat .mes .mes_text';
        const font = family ? `${body},${body} :is(p,span,q,em,strong,b,i,a,li,blockquote,div,small,summary,h1,h2,h3,h4,h5,h6,td,th)${normal}
            {font-family:${family}!important}` : '';
        const format = (size ? `font-size:${size}px!important;` : '') + (weight ? `font-weight:${weight}!important;` : '');
        const text = format ? `${body},${body} :is(p,q,em,span,li,blockquote,div,td):not(strong *,b *,h1 *,h2 *,h3 *,h4 *,h5 *,h6 *)${normal}{${format}}` : '';
        this.style.textContent = ui + font + text + appearanceCSS(body, this.appearance(theme, rows));
    }
}
