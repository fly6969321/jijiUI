import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareFiles, avatarCSS, avatarLimits, cropControls, transition, removeReferences, availableName } from '../core.js';

const snapshot = { name:'', custom_css:'old{}', main_text_color:'rgba(0,0,0,1)', font_scale:1, avatar_style:0 };
const file = (name,text) => ({ name, text:async()=>text });
test('兼容 Dark Lite 的两个空字符串开关', async () => {
    const data = { custom_css:'', enableZenSliders:'', enableLabMode:true };
    const {rows} = await prepareFiles([file('theme.json',JSON.stringify(data))],
        { ...snapshot, enableZenSliders:true, enableLabMode:'' },[]);
    assert.equal(rows[0].item.enableZenSliders,false);
    assert.equal(rows[0].item.enableLabMode,true);
});

test('导入自动避开同名、大小写和文件名冲突', async () => {
    const files = [
        file('A.css','p{color:pink}'),
        file('pack.json','\uFEFF{"themes":[{"name":"a","font_scale":1.2},{"name":"月/光","custom_css":"@import url(x);"}]}'),
    ];
    const { rows, skipped } = await prepareFiles(files,snapshot,['a','月 光']);
    assert.equal(skipped.length,0);
    assert.deepEqual(rows.map(r => r.item.name),['A (2)','a (3)','月 光 (2)']);
    assert.equal(rows[1].item.custom_css,'');
    assert.equal(rows[2].external,true);
    assert.equal(snapshot.custom_css,'old{}');
});

test('无效文件不打断其他文件，只写入主题字段',async () => {
    const { rows, skipped } = await prepareFiles([
        file('oops.json','{'),
        file('empty.json','{}'),
        file('bad.json','[{"font_scale":0},{"avatar_style":100}]'),
        file('real.json','{"name":"春日","custom_css":"body{}","api_key":"ignore","__proto__":{"bad":true}}'),
    ],snapshot,[]);
    assert.equal(rows.length,1);
    assert.equal(skipped.length,4);
    assert.deepEqual(rows[0].item,{...snapshot,name:'春日',custom_css:'body{}'});
    assert.equal({}.bad,undefined);
});

test('超长中文名在写入前截短',()=>{
    const name = availableName('夏天'.repeat(90),new Set());
    assert.ok(new TextEncoder().encode(name).length <= 220);
});
test('头像移动不改宽高，独立控制两侧，排除系统消息',()=>{
    assert.doesNotMatch(avatarCSS({bot:{x:2}}),/width:/);
    const bot = { width:50, dx:0, dy:0, matrix:'matrix(1, 0, 0, 1, -25, 0)' };
    const user = { width:80, dx:0, dy:0, matrix:'', image:true };
    const css = avatarCSS({bot:{size:10, x:-20, y:14},user:{size:300}}, { bot, user });
    assert.doesNotMatch(css,/width|height|--avatar-base/);
    assert.match(css,/is_user="false".*matrix\(1, 0, 0, 1, -25, 0\) scale\(0\.32\)/);
    assert.match(css,/is_user="true".*\.avatar img.*scale\(2\)/);
    assert.match(css,/translate:-20px 14px/);
    assert.match(css,/:not\(\[is_system="true"\]\)/);
    assert.equal(avatarCSS(null).trim(),'');
});
test('头像框只裁切可见范围，旧版头图和框的缩放值不再生效',()=>{
    const bot = {width:100, height:80, dx:0, dy:0, matrix:'', frame:{width:100,height:80,x:0,y:0}};
    const legacy = {area:{size:375, x:75, y:-30}, frame:{size:67,y:2}};
    assert.equal(avatarCSS({bot:legacy},{bot}),'');
    const crop = {width:50, height:40, x:10};
    assert.deepEqual(cropControls(bot, {crop}).values, {...crop,y:0});
    const css = avatarCSS({bot:{...legacy,crop}},{bot});
    assert.match(css,/clip-path:inset\(25% 15% 25% 35%\)/);
    assert.doesNotMatch(css,/transform:|translate:|scale\(|\.mesAvatarWrapper\s*\{|\.avatar\s*\{/);
    // Same window with a 20px photo offset. The aperture stays in chat coordinates.
    const moved = avatarCSS({bot:{x:20,crop}},{bot});
    assert.match(moved,/translate:20px 0px/);
    assert.match(moved,/clip-path:inset\(25% 35% 25% 15%\)/);
});
test('先缩放、移动图片时以当前可见像素为起点，之后调整图片不再改变窗口',()=>{
    const bot = {width:100, height:80, dx:0, dy:0, matrix:'', frame:{width:100,height:80,x:0,y:0}};
    const picture = {size:130, x:15, y:-10};
    const crop = cropControls(bot, picture).values;
    assert.deepEqual(crop, {width:130, height:104, x:15, y:-10});
    assert.deepEqual(cropControls(bot, {size:85,crop}).values, crop);
    bot.frame.clipped = true;
    assert.deepEqual(cropControls(bot, picture).values, {width:100,height:80,x:0,y:0});
    assert.deepEqual(cropControls(bot, {x:20}).values, {width:80,height:80,x:10,y:0});
});
test('裁切保留主题已有的异形剪裁',()=>{
    const bot = {width:100,height:50,localWidth:100,localHeight:50,hasClipPath:true,
        frame:{width:100,height:50,x:0,y:0}};
    const css = avatarCSS({bot:{crop:{width:50,x:5}}},{bot});
    assert.match(css,/mask:linear-gradient.*30px 0px \/ 50% 100% no-repeat/);
    assert.doesNotMatch(css,/clip-path|transform:|translate:|overflow/);
});
test('横幅头像范围覆盖真实宽度，保留小数像素，每步只调整一个像素',()=>{
    assert.deepEqual(avatarLimits(50).size, [16,160]);
    for (const width of [159.5, 160, 337, 337.75, 722]) {
        const initial = Math.round(width);
        const base = { bot:{width, dx:0, dy:0, matrix:'', image:true} };
        assert.ok(avatarLimits(width).size[1] > initial);
        assert.equal(avatarCSS({bot:{size:initial}},base),'');
        for (const step of [-1,1]) {
            const css = avatarCSS({bot:{size:initial+step}},base);
            const ratio = Number(css.match(/scale\(([^)]+)\)/)[1]);
            assert.ok(Math.abs(width * ratio - (width+step)) < 0.00001);
        }
    }
});
test('连续进两张绑定卡，回到原美化。手动切换优先',()=>{
    const available = new Set(['默认','春','夏','秋']);
    const spring = transition('默认','春',null,available);
    const summer = transition(spring.next,'夏',spring.previous,available);
    assert.equal(summer.next,'夏');
    assert.equal(transition('夏','',summer.previous,available).next,'默认');
    assert.equal(transition('秋','',summer.previous,available).next,'秋');
    available.delete('默认');
    assert.equal(transition('夏','',summer.previous,available).next,'夏');
});
test('只清理成功删除的关联记录',()=>{
    const state = { links:[{theme:'A'},{theme:'B'}], profiles:[{theme:'A'},{theme:'B'}],previous:{applied:'B',before:'A'} };
    removeReferences(state, new Set(['A']));
    assert.deepEqual(state, { links:[{theme:'B'}],profiles:[{theme:'B'}],previous:null });
});
