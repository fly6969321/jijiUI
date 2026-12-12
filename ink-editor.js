import { brushColor, effectiveInk, frames, marks, markStyle } from './text-styles.js';
import { lettering } from './lettering.js';
import { originalColor } from './palette.js';

const targets = { body:'正文', quote:'引用', italic:'斜体' };
const swatches = [
    ['墨黑','#383543'], ['栗棕','#865144'], ['莓红','#b34063'],
    ['琥珀','#b57027'], ['松绿','#237969'], ['海蓝','#3d71b9'],
    ['堇紫','#8052b0'], ['樱粉','#f2a8c5'], ['月白','#faf7ed'],
    ['纯黑','#000000'], ['灰褐','#a69892'], ['珊瑚','#eb767d'],
    ['奶杏','#f3c588'], ['薄荷','#9edccb'], ['雾蓝','#95c7ee'],
    ['藤紫','#c8b5f5'], ['桃粉','#f9d3df'], ['纯白','#ffffff'],
];

export function inkEditor(key, global, icon, page) {
    const label = targets[key];
    const action = (field, value, text, cls='') =>
        `<button type="button" data-do="ink${field}" data-value="${value}" class="${cls}">${text}</button>`;
    const follow = field => global ? '' : action(field,'inherit','沿用默认','inkChoice');
    const targetButtons = Object.entries(targets).map(([name, text]) =>
        `<button type="button" data-do="inkTarget" data-value="${name}" aria-pressed="${key===name}" class="${key===name?'on':''}"><span class="inkDot"></span>${text}</button>`).join('');
    const presets = swatches.map(([name, hex]) =>
        `<button type="button" data-do="inkColor" data-value="${hex}" aria-label="${name} ${hex}" style="--paint:${hex}"></button>`).join('');
    const categories = [['colors',icon('palette',15)+'调色板'],['marks',`常用装饰 <small>${marks.size}</small>`],['frames',`全包框 <small>${frames.size}</small>`],['letters',`花字 <small>${lettering.size}</small>`]];
    const navigation = key === 'body' ? '' : `<div class="inkNav" role="group" aria-label="${label}样式">
        ${categories.map(([id,text]) => `<button type="button" data-do="inkPage" data-value="${id}" aria-pressed="${page===id}">${text}</button>`).join('')}
    </div>`;
    const range = (id, name, max) => `<label class="inkRange"><span>${name}</span><span class="inkTrack">
        <input type="range" id="ink${id}" aria-label="${label}${name}" min="0" max="${max}" step="1"></span>
        <output id="ink${id}Text" for="ink${id}"></output></label>`;
    const palette = `<div class="segments inkLayers" role="group" aria-label="${label}调色对象" hidden>
            ${action('Layer','Color','<span class="inkDot"></span>字色')}
            ${action('Layer','BrushColor','<span class="inkDot"></span>手涂底色')}
        </div>
        <div class="inkPalette">
        <div class="inkLine">
            <input type="color" aria-label="选择${label}颜色" id="inkPicker">
            <input type="text" id="inkHex" aria-label="${label}色号" spellcheck="false" autocomplete="off" maxlength="9" placeholder="原色">
            <span class="grow"></span>
            ${action('Color','none','原色','inkChoice')}${follow('Color')}
        </div>
        <div id="inkPad" role="group" tabindex="0"></div>
        ${range('Hue','色相',360)}${range('Alpha','不透明度',100)}
        <div class="inkSwatches" role="group" aria-label="常用色">${presets}</div>
    </div>`;
    const sets = {marks, frames, letters:lettering};
    const kind = {marks:'装饰', frames:'全包框', letters:'花字'}[page];
    const designs = () => `<div class="inkMarkHead line"><b class="grow">${label}${kind}</b>
        ${action('Mark','none','无装饰','inkChoice')}${follow('Mark')}</div>
        <div class="inkGrid${page === 'marks' ? '' : ' inkFrames'}${page === 'letters' ? ' inkLetters' : ''}">
            ${Array.from(sets[page], ([id,[title,,ink]]) => action('Mark',id,`<span style="${markStyle(id)}${ink ? 'color:'+ink : ''}">${title}</span>`)).join('')}
        </div>`;
    return `<div class="inkBar">
        <button type="button" class="plain" data-do="inkBack">${icon('arrow',15)}返回</button>
        <b>配色与装饰</b>
        <button type="button" class="plain" data-do="inkReset">${icon('reset',14)}还原${global?'全局':'本套'}</button>
    </div>
    <div class="scroll fontList inkEditor">
        <div class="inkPaper">
            <div><span data-example="body">月光落在窗前。</span><span data-example="quote">“晚安。”</span> <em data-example="italic">风轻轻应和。</em></div>
            <button type="button" class="plain" data-do="inkPaper" aria-label="切换示例底色" title="切换示例底色">${icon('paper',17)}</button>
        </div>
        <div class="segments" role="group" aria-label="调整文字类型">${targetButtons}</div>
        ${navigation}
        ${page === 'colors' ? palette : designs()}
    </div>`;
}

// Keep the native color picker, keyboard and scroll position alive.
export function paintEditor(root, target, values, own, alternate, palette) {
    const paper = root.querySelector('.inkPaper');
    paper.classList.toggle('alternate', alternate);
    for (const key of Object.keys(targets)) {
        const mark = values[key+'Mark'];
        const color = effectiveInk(mark, values[key+'Color']) ||
            (mark === 'brush' ? originalColor(key, root.closest('.dark')) : '');
        const sample = paper.querySelector(`[data-example="${key}"]`);
        sample.style.cssText = markStyle(mark, color, values[key+'BrushColor']);
        const dot = root.querySelector(`[data-do="inkTarget"][data-value="${key}"] .inkDot`);
        dot.style.backgroundColor = sample.style.color = color;
    }
    const id = values[target+'Mark'];
    const fill = brushColor(values[target+'BrushColor']);
    const text = paper.querySelector(`[data-example="${target}"]`).style.color;
    const brush = root.querySelector('[data-do="inkMark"][data-value="brush"] span');
    if (brush) {
        brush.style.cssText = markStyle('brush', '', fill);
        if (id === 'brush') brush.style.color = text;
    }
    if (palette) {
        const layers = root.querySelector('.inkLayers');
        layers.hidden = id !== 'brush';
        // Open the brush palette on the backing. Other styles edit only the text.
        palette.field = layers.hidden ? 'Color' : palette.field || 'BrushColor';
        for (const button of layers.querySelectorAll('button')) {
            const selected = button.dataset.value === palette.field;
            button.classList.toggle('on', selected);
            button.setAttribute('aria-pressed', String(selected));
            button.querySelector('.inkDot').style.backgroundColor = button.dataset.value === 'Color' ? text : fill;
        }
        const backing = palette.field === 'BrushColor';
        const label = targets[target] + (backing ? '手涂底色' : '字色');
        root.querySelector('#inkPicker').setAttribute('aria-label', '选择' + label);
        root.querySelector('#inkHex').setAttribute('aria-label', label + '色号');
        root.querySelector('#inkHue').setAttribute('aria-label', label + '色相');
        root.querySelector('#inkAlpha').setAttribute('aria-label', label + '不透明度');
        root.querySelector('[data-do="inkColor"][data-value="none"]').textContent =
            backing ? '初始色' : lettering.get(id)?.[2] ? '款式色' : '原色';
        palette.sync(backing ? fill : effectiveInk(id, values[target+'Color']));
    }
    const action = palette ? 'Color' : 'Mark';
    const prop = target + (palette?.field || 'Mark');
    const choice = own?.[prop] ?? (root.querySelector(`[data-do="ink${action}"][data-value="inherit"]`) ? 'inherit' : 'none');
    for (const item of root.querySelectorAll(`[data-do="ink${action}"]:not(.inkSwatches button)`)) {
        item.setAttribute('aria-pressed',String(item.dataset.value === choice));
    }
}
