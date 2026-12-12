import { regionControls, decorationRegion } from '../avatar-region.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareFiles, avatarCSS, avatarLimits, transition, removeReferences, availableName } from '../core.js';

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
test('头像容器从美化的有效尺寸和位置起步，不受图片大小与旧版裁切限制',()=>{
    const container = {id:'container',width:170.5,height:150,x:12,y:-20,position:'absolute'};
    const bot = {width:100,dx:0,dy:0,matrix:'',container};
    const old = {area:{x:13},frame:{size:75},crop:{width:50,height:50}};
    assert.equal(avatarCSS({bot:old},{bot}),'');
    assert.deepEqual(regionControls(container,{...old,size:95}).values, {width:171,height:150,x:12,y:-20});
    const item = {regions:{container:{width:1,height:-5,x:6,y:-1}}};
    const css = avatarCSS({bot:item},{bot});
    assert.match(css,/\.avatar\{width:171.5px!important;height:145px!important/);
    assert.match(css,/left:18px!important.*top:-21px!important/);
    assert.doesNotMatch(css,/clip-path|mask-|scale\(|\.mesAvatarWrapper\s*\{/);
    assert.deepEqual(regionControls({...container,width:250},item).values,{width:251,height:145,x:18,y:-21});
});
test('容器外的装饰按比例跟随，容器内的装饰不会重复移动',()=>{
    const container = {id:'container',width:100,height:100,x:40,y:25};
    const outer = {id:'outer-after',origin:{x:40,y:25},x:50,y:65,width:50,height:50,inner:false};
    const inner = {...outer,id:'inner-after',origin:{x:0,y:0},x:10,y:40,inner:true};
    const item = {regions:{container:{width:50,height:25,x:10,y:-5}}};
    const bounds = source => regionControls(decorationRegion(source,{container},item),item).values;
    assert.deepEqual(bounds(outer),{width:75,height:63,x:65,y:70});
    assert.deepEqual(bounds(inner),{width:75,height:63,x:15,y:50});
    item.followDecor = false;
    assert.deepEqual(bounds(outer),{width:50,height:50,x:50,y:65});
    assert.deepEqual(bounds(inner),{width:50,height:50,x:0,y:45});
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
