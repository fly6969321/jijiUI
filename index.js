import { Wardrobe, context, active, names, card } from './host.js';
import { regionControls, decorationRegion } from './avatar-region.js';
import { avatarSelector, avatarLimits, clamp, keyOf } from './core.js';
import { builtins, online, fontURL, requestOnline, typeFields } from './fonts.js';
import { inkEditor, paintEditor } from './ink-editor.js';
import { bindPalette } from './palette.js';

const version = '1.4.5';
const paths = {
    paper:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 2v20M9 3v18M6 5v14M4 7v10',
    palette:'M12 3a9.5 9.5 0 0 0 0 19c2.8 0 3.6-1.6 2.6-3.6-.9-1.8.2-3.4 2-3.4h1.6C25 15 22 3 12 3Zm-5.5 9v.2m3-4.3v.2m5.2-.5v.2m3 3.1v.2',
    heartCard:'M7 4h10a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM9 2v4m6-4v4m-3 5c-3-4-8 1 0 6 8-5 3-10 0-6Z',
    portrait:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm-8 7q5-5 10 0',
    letters:'M2 19 7.3 5h1.4L14 19M4 14h8m4-3q6-3 6 2v6m0-5c-8-2-8 8 0 4',
    moon:'M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
    close:'m6 6 12 12M18 6 6 18', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    add:'M12 5v14M5 12h14', minus:'M5 12h14', tick:'m4 13 5 5L20 6',
    arrow:'m9 6 6 6-6 6', reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
    select:'M3 8V5a2 2 0 0 1 2-2h13M3 12v6M8 7h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8Zm3 7 2 2 4-5',
    up:'M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    bin:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    move:'M8 20V4m-4 4 4-4 4 4m4-4v16m-4-4 4 4 4-4',
    link:'m10 13 4-4m-5 1-4 4a4 4 0 0 0 5 5l3-3m-2-9 3-3a4 4 0 0 1 6 6l-3 3',
};
const icon = (id, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const btn = (id, label, cls = '', extra = '') => `<button type="button" class="${cls}" data-do="${id}" ${extra}>${label}</button>`;
const data = s => `data-value="${esc(s)}"`;
const toggle = (id, label, on) => `<label class="switch"><span>${label}</span>
    <span class="switchControl"><input type="checkbox" role="switch" data-toggle="${id}" ${on ? 'checked' : ''}>
    <span aria-hidden="true" class="switchState"></span></span></label>`;
const mark = size => `<img class="jj-theme-icon" alt="" src="${esc(new URL('./icon.png?v='+version, import.meta.url).href)}" width="${size}" height="${size}" draggable="false">`;
const tabs = [['美化库','palette'],['角色绑定','heartCard'],['头像','portrait'],['字体库','letters']];

// Only the label changes. Bindings still use the original filename.
function cardLabel({ name, avatar }) {
    const title = String(name ?? '').trim();
    if (!title) return avatar;
    const extension = avatar.match(/\.[a-z0-9]+$/i)?.[0];
    return !extension || keyOf(title).endsWith(keyOf(extension)) ? title : title + extension;
}

// Keep the same decorative sticker when a theme is filtered or moves to the top.
function themeSticker(name) {
    let cell = 0;
    for (const char of name) cell = (cell * 31 + char.codePointAt(0)) >>> 0;
    return `<span class="sticker" aria-hidden="true" style="--offset:${(cell % 8) * 100 / 7}%"></span>`;
}
const sample = '月色落在窗前';

function syncSlider(range) {
    const min = Number(range.min), span = Number(range.max) - min;
    const percent = span > 0 ? 100 * (range.valueAsNumber - min) / span : 0;
    range.style.setProperty('--progress', percent + '%');
    range.parentElement.querySelector('output').textContent = range.value;
}

class Panel {
    constructor(app) {
        this.app = app;
        this.fonts = app.fonts;
        this.tab = 0;
        this.side = 'bot';
        this.avatarTarget = 'picture';
        this.decoration = '';
        this.global = false;
        this.query = '';
        this.selected = new Set();
        this.limit = 60;
        this.previews = new Map();
        const host = document.createElement('div');
        host.id = 'jiji-wardrobe';
        document.body.append(host);
        this.root = host.attachShadow({ mode: 'open' });
        this.$ = sel => this.root.querySelector(sel);
        this.root.innerHTML = `<link rel="stylesheet" href="${esc(new URL('./panel.css?v='+version, import.meta.url).href)}">
          <div class="layer" hidden><section class="panel" role="dialog" aria-label="咕叽主题" tabindex="-1">
            <header>${mark(42)}<div class="brand"><h1>咕叽主题</h1><small class="version">v${version}</small></div>
              <span class="headerNote"></span><div class="headerActions">
                ${btn('panelMode','','square mode')}${btn('close',icon('close',22),'square','aria-label="关闭"')}
              </div></header>
            <nav></nav><div class="notice" role="status" hidden></div><div class="screen"></div>
            <input type="file" id="themeFiles" accept=".json,.css,application/json,text/css" multiple hidden>
            <input type="file" id="fontFiles" accept=".ttf,.otf,.woff,.woff2" multiple hidden>
          </section></div>`;
        this.layer = this.$('.layer');
        this.panel = this.$('.panel');
        this.screen = this.$('.screen');
        this.systemDark = window.matchMedia('(prefers-color-scheme: dark)');
        this.systemDark.addEventListener('change', () => this.syncPanelMode());
        this.syncPanelMode();
        this.layer.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
            if (e.key !== 'Tab' || this.layer.classList.contains('compact')) return;
            const controls = [...this.panel.querySelectorAll('button:enabled,input:enabled')]
                .filter(el => el.getClientRects().length);
            const first = controls[0], last = controls.at(-1);
            if (!first) return;
            if (e.target === this.panel || e.target === (e.shiftKey ? first : last)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        });
        this.layer.addEventListener('click', e => {
            e.stopPropagation();
            if (e.target === this.layer) { this.close(); return; }
            const b = e.target.closest('button');
            if (b && !this.busy) void this.run(() => this.click(b.dataset.do, b.dataset.value));
        });
        this.layer.addEventListener('input', e => {
            const el = e.target;
            if (el.id === 'bindQuery') this.drawBindingRows(el.value);
            if (el.id === 'query') {
                this.query = el.value;
                this.limit = 60;
                this.drawRows();
            }
            if (el.dataset.field) this.adjust(el.dataset.field, el.value);
            if (el.dataset.type) this.adjustType(el);
        });
        this.layer.addEventListener('change', e => { if (!this.busy) void this.run(() => this.change(e.target)); });
        for (const type of ['keydown','keyup','keypress']) this.layer.addEventListener(type, e => e.stopPropagation());
        // Focus may be in the live chat while the preview bar is open.
        document.addEventListener('keydown', e => {
            if (!this.themePreview || e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            this.backToThemes();
        }, true);
        app.onPreviewCancel = () => { if (this.themePreview) this.backToThemes(); };
        app.onPreviewFontError = () => this.notice('这套美化的字体暂时无法加载');
        app.onAvatarLayout = (side = this.side) => {
            if (!this.isOpen || this.tab !== 2 || this.page || side !== this.side) return;
            this.draw(true);
        };
        app.onUpdate = () => { if (this.isOpen && !this.busy && !this.page) this.draw(); };
        app.onFontUpdate = () => {
            if (this.isOpen && this.tab === 3 && !this.page && !this.busy) this.draw(true);
        };
        this.fonts.ready.then(() => { if (this.isOpen && this.tab === 3 && !this.busy) this.draw(); });
    }
    get isOpen() { return !this.layer.hidden; }
    syncPanelMode() {
        const dark = this.app.state.panelDark ?? this.systemDark.matches;
        this.panel.classList.toggle('dark', dark);
        const button = this.$('header .mode');
        button.innerHTML = icon(dark ? 'sun' : 'moon', 20);
        button.title = dark ? '切换到日间模式' : '切换到夜间模式';
        button.setAttribute('aria-label', button.title);
    }
    open(opener) {
        if (this.busy) return;
        // The entry remains reachable from avatar mode. Re-entering it always
        // restores the main screen, even if a theme hid or moved the controls.
        if (this.isOpen) {
            this.dismiss();
            this.tab = 0;
        }
        this.opener = opener;
        this.reset();
        this.draw();
        // Keep one non-modal surface for the entire session. Changing tabs never
        // closes it, changes the document's inert state, or clicks a host control.
        this.layer.hidden = false;
        if (typeof this.layer.showPopover === 'function') {
            this.layer.popover = 'manual';
            try { this.layer.showPopover(); }
            catch { this.layer.removeAttribute('popover'); } // Fixed-position fallback.
        }
        this.panel.focus({ preventScroll:true });
    }
    dismiss() {
        if (!this.isOpen) return;
        this.clearInkDraft();
        if (this.layer.hasAttribute('popover')) this.layer.hidePopover();
        this.layer.hidden = true;
        this.stopPreview();
        this.app.previewThemes = null;
        this.clearPreviews();
        if (this.opener?.getClientRects().length) this.opener.focus({ preventScroll:true });
    }
    reset() {
        this.multi = false;
        this.inkTarget = null;
        this.page = null;
        this.query = '';
        this.limit = 60;
        this.selected.clear();
        this.notice('');
    }
    close() {
        if (this.busy) return;
        if (this.themePreview) return this.backToThemes();
        if (this.page || this.multi) { this.reset(); this.draw(); }
        else this.dismiss();
    }
    notice(message, sticky = false) {
        clearTimeout(this.timer);
        const bar = this.$('.notice');
        bar.textContent = message;
        bar.hidden = !message;
        if (message && !sticky) this.timer = setTimeout(() => { bar.hidden = true; }, 3300);
    }
    async run(task) {
        try { await task(); }
        catch (e) {
            console.error('[咕叽主题]', e);
            this.notice(e.name === 'QuotaExceededError' ? '本机空间不足，请清理后重试' : e.message || '操作失败，请重试');
        } finally {
            this.busy = false;
            this.panel.inert = false;
        }
    }
    wait(msg) {
        this.busy = true;
        this.panel.inert = true;
        this.notice(msg, true);
    }
    draw(keep = false) {
        this.clearInkDraft();
        const top = keep ? this.$('.scroll')?.scrollTop || 0 : 0;
        const live = !!this.themePreview;
        const avatar = this.tab === 2 && !this.page;
        const fonts = this.tab === 3 && !this.page && !this.multi;
        const compact = live || avatar || fonts;
        this.layer.classList.toggle('compact', compact);
        this.layer.classList.toggle('fontMode', fonts);
        this.layer.classList.toggle('live', live);
        this.layer.classList.toggle('dockTop', live ? !this.previewBottom : avatar && !!this.dockTop);
        this.panel.setAttribute('aria-modal', String(!compact));
        this.panel.setAttribute('aria-label', live ? '主题预览' : '咕叽主题');
        this.$('header').hidden = live;
        this.$('.headerNote').textContent = this.page ? '' : this.tab === 0 ? `${names().length + this.app.pending.size} 套美化` : active();
        if (avatar) {
            this.$('.headerNote').innerHTML = btn('dock', this.dockTop ? '面板移到底部' : '面板移到顶部', 'plain');
        }
        this.$('nav').hidden = !!this.page;
        this.$('nav').innerHTML = tabs.map(([t,glyph],i) => btn('tab',icon(glyph,18)+t,i === this.tab ? 'on' : '',data(i) + ` aria-pressed="${this.tab === i}"`)).join('');
        if (this.page) this.screen.innerHTML = this.page;
        else if (this.tab === 2) this.screen.innerHTML = this.avatar();
        else if (this.tab === 3) this.screen.innerHTML = this.fontPage();
        else {
            this.screen.innerHTML = `<div class="tools">
                <label class="search">${icon('search')}<input id="query" type="search" placeholder="${this.tab ? '搜索角色名或卡片文件名' : '搜索美化'}" value="${esc(this.query)}"></label>
                ${this.tab || this.multi ? '' : btn('import',icon('up',16)+'导入','soft','aria-label="导入美化"')}
                ${this.tab ? '' : btn('multi',this.multi ? '取消' : icon('select')+'多选','soft')}</div>
                ${this.tab ? toggle('auto','切换角色时自动换美化',!this.app.state.paused) : this.reloadBar()}
                <div class="scroll rows"></div><footer></footer>`;
            this.drawRows();
        }
        if (top && this.$('.scroll')) this.$('.scroll').scrollTop = top;
        this.palette = this.$('.inkPalette') ? bindPalette(this.screen, this.inkTarget,
            (color, draft) => this.editInk(this.palette.field, color, draft), message => this.notice(message)) : null;
        this.paintInk();
        this.screen.querySelectorAll('.slider input').forEach(syncSlider);
        this.watchPreviews();
    }
    reloadBar() {
        return this.app.needsReload ? `<div class="tip">刷新后同步酒馆美化列表${btn('reload','刷新酒馆','plain')}</div>` : '';
    }
    rows() {
        const q = keyOf(this.query.trim());
        if (this.tab === 1) {
            const sorted = Object.values(context().characters).filter(c => c?.avatar && c.avatar !== 'none'
                && (!q || keyOf(cardLabel(c)+' '+c.avatar).includes(q)));
            const current = card()?.avatar;
            const links = new Set(this.app.state.links.map(l => l.avatar));
            const rank = c => c.avatar === current ? 2 : Number(links.has(c.avatar));
            return sorted.sort((a,b) => rank(b) - rank(a));
        }
        const list = [...this.app.pending, ...names()];
        return list.filter(n => keyOf(n).includes(q)).sort((a,b) => Number(b === active()) - Number(a === active()));
    }
    drawRows(keep = false) {
        const list = this.$('.rows');
        if (!list) return;
        const scroll = keep ? list.scrollTop : 0;
        const items = this.rows();
        const count = Math.min(this.limit, items.length);
        const markup = items.slice(0, count).map(item => this.tab ? this.cardRow(item) : this.themeRow(item)).join('');
        list.innerHTML = (markup || `<div class="empty">${this.query ? '没有匹配的结果' : this.tab ? '还没有可绑定的角色卡' : '点击上方「导入」添加第一套美化'}</div>`)
            + (count < items.length ? btn('more',`加载更多 · 还有 ${items.length - count} 项`,'plain wide') : '');
        list.scrollTop = scroll;
        const foot = this.$('footer');
        foot.hidden = !this.tab && !this.multi;
        if (this.tab) foot.innerHTML = '<small>单聊按角色卡切换，离开绑定角色后恢复原美化。</small>';
        else if (this.multi) foot.innerHTML = this.multiFoot(items);
    }
    multiFoot(items, fonts = false) {
        const all = items.length && items.every(n => this.selected.has(n));
        const disabled = this.selected.size ? '' : 'disabled';
        return btn('all', all ? '取消全选' : '全选','plain')+`<small class="grow">已选 ${this.selected.size}</small>`
            + (fonts ? '' : btn('export','导出','soft',disabled)) + btn('delete',icon('bin')+'删除','danger',disabled);
    }
    check(name) {
        const checked = this.selected.has(name);
        return `<span class="check ${checked ? 'checked' : ''}">${checked ? icon('tick',16) : ''}</span>`;
    }
    themeRow(name) {
        const current = name === active(), pending = this.app.pending.has(name);
        const n = this.app.state.links.filter(l => l.theme === name).length;
        const sub = [n ? `绑定 ${n} 张卡` : '',this.app.profile('',name) ? '已调头像' : '', this.fonts.choice(name)].filter(Boolean).join(' · ');
        const info = `<span class="info"><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
        const cls = 'row'+(current ? ' active' : '');
        if (this.multi) return btn('pick', this.check(name)+info, cls, data(name));
        const status = pending ? '待刷新' : current ? icon('tick',15)+'使用中' : '应用';
        return `<div class="${cls} themeRow">${themeSticker(name)}${info}
            ${btn('preview','预览','plain',data(name)+` aria-label="预览 ${esc(name)}"`)}
            ${btn(pending ? 'reload' : 'apply',status,'status',data(name)+` aria-label="${pending ? '刷新' : current ? '使用中' : '应用'} ${esc(name)}"`)}
        </div>`;
    }
    async previewTheme(name) {
        const current = name === active(), pending = this.app.pending.has(name);
        const preview = this.themePreview = { name, top:this.$('.rows').scrollTop };
        this.notice('');
        this.page = `<div class="liveBar">
            ${btn('back','返回','plain')}
            <div class="liveName" role="status"><small>正在读取…</small><b>${esc(name)}</b></div>
            ${btn('movePreview',icon('move',16),'square','aria-label="上下移动预览栏"')}
            ${btn(pending ? 'reload' : 'apply',pending ? '刷新酒馆' : current ? '使用中' : '应用',
                'primary',data(name)+' disabled')}</div>`;
        this.draw();
        this.$('[data-do="back"]').focus({ preventScroll:true });
        try {
            const theme = await this.app.previewTheme(name);
            // A slow response must never affect another preview or a closed panel.
            if (this.themePreview !== preview) return;
            this.app.showPreview(theme);
            this.$('.liveName small').textContent = '主题预览';
            this.$('.liveBar .primary').disabled = current;
        } catch (error) {
            if (this.themePreview !== preview) return;
            this.backToThemes();
            this.notice(error.message || '预览加载失败，请重试');
        }
    }
    stopPreview() {
        if (!this.themePreview) return;
        this.themePreview = this.page = null;
        this.app.endPreview();
    }
    backToThemes() {
        const { name, top } = this.themePreview;
        this.stopPreview();
        this.notice('');
        this.draw();
        this.$('.rows').scrollTop = top;
        const trigger = [...this.screen.querySelectorAll('[data-do="preview"]')].find(b => b.dataset.value === name);
        trigger?.focus({ preventScroll:true });
    }
    cardRow(c) {
        const current = card()?.avatar === c.avatar;
        const link = this.app.link(c.avatar);
        const url = context().getThumbnailUrl('avatar', c.avatar);
        return btn('card',`<img loading="lazy" alt="" src="${esc(url)}">
            <span class="info"><b title="${esc(c.avatar)}">${esc(cardLabel(c))}${current ? '<em>当前</em>' : ''}</b>
            ${link ? `<small>${esc(link)}</small>` : ''}</span><span class="status">${link ? '改绑' : '绑定'}${icon('arrow',14)}</span>`,'row '+(current?'active':''),data(c.avatar));
    }
    chooseCard(avatar) {
        const c = Object.values(context().characters).find(x => x?.avatar === avatar);
        if (!c) throw Error('角色卡已变化，请重新打开');
        this.notice('');
        this.target = avatar;
        const link = this.app.link(avatar);
        this.page = `<div class="pageTitle">为「${esc(c.name)}」选择美化</div>
            <small class="subtitle">${esc(avatar)}</small>
            <div class="tools bindTools"><label class="search">${icon('search')}<input id="bindQuery" type="search" aria-label="搜索主题名称" placeholder="搜索主题名称" autocomplete="off"></label></div>
            <div class="scroll rows"></div>
            <footer>${btn('back','返回','soft grow')}${link ? btn('bind','解除绑定','danger grow',data('')) : ''}</footer>`;
        this.draw();
        this.drawBindingRows('');
    }
    drawBindingRows(query) {
        const terms = keyOf(query.trim()).split(/\s+/);
        const current = active(), link = this.app.link(this.target);
        const items = names().filter(name => {
            const text = keyOf(name);
            return terms.every(term => text.includes(term));
        }).sort((a,b) => Number(b === current) - Number(a === current));
        // Keep the input mounted during Chinese IME composition.
        const list = this.$('.rows');
        list.innerHTML = items.map(name => btn('bind',
            `${themeSticker(name)}<span class="info"><b>${esc(name)}</b>${name === current ? '<small>当前美化</small>' : ''}</span>${name === link ? icon('tick') : ''}`,
            'row '+(name === link ? 'active' : ''),data(name))).join('') ||
            '<div class="empty">没有匹配的主题，换个关键词试试</div>';
        list.scrollTop = 0;
    }
    locateAvatar() {
        const chat = document.getElementById('chat');
        const area = chat?.getBoundingClientRect();
        const panel = this.panel.getBoundingClientRect();
        if (!area) return;
        const top = Math.max(area.top, this.dockTop ? panel.bottom : 0);
        const bottom = Math.min(area.bottom, this.dockTop ? innerHeight : panel.top);
        const center = (top + bottom) / 2;
        let nearest;
        for (const box of document.querySelectorAll(avatarSelector(this.side))) {
            const photo = box.querySelector('img');
            const face = this.avatarTarget === 'picture' && photo?.offsetWidth ? photo : box;
            const rect = face.getBoundingClientRect();
            if (!rect.height || !rect.width || getComputedStyle(face).visibility === 'hidden') continue;
            const offset = rect.top + rect.height / 2 - center;
            if (!nearest || Math.abs(offset) < Math.abs(nearest.offset)) nearest = { face, offset };
        }
        if (!nearest) return this.notice('没有找到这一侧的头像，请检查聊天和头像显示设置');
        chat.scrollBy({ top: nearest.offset, behavior:'instant' });
        // At either end of the chat there may be no scroll range left.
        const rect = nearest.face.getBoundingClientRect();
        if ((this.dockTop && rect.top < top) || (!this.dockTop && rect.bottom > bottom)) {
            this.dockTop = !this.dockTop;
            this.draw();
        }
    }
    avatarControls() {
        const item = this.app.effective()?.[this.side];
        const base = this.app.avatarMetrics(this.side);
        const layers = base?.decorations || [];
        if (this.avatarTarget === 'decor' && !layers.length) this.avatarTarget = 'frame';
        if (this.avatarTarget !== 'picture') {
            const selected = layers.find(s => s.id === this.decoration) || layers[0];
            const source = this.avatarTarget === 'decor' ? decorationRegion(selected, base, item, base.shift) : base?.container;
            return { ...regionControls(source, item), source, layers, item };
        }
        const width = base?.width || parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--avatar-base-width')) || 50;
        const limits = avatarLimits(width);
        return { layers, item, limits, values:{
            size:clamp(limits.size, item?.size ?? width),
            x:clamp(limits.x, item?.x), y:clamp(limits.y, item?.y),
        } };
    }
    avatar() {
        const mine = this.side === 'user', current = card();
        const personal = !!current && !!this.app.profile(current.avatar);
        const { limits, values, source, layers, item } = this.avatarControls();
        this.avatarSource = source;
        const target = this.avatarTarget;
        const targets = {picture:'头像图片', frame:'头像容器'};
        if (layers.length) targets.decor = '外层装饰';
        const missing = target !== 'picture' && !source;
        const reset = {picture:'还原图片', frame:'还原容器', decor:'还原装饰'};
        const labels = { size:'大小', width:'宽度', height:'高度', x:'左右', y:'上下' };
        const sliders = Object.entries(values).map(([field,value]) => {
            const [min,max] = limits[field];
            const label = labels[field];
            return `<div class="slider"><label for="field-${field}">${label}<output>${value}</output></label>
            ${btn('less',icon('minus'),'step',data(field)+` aria-label="${label}减一"`)}
            <input type="range" id="field-${field}" min="${min}" max="${max}" value="${value}" step="1" data-field="${field}">
            ${btn('plus',icon('add'),'step',data(field)+` aria-label="${label}加一"`)}</div>`;
        }).join('');
        const hidden = context().powerUserSettings.hideChatAvatars_enabled || context().powerUserSettings.chat_display === 2;
        const choices = (action, options, value) => Object.entries(options).map(([key,label]) =>
            btn(action,label,value === key ? 'on':'',data(key)+' aria-pressed="'+(value === key)+'"')).join('');
        const caption = source ? `${target === 'frame' ? '美化原值' : '装饰基准'} · ${Math.round(source.width)} × ${Math.round(source.height)} px · 左 ${Math.round(source.x)} · 上 ${Math.round(source.y)}`
            : (personal ? '此卡单独保存，关闭开关恢复本套共用值。' : '本套共用 · 负值向左或向上。')+' · '+esc(active());
        return `<div class="scroll tune"><div class="line">
            <div class="segments grow">${btn('side','角色',mine ? '' : 'on',data('bot'))}${btn('side','自己',mine ? 'on' : '',data('user'))}</div>
            ${btn('locate','定位头像','plain')}${btn('reset',icon('reset',16)+reset[target],'plain',missing?'disabled':'')}</div>
            <div class="segments target" role="group" aria-label="调整对象">${choices('target', targets, target)}</div>
            ${target === 'decor' && layers.length > 1 ? `<div class="segments target" role="group" aria-label="装饰图层">${choices('decoration', Object.fromEntries(layers.map(d => [d.id,d.label])), source.id)}</div>` : ''}
            ${hidden ? '<small class="warning">当前模式可能隐藏头像，请在酒馆设置中打开头像显示。</small>' : ''}
            ${missing ? '<small class="warning">当前聊天未找到这一侧的头像容器。</small>' : sliders}
            ${target !== 'picture' && layers.length ? toggle('followDecor','装饰跟随容器',item?.followDecor !== false) : ''}
            ${current ? toggle('personal',`仅对「${esc(current.name)}」单独调整`,personal) : ''}
            ${missing ? '' : '<small>'+caption+'</small>'}
        </div>`;
    }
    adjust(field, value) {
        const range = this.$('#field-'+field);
        range.value = value;
        syncSlider(range);
        this.app.edit(this.side, { [field]: range.valueAsNumber }, this.avatarSource);
    }
    clearPreviews() {
        this.observer?.disconnect();
        for (const preview of this.previews.values()) preview.release();
        this.previews.clear();
    }
    watchPreviews() {
        this.observer?.disconnect();
        const list = this.$('.fontList');
        if (!list || !this.online || this.multi || this.inkTarget) return this.clearPreviews();
        const samples = list.querySelectorAll('[data-online]');
        if (!window.IntersectionObserver) {
            samples.forEach(el => this.loadPreview(el));
            return;
        }
        this.observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting || !entry.target.isConnected) continue;
                this.observer.unobserve(entry.target);
                this.loadPreview(entry.target);
            }
        }, { root:list, rootMargin:'100px 0px' });
        samples.forEach(el => this.observer.observe(el));
    }
    async loadPreview(el) {
        const name = el.dataset.online;
        const preview = this.previews.get(name) || requestOnline(name);
        this.previews.set(name, preview);
        try {
            const { family } = await preview.ready;
            if (!el.isConnected || this.previews.get(name) !== preview) return;
            el.style.fontFamily = `"${family}", sans-serif`;
            el.className = 'sample';
            el.textContent = sample;
        } catch {
            if (this.previews.get(name) !== preview) return;
            this.previews.delete(name);
            if (!el.isConnected) return;
            el.textContent = '预览未加载';
            el.closest('.type').insertAdjacentHTML('afterend',btn('retryPreview','重试预览 · '+esc(name),'plain retry',data(name)));
        }
    }
    typeValues() {
        const settings = this.fonts.typography(this.global ? null : active());
        const body = document.querySelector('#chat .mes:not([is_system="true"]) .mes_text p') ||
            document.querySelector('#chat .mes_text');
        const computed = body && getComputedStyle(body);
        for (const [key, { min, max, step, initial }] of Object.entries(typeFields)) {
            const current = parseFloat(key === 'size' ? computed?.fontSize : computed?.fontWeight);
            const base = !this.global && current ? Math.round(current / step) * step : initial;
            settings[key] ??= Math.max(min, Math.min(max, base));
        }
        return settings;
    }
    typeControls(values) {
        return Object.entries(typeFields).map(([key, { label, min, max, step }]) => {
            const val = values[key];
            return `<div class="slider">
                <label for="type-${key}">${label}<output>${val}</output></label>
                ${btn('lighter',icon('minus'),'step',data(key)+` aria-label="减小${label}"`)}
                <input type="range" id="type-${key}" data-type="${key}" min="${min}" max="${max}" step="${step}" value="${val}">
                ${btn('heavier',icon('add'),'step',data(key)+` aria-label="增大${label}"`)}</div>`;
        }).join('');
    }
    adjustType(range) {
        const key = range.dataset.type;
        syncSlider(range);
        const target = this.global ? null : active();
        const save = this.fonts.setTypography(target, { [key]: range.valueAsNumber });
        this.fonts.updateStyle(active());
        save.catch(() => {
            this.fonts.updateStyle(active());
            this.notice('排版设置保存失败，请检查浏览器存储空间');
        });
    }
    clearInkDraft() {
        if (this.inkDraft) {
            this.inkDraft = null;
            this.fonts.updateStyle(active());
        }
    }
    paintInk() {
        if (!this.inkTarget || !this.$('.inkEditor')) return;
        const scope = this.global ? null : active();
        const records = this.inkDraft || this.fonts.prefs.appearance;
        const own = records?.find(row => row.theme === scope);
        paintEditor(this.screen, this.inkTarget, this.fonts.appearance(scope, records), own, !!this.alternatePaper, this.palette);
    }
    editInk(field, value, draft = false) {
        if (!this.inkTarget) return;
        const patch = field ? { [this.inkTarget+field]: value === 'inherit' ? undefined : value } : null;
        const scope = this.global ? null : active();
        if (draft) {
            this.inkDraft = this.fonts.patchedAppearance(scope, patch);
            this.fonts.updateStyle(active(), this.inkDraft);
            this.paintInk();
            return;
        }
        this.inkDraft = null;
        const saving = this.fonts.setAppearance(scope, patch);
        this.fonts.updateStyle(active());
        this.paintInk();
        saving.catch(() => {
            this.fonts.updateStyle(active());
            this.paintInk();
            this.notice('配色与装饰保存失败，请检查浏览器存储空间');
        });
    }
    fontPage() {
        const f = this.fonts;
        if (f.error) return `<div class="empty">${esc(f.error)}</div>`;
        if (this.inkTarget) return inkEditor(this.inkTarget, this.global, icon, this.inkPage);
        const inherited = !this.global && f.follows(active());
        const choice = f.current(this.global ? null : active());
        const status = '生效中 · ' + (f.active && f.active === f.current(active()) ? f.active : '美化原字体');
        if (!this.samples) {
            this.samples = true;
            for (const id of builtins.values()) {
                document.fonts.add(new FontFace('JijiSample'+id, `url("${fontURL(id+'-sample')}")`));
            }
        }
        const row = name => {
            const builtin = !f.names.includes(name) && builtins.get(name);
            const family = builtin ? 'JijiSample'+builtin : name === f.active ? f.face?.family : '';
            const sub = remote ? `<span class="pending" data-online="${esc(name)}">正在加载预览…</span>` :
                family ? `<span class="sample" style="font-family:${family},sans-serif">${sample}</span>` :
                '<small>本机导入</small>';
            const checked = choice === name;
            return btn(this.multi ? 'pick' : 'useFont', (this.multi ? this.check(name) : '') +
                `<span class="info"><b title="${esc(name)}">${esc(name)}</b>${sub}</span>${this.multi ? '' : `<span class="status">${checked ? icon('tick',15)+(inherited ? '默认' : '已选') : '使用'}</span>`}`,
                'row type '+(checked ? 'active ' : '')+(family || remote ? '' : 'noSample'),data(name));
        };
        const remote = Boolean(this.online) && !this.multi;
        const category = (id, label, count) => {
            const selected = id === Number(remote);
            return btn('catalog',`${label} <span class="count">${count}</span>`,selected?'on':'',
                data(id)+` aria-pressed="${selected}"`);
        };
        const switcher = `<div class="catalog">
            ${category(0,'内置字体',builtins.size)}
            ${category(1,'热门在线',online.size)}
            <div class="fontActions">
                ${btn('fontImport',icon('up',16)+'导入字体','plain','title="TTF · OTF · WOFF · WOFF2"')}
                ${f.names.length && !remote ? btn('multi',icon('select',16)+'多选','plain') : ''}
            </div>
        </div>`;
        const format = this.typeValues();
        const fontControls = this.global
            ? `<div class="line"><small class="grow">全局字体 · ${esc(choice || '未设置')}</small>
                ${btn('useFont','清除默认','plain',data('')+(choice?'':' disabled'))}</div>`
            : `<small class="fontStatus">${esc(status)}</small>
                ${toggle('original','美化原字体',f.original(active()))}`;
        return `<div class="scroll fontList">
            ${this.multi ? '<div class="pageTitle">选择要删除的本机字体</div>' : `
            <div class="segments">${btn('scope','本套美化',this.global?'':'on',data(0))}${btn('scope','全局默认',this.global?'on':'',data(1))}</div>
            <div class="preview">${fontControls}
                ${toggle('whole','选中字体跟随全局',f.prefs.whole)}</div>
            <div class="typography"><div class="line"><b class="grow">正文排版</b>
            ${btn('inkOpen',icon('palette',15)+'配色与装饰','plain inkOpen')}
            ${btn('resetType',icon('reset',15)+'还原排版','plain')}</div>${this.typeControls(format)}
            <small>字号单位为像素，部分字体只有常规和粗体两档。</small></div>
            ${switcher}`}
            ${remote ? '<small class="onlineNote">ZeoSeven 联网预览，点「使用」才会替换正文。</small>' : ''}
            ${!remote && f.names.length ? '<div class="section">本机字体</div>'+f.names.map(row).join('') : ''}
            ${this.multi ? '' : (!remote && f.names.length ? '<div class="section">随包字体</div>' : '')+Array.from((remote ? online : builtins).keys(),row).join('')}
            <small class="caption">${this.multi ? '' : '支持导入 TTF、OTF、WOFF、WOFF2。'}本机字体和选择记录仅保存在当前浏览器。清除网站数据会移除它们。</small>
        </div>
        ${this.multi ? `<footer>${this.multiFoot(f.names,true)}${btn('multi','取消','plain')}</footer>` : ''}`;
    }
    showPage(title, details, lines, actions) {
        this.page = `<div class="pageTitle">${esc(title)}</div><div class="scroll review">
        <p>${esc(details)}</p>${lines.map(x => `<div>${esc(x)}</div>`).join('')}</div><footer>${actions}</footer>`;
        this.draw();
    }
    report(title, details, lines = [], reload = false) {
        this.reset();
        this.showPage(title, details, lines, btn('back','完成','soft grow') + (reload ? btn('reloadNow','刷新酒馆','primary grow') : ''));
    }
    async importThemes(files) {
        this.wait('正在检查美化文件…');
        const { rows, skipped } = await this.app.plan(files);
        this.notice('');
        if (!rows.length) return this.report('没有可导入的美化','请使用酒馆主题 JSON 或 CSS 文件。',skipped);
        this.imports = rows.map(r => r.item);
        const note = '同名自动改名，原美化会保留。请仅导入可信来源的美化。' +
            (rows.some(r => r.external) ? '\n部分 CSS 含外部资源，应用时可能向其他网站请求字体或图片。' : '');
        this.showPage(`导入 ${rows.length} 套美化`,note,[
            ...rows.map(r => r.item.name+(r.renamed?' · 已改名':'')+(r.external?' · 外部资源':'')),
            ...skipped.map(s => '跳过 · '+s),
        ],btn('back','取消','soft grow')+btn('saveThemes','确认导入','primary grow'));
    }
    confirmDelete() {
        const fonts = this.tab === 3;
        const items = [...this.selected].filter(n => fonts ? this.fonts.names.includes(n) : n !== active());
        if (!items.length) return this.notice('正在使用的美化受保护，请先切换到其他美化');
        const links = this.app.state.links.filter(l => items.includes(l.theme));
        const bound = links.map(l => l.avatar).join('、');
        this.toDelete = items;
        const note = fonts ? '将删除本机字体并清除对应的字体选择。内置字体会保留。' :
            '将从酒馆永久删除以下美化和对应的头像设置。建议先导出美化。' +
            (this.selected.has(active()) ? '\n已跳过正在使用的美化。' : '') +
            (links.length ? `\n以下 ${links.length} 张角色卡将解除绑定，角色卡会保留。\n${bound}` : '');
        this.showPage(`删除 ${items.length} ${fonts ? '款字体' : '套美化'}？`,note,items,
            btn('back','取消','soft grow')+btn('confirmDelete','确认删除','danger grow'));
    }
    async batch(deleting) {
        const text = deleting ? '删除' : '导入';
        this.wait('正在核对酒馆列表…');
        const { count, failures } = await this.app.batch(deleting ? 'delete' : 'save',
            deleting ? this.toDelete.map(name => ({ name })) : this.imports,
            (i,n) => this.wait(`正在${text}… ${i} / ${n}`));
        const message = count ? '刷新酒馆后同步原生列表。若有未发送的内容，请先保存草稿，再手动刷新。' : '请检查下方信息。';
        this.report(`已${text} ${count} 套${failures.length ? '，未完成 '+ failures.length +' 项' : ''}`,message,failures,count > 0);
        this.imports = null;
        this.toDelete = null;
    }
    async applyFont() {
        await this.fonts.apply(active());
        this.notice('');
        this.draw(true);
    }
    async changeFont(target, update) {
        this.wait('正在加载字体…');
        await this.fonts.ready;
        const old = this.fonts.record(target);
        try {
            await update();
            await this.applyFont();
        } catch (err) {
            if (this.fonts.record(target) !== old) await this.fonts.setChoice(target, old);
            this.fonts.updateStyle(active());
            this.draw(true);
            throw err;
        }
        if (target === null && !this.fonts.follows(active())) this.notice('全局默认已更新，本套美化有单独设置');
    }
    async change(el) {
        if (el.files?.length) {
            const files = [...el.files];
            el.value = '';
            if (el.id === 'themeFiles') return this.importThemes(files);
            await this.fonts.ready;
            const failures = [];
            for (const [i,file] of files.entries()) {
                this.wait(`正在导入字体… ${i+1} / ${files.length}`);
                try { await this.fonts.add(file.name, await file.arrayBuffer()); }
                catch (e) { failures.push(file.name + ' · ' + e.message); }
            }
            this.online = false;
            this.report(`已导入 ${files.length - failures.length} 款字体`,'在「本机字体」中点选即可使用。',failures);
        }
        switch (el.dataset.toggle) {
            case 'original': {
                const theme = active();
                return this.changeFont(theme, () => this.fonts.useOriginal(theme, el.checked));
            }
            case 'followDecor': this.app.edit(this.side, {followDecor:el.checked}); this.draw(true); break;
            case 'personal': this.app.setPersonal(el.checked); this.draw(); break;
            case 'auto':
                this.app.state.paused = !el.checked;
                this.app.follow();
                this.app.save();
                this.draw(true);
                break;
            case 'whole': {
                const enabled = el.checked;
                this.wait('正在更新字体范围…');
                try {
                    await this.fonts.setWhole(enabled);
                    this.fonts.updateStyle(active());
                    this.notice('');
                } finally {
                    this.draw(true);
                }
                break;
            }
        }
    }
    async click(action, v) {
        switch (action) {
            case 'close': if (this.page) return this.click('back'); this.dismiss(); break;
            case 'panelMode':
                this.app.state.panelDark = !this.panel.classList.contains('dark');
                this.syncPanelMode();
                this.paintInk();
                this.app.save();
                break;
            case 'tab':
                this.reset(); this.tab = Number(v); this.draw();
                this.$('nav .on').focus({ preventScroll:true }); break;
            case 'back':
                if (this.themePreview) return this.backToThemes();
                this.page = null; this.imports = null; this.toDelete = null;
                this.notice(''); this.draw(); break;
            case 'multi': this.multi = !this.multi; this.selected.clear(); this.draw(true); break;
            case 'more': this.limit += 60; this.drawRows(true); break;
            case 'all': {
                const items = this.tab === 3 ? this.fonts.names : this.rows();
                const all = items.every(n => this.selected.has(n));
                items.forEach(n => all ? this.selected.delete(n) : this.selected.add(n));
                this.draw(true); break;
            }
            case 'pick': this.selected.has(v) ? this.selected.delete(v) : this.selected.add(v);
                if (this.tab === 3) this.draw(true); else this.drawRows(true);
                break;
            case 'preview': void this.previewTheme(v); break;
            case 'movePreview':
                this.previewBottom = !this.previewBottom;
                this.layer.classList.toggle('dockTop', !this.previewBottom);
                break;
            case 'apply':
                if (this.themePreview) this.backToThemes();
                if (v !== active()) this.app.activate(v);
                this.dismiss(); break;
            case 'import': this.$('#themeFiles').click(); break;
            case 'export': this.wait('正在导出…'); await this.app.export(this.selected); this.notice('已发起下载'); break;
            case 'saveThemes': await this.batch(false); break;
            case 'delete': this.confirmDelete(); break;
            case 'confirmDelete':
                if (this.tab !== 3) return this.batch(true);
                this.wait('正在删除字体…');
                await this.fonts.remove(new Set(this.toDelete));
                this.reset(); await this.applyFont(); break;
            case 'reload':
                this.stopPreview();
                this.showPage('刷新酒馆？','请先保存未发送的内容，刷新后会重新加载聊天。',[],
                    btn('back','返回','soft grow')+btn('reloadNow','刷新酒馆','primary grow'));
                break;
            case 'reloadNow': this.wait('正在保存设置…'); await this.app.reload(); break;
            case 'card': this.chooseCard(v); break;
            case 'bind':
                this.app.bind(this.target,v); this.page = null; this.draw();
                this.notice(v ? '已绑定 · '+v : '已解除绑定'); break;
            case 'dock': this.dockTop = !this.dockTop; this.draw(); break;
            case 'locate': this.locateAvatar(); break;
            case 'side': this.side = v; this.draw(); break;
            case 'target': this.avatarTarget = v; this.draw(); break;
            case 'decoration': this.decoration = v; this.draw(); break;
            case 'less': case 'plus':
                this.adjust(v,Number(this.$('#field-'+v).value)+(action === 'less' ? -1 : 1)); break;
            case 'reset': this.app.edit(this.side, null, this.avatarSource); this.draw(); break;
            case 'scope': this.global = v === '1'; this.draw(); break;
            case 'inkOpen':
                await this.fonts.ready;
                if (!this.isOpen || !this.$('.inkOpen')) break;
                this.fontScroll = this.$('.fontList').scrollTop;
                this.inkTarget = 'quote';
                this.inkPage = 'colors';
                this.alternatePaper = false;
                this.draw(); break;
            case 'inkBack':
                this.inkTarget = null;
                this.draw();
                this.$('.fontList').scrollTop = this.fontScroll;
                this.$('.inkOpen')?.focus({preventScroll:true}); break;
            case 'inkTarget':
                this.inkTarget = v;
                if (v === 'body') this.inkPage = 'colors';
                this.draw(); break;
            case 'inkPage': this.inkPage = v; this.draw(); break;
            case 'inkLayer': this.palette.field = v; this.paintInk(); break;
            case 'inkColor':
                if (v.startsWith('#')) this.palette.pick(v);
                else this.editInk(this.palette.field,v);
                break;
            case 'inkMark': this.editInk('Mark',v); break;
            case 'inkReset': this.editInk(null); break;
            case 'inkPaper': this.alternatePaper = !this.alternatePaper; this.paintInk(); break;
            case 'catalog':
                this.online = v === '1'; this.draw();
                this.$('.catalog').scrollIntoView({ block:'start' }); break;
            case 'retryPreview': {
                const el = [...this.screen.querySelectorAll('[data-online]')].find(n => n.dataset.online === v);
                if (!el) break;
                el.closest('.type').nextElementSibling?.closest('.retry')?.remove();
                el.textContent = '正在加载预览…';
                void this.loadPreview(el);
                break;
            }
            case 'lighter': case 'heavier': {
                const range = this.$('#type-'+v);
                if (action === 'lighter') range.stepDown(); else range.stepUp();
                this.adjustType(range); break;
            }
            case 'resetType':
                await this.fonts.setTypography(this.global ? null : active(), null);
                this.fonts.updateStyle(active()); this.draw(true); break;
            case 'fontImport': this.$('#fontFiles').click(); break;
            case 'useFont': {
                const target = this.global ? null : active();
                return this.changeFont(target, () => this.fonts.setChoice(target, v ? {name:v} : null));
            }
        }
    }
}

export function init() {
    if (document.getElementById('jiji-wardrobe')) return;
    const app = new Wardrobe();
    const panel = new Panel(app);
    const link = document.createElement('div');
    link.id = 'jiji-wardrobe-open';
    link.className = 'inline-drawer-header interactable';
    link.setAttribute('role','button');
    link.setAttribute('aria-label','咕叽主题');
    link.tabIndex = 0;
    link.innerHTML = `<b>${mark(42)}咕叽主题 <small>v${version}</small></b><span class="jj-chevron">${icon('arrow',18)}</span>`;
    const entry = document.createElement('div');
    entry.id = 'jiji-wardrobe-entry';
    entry.className = 'extension_settings guji-entry';
    const drawer = document.createElement('div');
    drawer.className = 'inline-drawer';
    drawer.append(link);
    entry.append(drawer);
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    host?.insertBefore(entry, host.querySelector(':scope > .guji-entry'));
    const wand = document.createElement('div');
    wand.className = 'list-group-item flex-container flexGap5';
    wand.id = 'jiji-wardrobe-wand';
    wand.innerHTML = `<div class="extensionsMenuExtensionButton">${mark(22)}</div><span>咕叽主题</span>`;
    document.getElementById('extensionsMenu')?.append(wand);
    for (const el of [link,wand]) {
        el.addEventListener('click', () => panel.open(el));
        el.addEventListener('keydown', e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); panel.open(el); } });
    }
    app.start();
}
