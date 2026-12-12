export const builtins = new Map([
    ['霞鹜文楷', 'wk'], ['朱雀仿宋', 'zq'],
    ['寒蝉全圆体', 'round'], ['抖音美好体', 'douyin'],
    ['Noto 黑体', 'sans'], ['Noto 宋体', 'serif'],
    ['马善政楷书', 'mashan'], ['站酷快乐体', 'kuaile'],
    ['龙藏手写体', 'longcang'], ['粉圆体 · 繁中', 'huninn'],
]);
// Font IDs and family names from the publisher's Web embed snippets.
// Don't load a stylesheet until it is selected for the active theme.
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

async function loadOnline([id, family]) {
    const sheet = document.createElement('link');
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
        return { family, sheet };
    } catch {
        sheet.remove();
        throw Error('在线字体加载失败，请检查网络或改用内置字体');
    } finally {
        clearTimeout(timer);
    }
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
    choice(theme) { return this.prefs.choices.find(x => x.theme === theme)?.name || ''; }
    current(theme) { return this.choice(theme) || this.choice(null); }
    async save(prefs) {
        await this.request('settings', true, store => store.put(prefs, 'prefs'));
        this.prefs = prefs;
    }
    async choose(theme, name) {
        const choices = this.prefs.choices.filter(x => x.theme !== theme);
        if (name) choices.push({ theme, name });
        await this.save({ ...this.prefs, choices });
    }
    async forgetThemes(names) {
        await this.ready;
        const choices = this.prefs.choices.filter(c => !names.has(c.theme));
        if (choices.length !== this.prefs.choices.length) await this.save({ ...this.prefs, choices });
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
        const prefs = { ...this.prefs, choices: this.prefs.choices.filter(c => !names.has(c.name)) };
        await new Promise((resolve, reject) => {
            const tx = this.db.transaction(['fonts','settings'], 'readwrite');
            for (const name of names) tx.objectStore('fonts').delete(name);
            tx.objectStore('settings').put(prefs, 'prefs');
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
        });
        this.names = this.names.filter(n => !names.has(n));
        this.prefs = prefs;
    }
    async apply(theme) {
        const version = ++this.version;
        await this.ready;
        if (this.error || version !== this.version) return;
        const name = this.current(theme);
        if (name !== this.active) {
            let face = null;
            if (online.has(name) && !this.names.includes(name)) {
                try { face = await loadOnline(online.get(name)); }
                catch (e) { if (version !== this.version) return; throw e; }
            } else if (name) {
                const id = !this.names.includes(name) && builtins.get(name);
                const bytes = id ? 'url("' + fontURL(id) + '")' : await this.request('fonts', false, store => store.get(name));
                if (!bytes) throw Error('未找到字体，请重新导入');
                face = await new FontFace('JijiWardrobe' + version, bytes).load();
            }
            if (version !== this.version) { face?.sheet?.remove(); return; }
            if (this.face?.sheet) this.face.sheet.remove();
            else if (this.face) document.fonts.delete(this.face);
            if (face && !face.sheet) document.fonts.add(face);
            this.active = name;
            this.face = face;
        }
        if (!this.face) { this.style.textContent = ''; return; }
        const family = `"${this.face.family}", sans-serif`;
        const normal = ':not([class*="fa-"],.fa,.icon,code,pre,kbd,samp,pre *,code *,[class*="icon-"])';
        const ui = this.prefs.whole ? `html:root,body{--mainFontFamily:${family}!important}
            body,body :is(input,textarea,select,button,label,option,.ch_name .name_text,.menu_button,.inline-drawer-header b)${normal}{font-family:${family}!important}` : '';
        this.style.textContent = `${ui}
            #chat#chat .mes .mes_text,#chat#chat .mes .mes_text :is(p,span,q,em,strong,b,i,a,li,blockquote,div,small,summary,h1,h2,h3,h4,h5,h6,td,th)${normal}
            {font-family:${family}!important}`;
    }
}
