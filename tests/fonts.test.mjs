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

test('跟随全局保留本套字体，不回退旧版单独设置，关闭后可使用美化原字体', async () => {
    const f = Object.create(FontLibrary.prototype);
    f.prefs = { choices:[{theme:null,name:'霞鹜文楷'},{theme:'冬',name:'得意黑'}] };
    f.request = async () => {};
    assert.equal(f.follows('冬'), false);
    assert.equal(f.follows('夏'), true);
    await f.followGlobal('冬',true);
    assert.equal(f.current('冬'),'霞鹜文楷');
    await f.setChoice(null,{name:'俐方体'});
    assert.equal(f.current('冬'),'俐方体');
    await f.followGlobal('冬',false);
    assert.equal(f.current('冬'),'得意黑');
    await f.followGlobal('夏',false);
    assert.equal(f.current('夏'),'');
    assert.equal(f.current(null),'俐方体');
    await f.followGlobal('夏',true);
    assert.equal(f.current('夏'),'俐方体');
    await f.setChoice('夏',{name:'芫荽'});
    assert.equal(f.follows('夏'),false);
    assert.equal(f.current('夏'),'芫荽');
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
