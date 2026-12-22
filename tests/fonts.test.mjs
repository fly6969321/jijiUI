import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { builtins, fontURL, FontLibrary, online, requestOnline, textStyle } from '../fonts.js';

test('所有内置字体都包含独立的 WOFF2 正文文件和小样', async () => {
    assert.ok(builtins.size >= 18);
    assert.equal(new Set(builtins.values()).size, builtins.size);
    for (const id of builtins.values()) {
        const file = await readFile(new URL(fontURL(id)));
        const sample = await readFile(new URL(fontURL(id + '-sample')));
        assert.equal(file.toString('ascii',0,4),'wOF2',id);
        assert.equal(sample.toString('ascii',0,4),'wOF2',id);
        assert.ok(sample.length < file.length, id);
    }
});

test('保留旧版原样式，字号和字重可分别继承全局设置，拒绝异常值', () => {
    assert.deepEqual(textStyle(undefined, '春'), {});
    const records = [{ theme:null, size:17, weight:400 }, { theme:'春', size:23 }, { theme:'冬', weight:700 }];
    assert.deepEqual(textStyle(records, '春'), {size:23, weight:400});
    assert.deepEqual(textStyle(records, '冬'), {size:17, weight:700});
    assert.deepEqual(textStyle(records, '夏'), {size:17, weight:400});
    assert.deepEqual(textStyle([{theme:null, size:37, weight:250}], null), {});
});

test('快速调整后保留两项排版，清除本套和删除主题不影响全局字体', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.prefs = { choices:[{theme:null,name:'霞鹜文楷'},{theme:'冬',name:'得意黑'}] };
    f.style = {};
    f.request = async (store, write, action) => action({put:()=>({})});
    await Promise.all([f.setTypography(null,{ size:19 }), f.setTypography('冬',{ size:22 }), f.setTypography('冬',{ weight:600 })]);
    f.updateStyle('冬');
    assert.match(f.style.textContent,/font-size:22px!important;font-weight:600!important/);
    assert.doesNotMatch(f.style.textContent,/font-family/);
    await f.setTypography('冬',null);
    assert.deepEqual(f.typography('冬'), {size:19});
    assert.equal(f.current('冬'),'得意黑');
    await f.setTypography('冬',{weight:800});
    await f.forgetThemes(new Set(['冬']));
    assert.deepEqual(f.typography('冬'), {size:19});
    assert.equal(f.current('冬'),'霞鹜文楷');
});

test('「选中字体跟随全局」只改显示范围，保持本套字体、默认字体和排版不变', async () => {
    const f = Object.create(FontLibrary.prototype);
    const choices = [{theme:null,name:'霞鹜文楷'},{theme:'冬',name:'得意黑'}];
    const typography = [{theme:'冬',size:21}];
    f.prefs = { choices, typography, whole:false };
    f.active = '得意黑';
    f.face = { family:'SelectedLocalFont' };
    f.style = {};
    let stored;
    f.request = async (store, write, run) => run({ put(data) { stored = structuredClone(data); } });
    for (const enabled of [false,true,false]) {
        await f.setWhole(enabled);
        f.updateStyle('冬');
        assert.deepEqual(stored, { choices, typography, whole:enabled });
        assert.equal(f.current('冬'),'得意黑');
        assert.equal(f.current('夏'),'霞鹜文楷');
        assert.equal(f.active,'得意黑');
        const css = f.style.textContent;
        assert.match(css,/#chat#chat [^{]*\{font-family:"SelectedLocalFont"/);
        assert.match(css,/font-size:21px!important/);
        assert.equal(css.includes('--mainFontFamily:"SelectedLocalFont"'),enabled);
        assert.equal(css.includes('body :is(input,textarea,select,button'),enabled);
    }
    f.request = async () => { throw Error('存储失败'); };
    await assert.rejects(f.setWhole(true),/存储失败/);
    assert.equal(f.prefs.whole,false);
    assert.equal(f.current('冬'),'得意黑');
});

test('在线预览与正文复用一次请求，离开列表后保留正文并允许失败重试', async t => {
    const sheets = new Set();
    let offline = true;
    globalThis.document = {
        createElement() { return { remove() { sheets.delete(this); } }; },
        head:{ append(sheet) { sheets.add(sheet); queueMicrotask(() => offline ? sheet.onerror() : sheet.onload()); } },
        fonts:{ load: async () => [{}] },
    };
    t.after(() => { delete globalThis.document; });
    const name = online.keys().next().value;
    await assert.rejects(requestOnline(name).ready, /在线字体加载失败/);
    assert.equal(sheets.size,0);
    offline = false;
    const preview = requestOnline(name);
    const active = requestOnline(name);
    const [sample,face] = await Promise.all([preview.ready,active.ready]);
    assert.equal(sheets.size,1);
    assert.equal(face.family,sample.family);
    preview.release();
    assert.equal(sheets.size,1);
    face.release();
    assert.equal(sheets.size,0);
});

test('原字体开关独立于显示范围，兼容旧版默认和单独选择', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.prefs = { choices:[
        {theme:null,name:'霞鹜文楷'}, {theme:'冬',name:'得意黑'},
        {theme:'夏',name:'',follow:false}, {theme:'秋',name:'芫荽',follow:true},
    ] };
    f.request = async () => {};
    assert.equal(f.original('夏'),true);
    assert.equal(f.original('冬'),false);
    assert.equal(f.original('春'),false);
    assert.equal(f.current('秋'),'霞鹜文楷');
    await f.useOriginal('冬',true);
    await f.setWhole(true);
    assert.equal(f.original('冬'),true);
    assert.equal(f.current('冬'),'');
    assert.equal(f.choice('冬'),'');
    assert.equal(f.follows('冬'),false);
    assert.equal(f.current('春'),'霞鹜文楷');
    await f.useOriginal('冬',false);
    assert.equal(f.current('冬'),'得意黑');
    assert.equal(f.prefs.whole,true);
    await f.useOriginal('秋',true);
    await f.useOriginal('秋',false);
    assert.equal(f.current('秋'),'霞鹜文楷');
    assert.equal(f.record('秋').name,'芫荽');
    await f.useOriginal('夏',false);
    assert.equal(f.follows('夏'),true);
    await f.setChoice('春',{name:'寒蝉全圆体'});
    assert.equal(f.current('春'),'寒蝉全圆体');
    assert.equal(f.prefs.whole,true);
    assert.equal(f.current(null),'霞鹜文楷');
});

test('退出主题预览时保留原在线字体，迟到的字库不会覆盖聊天', async t => {
    let finish;
    globalThis.document = { fonts:new Set() };
    globalThis.FontFace = class {
        constructor(family) { this.family = family; }
        load() { return new Promise(resolve => { finish = () => resolve(this); }); }
    };
    t.after(() => { delete globalThis.document; delete globalThis.FontFace; });
    const f = Object.create(FontLibrary.prototype);
    f.active = online.keys().next().value;
    const original = { family:'Original', release:() => assert.fail('释放了正在使用的字体') };
    f.face = original;
    f.style = {};
    f.version = 1;
    f.names = [];
    f.prefs = { choices:[{theme:null,name:f.active},{theme:'春',name:'得意黑'}] };
    const loading = f.preview('春');
    await Promise.resolve();
    await f.restore('秋');
    finish();
    await loading;
    assert.equal(f.face,original);
    assert.match(f.style.textContent,/Original/);
    assert.equal(document.fonts.size,0);

    const second = f.preview('春');
    await Promise.resolve();
    finish();
    await second;
    assert.equal(f.active,'得意黑');
    assert.equal(document.fonts.size,1);
    await f.restore('秋');
    assert.equal(f.face,original);
    assert.equal(document.fonts.size,0);
});

test('20 款装饰只生成预设样式，未配置时保留美化原样', async () => {
    const { appearance, appearanceCSS, marks, markStyle } = await import('../text-styles.js');
    assert.deepEqual(appearance(undefined, '春'), {});
    assert.equal(marks.size, 20);
    assert.equal(new Set([...marks.values()].map(([name]) => name)).size, 20);
    assert.equal(new Set([...marks.keys()].map(markStyle)).size, 20);
    assert.equal(markStyle('none'), '');
    for (const id of marks.keys()) {
        assert.match(markStyle(id), /currentColor/);
        assert.ok(appearanceCSS('.mes_text', {italicMark:id}).includes(markStyle(id)));
    }
    const bad = { bodyColor:'#gggeee', italicColor:'#aaa;}body{color:red', quoteColor:'red',
        quoteMark:'constructor', italicMark:'url(test)' };
    assert.deepEqual(appearance([{theme:'冬', ...bad}], '冬'), {});
    assert.equal(appearanceCSS('.mes_text', bad), '');
    assert.equal(appearanceCSS('.mes_text', {bodyColor:'none', quoteMark:'none'}), '');
});

test('正文、引用和斜体独立保存，允许只停用本套的一项，清除时保留排版和全局选择', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.prefs = { choices:[], typography:[{theme:null, size:20}] };
    f.request = async () => {};
    f.style = {};
    const defaults = {bodyColor:'#453933', quoteColor:'#ab4261', italicColor:'#227766', quoteMark:'line', italicMark:'frame'};
    await f.setAppearance(null, defaults);
    await Promise.all([f.setAppearance('春',{ quoteColor:'none' }),
        f.setAppearance('春',{ italicMark:'none' }), f.setAppearance('春',{ quoteMark:'wave' })]);
    assert.deepEqual(f.appearance('夏'), defaults);
    assert.deepEqual(f.appearance('春'), { ...defaults, quoteColor:'none', italicMark:'none', quoteMark:'wave' });
    f.updateStyle('春');
    assert.match(f.style.textContent, /wavy/);
    assert.doesNotMatch(f.style.textContent, /#ab4261|border:1px/);
    await f.setAppearance('春', {quoteColor:undefined});
    await f.setAppearance(null, {quoteColor:'#654987'});
    assert.equal(f.appearance('春').quoteColor, '#654987');
    await f.setAppearance('春', null);
    assert.deepEqual(f.appearance('春'), f.appearance(null));
    assert.deepEqual(f.typography('春'), {size:20});
    await f.setTypography(null, null);
    await f.setAppearance('冬', {bodyColor:'#ffeedd'});
    await f.forgetThemes(new Set(['冬']));
    assert.deepEqual(f.appearance('冬'), {...defaults, quoteColor:'#654987'});
    f.request = async () => { throw Error('存储失败'); };
    await assert.rejects(f.setAppearance(null, null), /存储失败/);
    assert.equal(f.appearance(null).quoteColor, '#654987');
});

test('调色板与色号双向转换，灰阶保留色相，透明度覆盖 0 到 100%', async () => {
    const { fromHex, toHex, withOpacity, parseHex } = await import('../palette.js');
    for (const hex of ['#000000','#ffffff','#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#b34063','#324789']) {
        assert.equal(toHex(fromHex(hex)), hex);
    }
    assert.equal(fromHex('#777777', 128).h, 128);
    assert.equal(toHex({h:360,s:1,v:1}), '#ff0000');
    assert.equal(withOpacity('#abcdef',0), '#abcdef00');
    assert.equal(withOpacity('#abcdef',50), '#abcdef80');
    assert.equal(withOpacity('#abcdef80',100), '#abcdef');
    assert.equal(parseHex('3C6'), '#33cc66');
    assert.equal(parseHex('#A1D3'), '#aa11dd33');
    assert.equal(parseHex('  #fCa8787A  '), '#fca8787a');
    for (const invalid of ['red','#12345','3ca816zz','#123abc;','url(a)','']) assert.equal(parseHex(invalid), '');
});

test('全包框与常用装饰互不覆盖，草稿不写入存储，八位色按美化继承', async () => {
    const { appearanceCSS, marks, frames, markStyle } = await import('../text-styles.js');
    assert.equal(frames.size, 12);
    assert.equal(new Set([...marks.keys(),...frames.keys()].map(markStyle)).size, 32);
    for (const id of frames.keys()) {
        const css = appearanceCSS('.mes_text',{italicMark:id});
        assert.match(css, /inline-block/);
        assert.match(css, /max-width:100%/);
        assert.ok(css.includes(markStyle(id)));
    }
    const f = Object.create(FontLibrary.prototype);
    f.prefs = {choices:[]};
    f.request = async () => {};
    f.style = {};
    await f.setAppearance(null,{quoteColor:'#b3406380',quoteMark:'bubble'});
    const draft = f.patchedAppearance('春',{quoteColor:'#aabbcc00'});
    f.updateStyle('春', draft);
    assert.match(f.style.textContent, /color:#aabbcc00!important/);
    assert.deepEqual(f.appearance('春'), {quoteColor:'#b3406380',quoteMark:'bubble'});
    f.updateStyle('春');
    assert.match(f.style.textContent, /color:#b3406380!important/);
    assert.doesNotMatch(f.style.textContent, /opacity:/);
});

test('花字与蜡笔仅装饰对话和斜体，用户指定的色号与透明度优先', async () => {
    const { appearance, appearanceCSS, effectiveInk, markStyle, marks, frames } = await import('../text-styles.js');
    const { lettering } = await import('../lettering.js');
    assert.equal(lettering.size, 17);
    assert.equal([...lettering.keys()].filter(k => k.startsWith('wax')).length, 4);
    assert.equal(new Set([...lettering.keys(), ...marks.keys(), ...frames.keys()]).size, 49);
    for (const [id,[, ,fill]] of lettering) {
        const settings = {quoteMark:id, italicMark:id};
        assert.deepEqual(appearance([{theme:'夜',...settings}], '夜'), settings);
        const css = appearanceCSS('#chat .mes_text', settings);
        assert.ok(css.includes(markStyle(id)));
        if (id === 'brush') assert.doesNotMatch(css, /color:/);
        else assert.ok(css.includes('color:' + fill + '!important'));
        assert.doesNotMatch(css, /url\(['"]?https?:|::before|::after/);
        assert.equal(effectiveInk(id, '#123456aa'), '#123456aa');
        if (id.startsWith('wax')) assert.match(css,/repeat-x/);
    }
    assert.match(markStyle('sugar', '#00000080'), /#ee88a680/);
    assert.equal(effectiveInk('wave', 'none'), '');
    assert.equal(effectiveInk('sugar', 'red!important'), lettering.get('sugar')[2]);
});

test('手涂底色独立继承和还原，保留透明度与字色，过滤非色号', async () => {
    const { appearance, appearanceCSS, markStyle } = await import('../text-styles.js');
    const f = Object.create(FontLibrary.prototype);
    f.prefs = {choices:[]};
    f.request = async () => {};
    const base = {quoteMark:'brush', quoteBrushColor:'#ff997766', italicMark:'brush', italicBrushColor:'#22bb3300'};
    await f.setAppearance(null, base);
    await f.setAppearance('春', {quoteColor:'#65432199',quoteBrushColor:'#abcdef80'});
    const css = appearanceCSS('#chat .mes_text', f.appearance('春'));
    assert.match(css, /color:#65432199!important/);
    assert.match(css, /%23abcdef80/);
    assert.match(css, /%2322bb3300/);
    assert.doesNotMatch(css, /%23ff997766/);
    await f.setAppearance('春', {quoteMark:'wave'});
    assert.doesNotMatch(appearanceCSS('#chat', f.appearance('春')), /%23abcdef80/);
    await f.setAppearance('春', {quoteMark:'brush', quoteBrushColor:undefined});
    assert.deepEqual(f.appearance('春'), {...base,quoteColor:'#65432199'});
    await f.setAppearance('春',{quoteBrushColor:'none'});
    assert.ok(appearanceCSS('#chat',f.appearance('春')).includes(markStyle('brush')));
    assert.deepEqual(appearance([{theme:null,quoteBrushColor:'url(bad)',italicBrushColor:'#abc;'}], null), {});
    assert.equal(markStyle('brush','','#fff;bad'), markStyle('brush'));
    await f.setAppearance('春',null);
    assert.deepEqual(f.appearance('春'),base);
});

test('沿用默认只清除单项覆盖，还原本套清除本地配色和装饰并保留排版', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.prefs = {choices:[], typography:[{theme:'秋', weight:500}]};
    f.request = async () => {};
    const base = {quoteColor:'#234566aa', italicMark:'stitch'};
    const local = {bodyColor:'#abcdef',quoteColor:'#ff6753',quoteMark:'sugar',italicMark:'waxBerry',italicColor:'#141345'};
    await f.setAppearance(null, base);
    await f.setAppearance('秋', local);
    await f.setAppearance('秋',{quoteColor:undefined});
    assert.deepEqual(f.appearance('秋'),{ ...local, quoteColor:base.quoteColor });
    await f.setAppearance('秋',null);
    assert.deepEqual(f.appearance('秋'),base);
    assert.deepEqual(f.typography('秋'),{weight:500});
});

test('删除暂存的本机字体时，保持原字体开关，其他使用它的美化恢复全局', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.names = ['本机手写'];
    f.prefs = { choices:[{theme:null,name:'全局'}, {theme:'冬',name:'本机手写',original:true}, {theme:'春',name:'本机手写'}] };
    let stored;
    f.db = { transaction() {
        const tx = { objectStore:() => ({delete(){},put(value){stored=structuredClone(value)}}) };
        queueMicrotask(() => tx.oncomplete());
        return tx;
    } };
    await f.remove(new Set(f.names));
    assert.equal(f.current('冬'),'');
    assert.equal(f.original('冬'),true);
    assert.equal(f.current('春'),'全局');
    assert.deepEqual(f.prefs,stored);
    assert.ok(!stored.choices.some(row=>row.name==='本机手写'));
});

test('目标字体缺失时不沿用上一套字体，切回仍能立即还原', async () => {
    const f = Object.create(FontLibrary.prototype);
    Object.assign(f,{version:0,style:{},names:[],active:'旧字体',face:{family:'OldFont'},
        prefs:{choices:[{theme:'春',name:'旧字体'},{theme:'冬',name:'缺失'}], typography:[{theme:'冬',size:22}]}});
    f.request=async()=>undefined;
    await assert.rejects(f.apply('冬'),/未找到字体/);
    assert.doesNotMatch(f.style.textContent,/OldFont/);
    assert.match(f.style.textContent,/22px/);
    await f.apply('春');
    assert.match(f.style.textContent,/OldFont/);
});

test('连续两次保存失败后恢复最后一次成功的排版',async()=>{
    const f=Object.create(FontLibrary.prototype);
    f.prefs={choices:[],typography:[{theme:null,size:18}]};
    f.request=async()=>{throw Error('失败')};
    const result=await Promise.allSettled([f.setTypography(null,{size:19}), f.setTypography(null,{size:20})]);
    assert.deepEqual(result.map(r=>r.status),['rejected','rejected']);
    assert.equal(f.typography(null).size,18);
});
