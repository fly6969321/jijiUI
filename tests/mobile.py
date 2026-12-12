"""Phone regression test for the transformed, zero-height root in SillyTavern 1.19."""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FONT_CONTROL_FILL = 'rgb(160, 127, 237)'
HTML = """<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/ext/entry.css">
<style>
html { transform:translateZ(0) }
body { position:fixed; margin:0; height:100dvh; width:100%; overflow:hidden; touch-action:none }
#chat { overflow:auto; height:calc(100dvh - 100px) }
.mes { height:1200px }
.avatar { position:relative; width:50px; height:50px }
.avatar img { display:block; width:50px; height:50px }
.center .avatar { width:100%; display:flex; justify-content:center }
.right .avatar { margin-left:auto; transform:translate(-12px,5px); transform-origin:top left }
.shift .avatar { left:50%; translate:-50% 3px; transform:translateX(-8px) }
.banner .avatar { display:flex; justify-content:center; width:100%; height:210px; overflow:hidden }
.banner .avatar img { width:calc(100% - 38px); height:210px; object-fit:cover }
#chat { color:var(--SmartThemeBodyColor); }
</style>
<style id="custom-style">#chat {background:rgb(20, 30, 40);}</style>
<div id="extensions_settings"></div><div id="extensionsMenu"></div>
<select id="themes" hidden><option>Test</option><option>春日 · Azure</option><option>冬日</option></select>
<div id="chat"><div class="mes" is_user="false"><div class="mesAvatarWrapper">
<div class="avatar"><img alt=""></div></div><div class="mes_text"><p>原来的聊天</p></div></div></div>
<div id="send_form"><textarea id="send_textarea">未发送的草稿</textarea></div>
<script type="module">
import { init } from '/ext/index.js';
window.changes = window.saves = 0;
const bus = new EventTarget();
const context = {powerUserSettings:{theme:'Test'}, extensionSettings:JSON.parse(sessionStorage.getItem('test-settings') || '{}'),
    characters:[{name:'Spring',avatar:'spring.png'}], getThumbnailUrl:()=>'/ext/icon.png',
    eventSource:{on:(name,fn)=>bus.addEventListener(name,fn)}, eventTypes:{CHAT_CHANGED:'chat'},
    getRequestHeaders:()=>({}), saveSettingsDebounced(){
        window.saves++;
        sessionStorage.setItem('test-settings', JSON.stringify(context.extensionSettings));
    }};
window.switchChat = () => bus.dispatchEvent(new Event('chat'));
document.getElementById('themes').addEventListener('change', e => {
    context.powerUserSettings.theme = e.target.value;
    window.changes++;
});
window.SillyTavern = {getContext:()=>context};
init();
</script>"""
MODULES = {
    '/script.js': 'export const is_send_press=false, saveSettings=()=>{};',
    '/scripts/user.js': 'export const getCurrentUserHandle=()=>"test";',
    '/scripts/power-user.js': 'export const getThemeObject=name=>({name,custom_css:"",chat_display:0});',
}


def serve(route):
    path = urlsplit(route.request.url).path
    if path == '/':
        return route.fulfill(content_type='text/html', body=HTML)
    if path in MODULES:
        return route.fulfill(content_type='text/javascript', body=MODULES[path])
    if path == '/api/settings/get':
        return route.fulfill(json={'themes': [
            {'name': '春日 · Azure', 'chat_display': 1, 'avatar_style': 3, 'compact_input_area': True,
             'custom_css': '#chat { background:rgb(40, 90, 85); }', 'main_text_color': 'rgb(42, 64, 52)'},
            {'name': '冬日', 'chat_display': 2, 'custom_css': ''},
        ]})
    if path.startswith('/ext/'):
        return route.fulfill(path=ROOT / path.removeprefix('/ext/'))
    route.abort()


def check_switch_palette(page):
    # Only font switches have a different fill from their selected tab.
    assert page.locator('.panel').evaluate("""(panel, fontControlFill) => {
        const tab = getComputedStyle(panel.querySelector('nav .on'));
        const heading = panel.querySelector('.typography .line b');
        const activeFill = heading ? fontControlFill : tab.backgroundColor;
        // The state label keeps the stronger text color, independently of the track.
        const accent = getComputedStyle(heading || panel.querySelector('.search svg, .tune output')).color;
        const knob = heading ? 'rgb(255, 255, 255)' : tab.color;
        const switches = [...panel.querySelectorAll('input[role="switch"]')];
        return switches.length > 0 && switches.every(input => {
            const label = getComputedStyle(input.nextElementSibling, '::after');
            const track = getComputedStyle(input).backgroundColor;
            const thumb = getComputedStyle(input, '::after').backgroundColor;
            return input.checked
                ? track === activeFill && label.color === accent && thumb === knob
                : track !== activeFill && label.color !== accent;
        });
    }""", FONT_CONTROL_FILL)


def check_sliders(page):
    assert page.locator('.slider input').evaluate_all("""items => items.length && items.every(el => {
        const style = getComputedStyle(el);
        const percent = 100 * (el.value - el.min) / (el.max - el.min);
        return style.appearance === 'none' && style.backgroundSize.endsWith(' 3px') && el.offsetHeight >= 36
            && Math.abs(parseFloat(style.getPropertyValue('--progress')) - percent) < 0.001
            && el.parentElement.querySelector('output').textContent === el.value;
    })""")
    assert page.locator('.step').evaluate_all("""items => items.length && items.every(el =>
        el.offsetWidth >= 36 && el.offsetHeight >= 36 && el.querySelector('svg').getBoundingClientRect().width <= 15
    )""")


def check_compact_rows(page):
    # These fixtures have one or two lines. Longer names must still be able to grow.
    assert page.locator('.rows .row').evaluate_all("""rows => rows.length && rows.every(row => {
        const preview = row.querySelector('[data-do="preview"]');
        const title = getComputedStyle(row.querySelector('.info b'));
        return row.offsetHeight === 48 && getComputedStyle(row).marginBottom === '5px'
            && title.fontWeight === (row.dataset.do === 'bind' ? '600' : '500')
            && title.fontSize === (row.dataset.do === 'bind' ? '15px' : '14px')
            && row.scrollHeight <= row.clientHeight && row.scrollWidth <= row.clientWidth
            && (!preview || preview.offsetHeight === row.clientHeight);
    })""")


def check_day_palette(page):
    # Use an active character so the badge and the current-card edge are both visible.
    for tab, fill, edge, ink, selector in [
        (0, 'rgb(76, 163, 148)', 'rgb(40, 132, 118)', 'rgb(17, 117, 104)', '[data-do="import"]'),
        (1, 'rgb(224, 109, 142)', 'rgb(190, 78, 112)', 'rgb(173, 63, 98)', '.info em'),
    ]:
        page.locator(f'nav [data-value="{tab}"]').tap()
        for item in ['nav .on', selector]:
            assert page.locator(item).evaluate('el => getComputedStyle(el).backgroundColor') == fill
        assert page.locator('.rows .row.active').evaluate("""(row,[edge, ink]) =>
            getComputedStyle(row).boxShadow.includes(edge) &&
            getComputedStyle(row.querySelector('b')).color === ink
        """, [edge, ink])
    check_switch_palette(page)
    page.locator('nav [data-value="2"]').tap()
    orange = 'rgb(211, 128, 72)'
    assert page.locator('nav .on').evaluate('el => getComputedStyle(el).backgroundColor') == orange
    assert page.locator('.tune .slider input').evaluate_all("""(items, fill) =>
        items.length === 3 && items.every(el => getComputedStyle(el).backgroundImage.includes(fill))
    """, orange)


def verify(browser, fallback):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    if fallback:
        page.add_init_script('delete HTMLElement.prototype.showPopover; delete HTMLElement.prototype.hidePopover;')
    page.route('**/*', serve)
    page.goto('http://localhost/')
    badge = page.locator('#jiji-wardrobe-open .jj-theme-icon')
    assert badge.evaluate("""el => {
        const s = getComputedStyle(el);
        return el.offsetWidth === 42 && el.offsetHeight === 42 && s.borderRadius === '50%'
            && s.backgroundColor === 'rgb(255, 250, 240)';
    }""")
    assert page.locator('#jiji-wardrobe-wand .jj-theme-icon').bounding_box()['width'] == 22
    page.locator('#jiji-wardrobe-open').tap()
    assert page.locator('html').bounding_box()['height'] == 0

    def tap(action, value=None):
        suffix = '' if value is None else f'[data-value="{value}"]'
        page.locator(f'button[data-do="{action}"]{suffix}').tap()

    panel = page.get_by_role('dialog')
    def check_margins():
        width = page.viewport_size['width']
        if width <= 560:
            box = panel.bounding_box()
            assert box['x'] == 8 and box['width'] == width - 16

    check_margins()
    version = page.locator('header .version')
    assert version.inner_text() == 'v' + json.loads((ROOT / 'manifest.json').read_text())['version']
    title = page.locator('header h1').bounding_box()
    assert version.bounding_box()['y'] >= title['y'] + title['height']
    assert page.locator('nav button').all_text_contents() == ['美化库', '角色绑定', '头像', '字体库']
    assert page.locator('nav button svg[aria-hidden="true"]').count() == 4
    assert page.locator('nav button').evaluate_all('items => items.every(el => el.offsetHeight === 41)')
    check_compact_rows(page)
    title_node = page.locator('.themeRow .info b').last
    original_title = title_node.text_content()
    title_node.evaluate("el => el.textContent = '长名称测试'.repeat(9)")
    assert page.locator('.themeRow').last.evaluate('el => el.offsetHeight > 48 && el.scrollHeight <= el.clientHeight')
    title_node.evaluate('(el, title) => el.textContent = title', original_title)
    font_tab = page.locator('nav button[data-value="3"]')
    assert font_tab.get_attribute('aria-pressed') == 'false'
    idle_fill = font_tab.evaluate('el => getComputedStyle(el).backgroundColor')
    assert idle_fill == 'rgb(237, 227, 251)'
    # Artwork is decorative. Tapping it still applies the theme, and all
    # preview targets stay in one column even next to the longer active label.
    assert page.locator('.themeRow').evaluate_all("""rows => {
        const previews = rows.map(row => row.querySelector('[data-do="preview"]').getBoundingClientRect().x);
        return rows.length === 3 && new Set(previews).size === 1 && rows.every(row => {
            const sticker = row.querySelector('.sticker[aria-hidden="true"]');
            const r = sticker.getBoundingClientRect();
            const target = row.getRootNode().elementFromPoint(r.x + r.width/2, r.y + r.height/2);
            return r.width > 0 && target === row.querySelector('[data-do="apply"]');
        });
    }""")
    sticker_style = page.locator('.themeRow .sticker').nth(1).get_attribute('style')
    # Follow the system until the first explicit choice, then restore that
    # choice through the same account settings as bindings and avatars.
    mode = page.locator('header [data-do="panelMode"]')
    def check_mode(dark):
        key = '切换到日间模式' if dark else '切换到夜间模式'
        page.get_by_role('button', name=key).wait_for()
        assert mode.get_attribute('aria-label') == key
        assert panel.evaluate('el => getComputedStyle(el).colorScheme') == ('dark' if dark else 'light')
        assert page.evaluate('window.changes === 0 && document.querySelector("#themes").value === "Test"')
        assert page.locator('#chat').evaluate('e => getComputedStyle(e).backgroundColor') == 'rgb(20, 30, 40)'

    check_mode(False)
    page.emulate_media(color_scheme='dark')
    check_mode(True)
    page.locator('#query').fill('春日')
    assert page.locator('.themeRow .sticker').get_attribute('style') == sticker_style
    tap('panelMode')
    check_mode(False)
    assert page.locator('#query').input_value() == '春日'
    page.reload()
    page.locator('#jiji-wardrobe-open').tap()
    check_mode(False)
    tap('panelMode')
    page.emulate_media(color_scheme='light')
    check_mode(True)
    tap('close')
    page.locator('#jiji-wardrobe-open').tap()
    check_mode(True)
    tap('panelMode')
    check_mode(False)
    page.evaluate("""() => SillyTavern.getContext().characters.push(
        {name:'小梨', avatar:'pear_02.webp'}, {name:'月月.PNG', avatar:'moon.png'},
        {name:'夏日', avatar:'summer'}, {name:'', avatar:'rain.png'}
    )""")
    tap('tab', 1)
    check_switch_palette(page)
    check_margins()
    check_compact_rows(page)
    assert page.locator('.rows .info b').all_text_contents() == [
        'Spring.png', '小梨.webp', '月月.PNG', '夏日', 'rain.png']
    assert page.locator('.rows .info small').count() == 0
    for query in ['小梨', '小梨.webp', 'pear_02.webp']:
        page.locator('#query').fill(query)
        assert page.locator('.rows .row').get_attribute('data-value') == 'pear_02.webp'
    page.evaluate('() => SillyTavern.getContext().characters.splice(1)')
    page.locator('#query').fill('spring')
    tap('card', 'spring.png')
    check_compact_rows(page)
    search = page.locator('#bindQuery')
    search.fill('不存在')
    assert page.locator('.rows .row').count() == 0
    search.fill('春 aZu')
    assert page.locator('.rows .row').count() == 1
    tap('bind', '春日 · Azure')
    assert page.locator('#query').input_value() == 'spring'
    assert page.locator('.rows .info b').inner_text() == 'Spring.png'
    assert page.locator('.rows .info small').inner_text() == '春日 · Azure'
    tap('card', 'spring.png')
    assert search.input_value() == ''
    tap('back')

    # Shrinking a theme with a full-width avatar frame used to move the
    # visible photo to the left. Check visual bounds, not CSS layout width.
    def photo():
        r = page.locator('.avatar img').bounding_box()
        return (r['x'] + r['width']/2, r['y'] + r['height']/2, r['width'])

    for layout in ['center', 'right', 'shift', '']:
        page.locator('#chat').evaluate('(e, name) => e.className = name', layout)
        tap('tab', 2)
        x, y, width = photo()
        assert int(page.locator('#field-size').input_value()) == width == 50
        tap('less', 'size')
        assert photo() == (x, y, 49)
        tap('plus', 'x')
        tap('less', 'y')
        tap('less', 'size')
        assert photo() == (x + 1, y - 1, 48)
        tap('reset')
        assert photo() == (x, y, width)
        tap('tab', 1)
    # Container width comes from the actual theme even when the photo is tiny.
    page.locator('#chat').evaluate("e => e.className = 'center'")
    tap('tab', 2)
    tap('target', 'frame')
    assert page.locator('#field-width').input_value() == '390'
    assert page.locator('#field-height').input_value() == '50'
    original = photo()
    tap('less', 'width')
    assert page.locator('#field-width').input_value() == '389'
    assert photo() == original and page.locator('.avatar').bounding_box()['width'] == 389
    tap('target', 'picture')
    tap('plus', 'size')
    assert abs(photo()[2] - 51) < 0.01
    assert page.locator('.avatar img').evaluate("el => getComputedStyle(el).clipPath === 'none'")
    tap('reset')
    tap('target', 'frame')
    tap('reset')
    tap('target', 'picture')
    tap('tab', 1)
    # The old slider displayed 160 for a 337px banner. One minus tap then
    # shrank the whole image to 159px, leaving the surrounding frame exposed.
    page.set_viewport_size({'width': 375, 'height': 752})
    page.locator('#chat').evaluate("e => e.className = 'banner'")
    tap('tab', 2)
    size = page.locator('#field-size')
    x, y, width = photo()
    assert width == 337 and size.input_value() == '337'
    for action, expected in [('less', 336), ('less', 335), ('plus', 336), ('plus', 337), ('plus', 338)]:
        tap(action, 'size')
        check_sliders(page)
        cx, cy, actual = photo()
        assert size.input_value() == str(expected) and abs(actual - expected) < 0.01
        assert abs(x - cx) < 0.01 and abs(y - cy) < 0.01
        assert page.locator('.avatar').bounding_box()['height'] == 210
    tap('reset')
    assert photo() == (x, y, width)
    # Editing the container must leave the photo, outer header and message alone.
    wrapper = page.locator('.mesAvatarWrapper')
    message = page.locator('.mes_text').bounding_box()
    outer = wrapper.bounding_box()
    frame = page.locator('.avatar')
    original_frame = frame.bounding_box()
    tap('less', 'size')
    tap('plus', 'x')
    picture_only = photo()
    assert frame.bounding_box() == original_frame
    tap('target', 'frame')
    window_width = page.locator('#field-width')
    assert window_width.input_value() == '375' and page.locator('#field-height').input_value() == '210'
    assert page.locator('#field-x').input_value() == '0'
    tap('less', 'width')
    tap('less', 'height')
    tap('less', 'x')
    tap('plus', 'y')
    assert wrapper.bounding_box() == outer
    assert frame.bounding_box() == dict(original_frame,width=374,height=209,x=original_frame['x']-1,y=original_frame['y']+1)
    assert all(abs(a-b) < 0.01 for a,b in zip(photo(), picture_only))
    assert page.locator('.mes_text').bounding_box() == message
    assert page.locator('.avatar img').evaluate("el => getComputedStyle(el).clipPath === 'none'")
    tap('side', 'user')
    assert not page.locator('#field-x').count() and page.locator('.tune .warning').count()
    tap('side', 'bot')
    assert window_width.input_value() == '374'
    tap('reset')
    assert frame.bounding_box() == original_frame and photo() == picture_only
    assert page.locator('.avatar img').evaluate("el => getComputedStyle(el).clipPath === 'none'")
    tap('plus', 'x')
    tap('target', 'picture')
    assert size.input_value() == '336'
    tap('reset')
    assert photo() == (x, y, width)
    assert page.locator('.avatar img').evaluate("el => getComputedStyle(el).clipPath === 'none'")
    tap('target', 'frame')
    tap('reset')
    tap('target', 'picture')
    assert photo() == (x, y, width)
    page.set_viewport_size({'width': 760, 'height': 360})
    page.locator('#field-size').evaluate("el => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
    assert size.input_value() == '722'
    check_sliders(page)
    tap('less', 'size')
    assert abs(photo()[2] - 721) < 0.01
    tap('reset')
    tap('tab', 1)
    page.locator('#chat').evaluate("e => e.className = ''")
    for width, height in [(390, 844), (320, 568), (760, 360), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        tap('tab', 2)
        box = panel.bounding_box()
        check_margins()
        assert page.locator('.tune .line').evaluate('el => el.scrollWidth <= el.clientWidth')
        assert page.locator('.headerNote').evaluate('el => el.scrollWidth <= el.clientWidth')
        assert 0 <= box['y'] and abs(box['y'] + box['height'] - height) <= 1
        tap('plus', 'size')
        assert page.locator('.avatar img').bounding_box()['width'] == 51
        assert page.locator('.avatar').bounding_box()['width'] == 50
        tap('reset')
        tap('dock')
        assert panel.bounding_box()['y'] == 0
        tap('dock')
        tap('tab', 1)
    tap('tab', 2)
    assert page.evaluate('document.elementFromPoint(100, 200).closest("#chat") !== null')
    page.locator('#jiji-wardrobe-wand').tap()
    assert page.locator('.tools button').all_text_contents() == ['导入', '多选']
    assert page.locator('footer').is_hidden()
    assert not page.locator('.palette').count()
    with page.expect_file_chooser() as chooser:
        tap('import')
    assert chooser.value.is_multiple()
    tap('multi')
    assert not page.locator('[data-do="preview"]').count()
    check_compact_rows(page)
    tap('pick', '冬日')
    assert page.locator('footer small').inner_text() == '已选 1'
    tap('multi')
    tap('tab', 3)
    controls = page.locator('.preview [role="switch"]')
    assert page.locator('.preview label > span:first-child').all_text_contents() == ['美化原字体', '选中字体跟随全局']
    assert controls.count() == 2 and not page.locator('.sentence').count()
    assert controls.first.bounding_box()['width'] == 32
    assert not controls.first.is_checked() and not controls.last.is_checked()
    for width, height in [(320, 568), (760, 360), (375, 752), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        box = panel.bounding_box()
        check_margins()
        assert abs(box['height'] - height * 0.65) <= 1 and abs(box['y'] + box['height'] - height) <= 1
        assert panel.get_attribute('aria-modal') == 'false'
        assert page.evaluate('document.elementFromPoint(100, 110).closest("#chat") !== null')
        if height >= 752:
            weight = page.locator('#type-weight').bounding_box()
            assert weight['y'] + weight['height'] <= box['y'] + box['height']
        for selector, count in [('nav button', 4), ('.preview .switch', 2), ('.typography', 1), ('.typography .slider', 2)]:
            boxes = page.locator(selector)
            assert boxes.count() == count
            assert boxes.evaluate_all("""items => items.every(el =>
                el.scrollWidth <= el.clientWidth && parseFloat(getComputedStyle(el).borderRadius) > 0
                && parseFloat(getComputedStyle(el).borderWidth) > 0)""")
        assert page.locator('#type-size').bounding_box()['width'] >= 80
        assert page.locator('.typography .slider, .preview .switch').evaluate_all(
            'items => items.length === 4 && items.every(el => el.offsetHeight === 40)')
        assert page.locator('.row.type').evaluate_all("""items => items.length >= 18 && items.every(el => {
            const [name, sample, status] = el.querySelectorAll('b, .sample, .status');
            const [a, b, c] = [name, sample, status].map(n => n.getBoundingClientRect());
            return el.offsetHeight === 38 && a.right < b.left && b.right < c.left
                && a.top < b.bottom && a.bottom > b.top && sample.scrollWidth <= sample.clientWidth
                && name.scrollWidth <= name.clientWidth && el.scrollWidth <= el.clientWidth;
        })""")

    def toggle(index):
        controls.nth(index).tap()
        page.locator('.panel:not([inert])').wait_for()

    def use_font(name):
        tap('useFont', name)
        page.locator('.panel:not([inert])').wait_for()
        page.locator('.fontList').evaluate('el => el.scrollTop = 0')

    tap('scope', 1)
    use_font('得意黑')
    tap('scope', 0)
    assert '得意黑' in page.locator('.fontStatus').inner_text()
    use_font('霞鹜文楷')

    # Read the actual moon path before switching the icon to the sun.
    moon_fill, moon_stroke = mode.locator('svg path').evaluate(
        'el => [getComputedStyle(el).fill, getComputedStyle(el).stroke]')
    assert font_tab.get_attribute('aria-pressed') == 'true'
    assert moon_fill not in (idle_fill, moon_stroke)
    assert moon_fill == 'rgb(200, 181, 245)'
    for dark in (False, True):
        assert panel.evaluate("el => el.classList.contains('dark')") == dark
        assert panel.evaluate('''(root, [expected, controlFill]) => {
            const tab = getComputedStyle(root.querySelector('nav button[data-value="3"][aria-pressed="true"]'));
            const rows = ['.fontList .segments .on', '.type.active'];
            const marker = getComputedStyle(root.querySelector('.catalog .on'), '::after');
            const sliders = [...root.querySelectorAll('.typography input[type="range"]')];
            if (sliders.length !== 2 || !sliders.every(el =>
                getComputedStyle(el).backgroundImage.includes(controlFill))) return false;
            return tab.backgroundColor === expected && marker.backgroundColor === expected && rows.every(selector => {
                const row = root.querySelector(selector);
                return getComputedStyle(row).backgroundColor === expected &&
                    [row, ...row.querySelectorAll('b,.sample,.status')].every(e => getComputedStyle(e).color === tab.color);
            });
        }''', [moon_fill, FONT_CONTROL_FILL])
        tap('panelMode')
    assert not controls.first.is_checked() and not controls.last.is_checked()
    toggle(0)
    assert controls.first.is_checked() and not controls.last.is_checked()
    check_switch_palette(page)
    tap('panelMode')
    check_switch_palette(page)
    tap('panelMode')
    assert 'font-family' not in page.locator('#jiji-font-styles').text_content()
    toggle(0)
    assert '霞鹜文楷' in page.locator('.fontStatus').inner_text()
    # The active local face must survive both directions of the scope toggle.
    def family(selector):
        return page.locator(selector).evaluate('e => getComputedStyle(e).fontFamily')

    chat_font = family('#chat .mes_text p')
    assert 'JijiWardrobe' in chat_font
    original_ui = {selector: family(selector) for selector in ['body', '#send_textarea', '#themes']}
    assert all('JijiWardrobe' not in name for name in original_ui.values())
    toggle(1)
    assert not controls.first.is_checked() and controls.last.is_checked()
    assert '霞鹜文楷' in page.locator('.fontStatus').inner_text()
    assert family('#chat .mes_text p') == chat_font
    assert all(family(selector) == chat_font for selector in original_ui)
    tap('scope', 1)
    assert controls.first.is_checked() and '得意黑' in page.locator('.preview').inner_text()
    tap('scope', 0)
    toggle(0)
    assert controls.first.is_checked() and controls.last.is_checked()
    check_switch_palette(page)
    assert 'JijiWardrobe' not in family('#chat .mes_text p')
    assert all(family(selector) == name for selector, name in original_ui.items())
    toggle(0)
    chat_font = family('#chat .mes_text p')
    assert 'JijiWardrobe' in chat_font and family('body') == chat_font
    toggle(1)
    assert '霞鹜文楷' in page.locator('.fontStatus').inner_text()
    assert family('#chat .mes_text p') == chat_font
    assert all(family(selector) == name for selector, name in original_ui.items())
    for key, prop in [('size', 'fontSize'), ('weight', 'fontWeight')]:
        tap('heavier', key)
        check_sliders(page)
        expected = int(page.locator('#type-' + key).input_value())
        actual = page.locator('#chat .mes_text p').evaluate('(el, prop) => parseFloat(getComputedStyle(el)[prop])', prop)
        assert actual == expected and family('#chat .mes_text p') == chat_font
    # Only the multi-select screen keeps a footer. Importing local fonts
    # reveals the second action on the same row as the catalog tabs.
    assert page.locator('footer').count() == 0
    assert page.locator('.fontActions button').all_text_contents() == ['导入字体']
    with page.expect_file_chooser() as chooser:
        tap('fontImport')
    assert chooser.value.is_multiple()
    chooser.value.set_files([ROOT / 'fonts/wk-sample.woff2', ROOT / 'fonts/round-sample.woff2'])
    page.get_by_text('已导入 2 款字体').wait_for()
    tap('back')
    bar = page.locator('.catalog')
    assert bar.locator('button').all_text_contents() == ['内置字体 18', '热门在线 8', '导入字体', '多选']
    assert bar.locator('[aria-pressed="true"]').get_attribute('data-value') == '0'
    for width, height in [(320, 568), (354, 680), (355, 780), (361, 780), (375, 752), (760, 360), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        bar.evaluate("el => el.scrollIntoView({block:'start'})")
        assert bar.evaluate('''el => {
            const bounds = el.getBoundingClientRect();
            const first = getComputedStyle(el.querySelector('button'));
            let prev = bounds.left;
            return [...el.querySelectorAll('button')].every(button => {
                const r = button.getBoundingClientRect();
                const style = getComputedStyle(button);
                const fits = r.left >= prev && r.right <= bounds.right + 0.5
                    && r.top === bounds.top && r.bottom === bounds.bottom && r.height >= 44
                    && style.color === first.color && style.fontWeight === first.fontWeight
                    && style.fontSize === first.fontSize && style.lineHeight === first.lineHeight
                    && button.scrollWidth <= button.clientWidth;
                prev = r.right;
                return fits;
            });
        }'''), width
    # Hiding multi-select on the online tab must not shift the category buttons.
    def tab_positions():
        return bar.locator('[data-do="catalog"]').evaluate_all(
            'items => items.map(el => [el.offsetLeft, el.offsetWidth])')
    positions = tab_positions()
    tap('catalog', 1)
    assert bar.locator('[aria-pressed="true"]').get_attribute('data-value') == '1'
    assert tab_positions() == positions
    assert page.locator('.fontActions button').all_text_contents() == ['导入字体']
    tap('catalog', 0)
    tap('multi')
    assert page.locator('footer button').all_text_contents() == ['全选', '删除', '取消']
    tap('pick', 'wk-sample')
    assert page.locator('footer small').inner_text() == '已选 1'
    tap('multi')
    tap('multi')
    tap('all')
    tap('delete')
    tap('confirmDelete')
    page.locator('.panel:not([inert]) .catalog').wait_for()
    assert page.locator('.fontActions button').all_text_contents() == ['导入字体']
    assert page.locator('.type').count() == 18
    assert page.locator('footer').count() == 0
    tap('tab', 0)
    # Preview styles the actual message without changing ST settings or draft.
    page.locator('#query').fill('日')
    page.evaluate("""() => {
        window.message = document.querySelector('.mes');
        document.querySelector('#chat').scrollTop = 75;
        document.documentElement.style.setProperty('--SmartThemeBodyColor', 'rgb(15, 22, 25)');
    }""")
    original = page.locator('#jiji-font-styles').text_content()
    saves = page.evaluate('window.saves')
    chat = page.locator('#chat')
    for width, height in [(320, 568), (760, 360), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        assert page.locator('.tools').evaluate('e => e.scrollWidth <= e.clientWidth')
        buttons = page.locator('.themeRow').first.locator('button')
        assert buttons.all_text_contents() == ['预览', '应用']
        tap('preview', '春日 · Azure')
        page.locator('.liveBar .primary:enabled').wait_for()
        check_margins()
        assert page.evaluate('window.message === document.querySelector(".mes")')
        assert page.evaluate('window.changes === 0 && document.querySelector("#themes").value === "Test"')
        assert page.evaluate('window.saves') == saves
        assert page.evaluate('document.elementFromPoint(100, 200).closest("#chat") !== null')
        assert page.locator('body.bubblechat.rounded-avatars #send_form.compact').count() == 1
        assert chat.evaluate('e => getComputedStyle(e).backgroundColor') == 'rgb(40, 90, 85)'
        assert chat.evaluate('e => getComputedStyle(e).color') == 'rgb(42, 64, 52)'
        assert page.locator('.liveBar').evaluate('e => e.scrollWidth <= e.clientWidth')
        assert panel.bounding_box()['height'] < 65
        tap('movePreview')
        assert panel.bounding_box()['y'] > height/2
        tap('movePreview')
        assert panel.bounding_box()['y'] < 30
        tap('back')
        assert chat.evaluate('e => e.scrollTop') == 75
        assert page.locator('#query').input_value() == '日'
        assert page.locator('#send_textarea').input_value() == '未发送的草稿'
        assert chat.evaluate('e => getComputedStyle(e).backgroundColor') == 'rgb(20, 30, 40)'
        assert chat.evaluate('e => getComputedStyle(e).color') == 'rgb(15, 22, 25)'
        assert page.locator('#jiji-font-styles').text_content() == original
        assert not page.locator('body.bubblechat, body.rounded-avatars, #send_form.compact').count()

    tap('preview', '冬日')
    page.locator('body.documentstyle').wait_for(state='attached')
    page.keyboard.press('Escape')
    assert not page.locator('body.documentstyle').count()
    tap('preview', '冬日')
    page.evaluate('switchChat()')
    assert not page.locator('.liveBar, body.documentstyle').count()
    tap('preview', '春日 · Azure')
    tap('apply', '春日 · Azure')
    assert page.evaluate('window.changes === 1 && document.querySelector("#themes").value === "春日 · Azure"')
    assert panel.count() == 0
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 2)
    tap('close')
    assert panel.count() == 0
    page.locator('#jiji-wardrobe-open').tap()
    tap('close')
    page.close()
    print('PASS mobile panel', 'fixed fallback' if fallback else 'popover')


def verify_frame(browser):
    """The frame and image adjust independently. Header art and metadata stay fixed."""
    page = browser.new_page(viewport={'width': 375, 'height': 752}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    page.route('**/*', serve)
    page.route('http://localhost/', lambda route: route.fulfill(content_type='text/html', body=HTML
        .replace('characters:[', 'characterId:0, characters:[')
        .replace('<div class="avatar">', '<span class="badge">12</span><div class="avatar">')
        .replace('</style>', """
            .mesAvatarWrapper {position:relative; width:300px; left:50%; translate:-50% 0;
                transform:translateY(4px); transform-origin:top left}
            .badge {position:absolute; right:0}
            .avatar {width:70px; height:70px; overflow:hidden;
                border-radius:50%; transform-origin:top left; transform:translateX(5px)}
            .avatar img {position:absolute; left:-15px; top:-15px; width:100px; height:100px;
                background:linear-gradient(90deg, red 0 33%, lime 33% 67%, blue 67%)}
            .mesAvatarWrapper::before {content:"Heading"; display:block}
            .flat .mesAvatarWrapper {display:contents}
        </style>""", 1)))

    def tap(action, value):
        page.locator(f'button[data-do="{action}"][data-value="{value}"]').tap()

    def rect(selector):
        return page.locator(selector).bounding_box()

    page.goto('http://localhost/')
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 2)
    header = rect('.mesAvatarWrapper')
    initial = rect('.avatar')
    badge = rect('.badge')
    center = (initial['x'] + 35, initial['y'] + 35)
    picture = rect('.avatar img')

    def visible(dx, dy=0):
        return page.evaluate("""([x,y]) => document.elementFromPoint(x,y) === document.querySelector('.avatar img')""",
                             [center[0]+dx, center[1]+dy])

    expected = initial.copy()

    def slide(key, value):
        field = page.locator('#field-' + key)
        field.evaluate("""(el, value) => {
            el.value = value;
            el.dispatchEvent(new Event('input', {bubbles:true}));
        }""", value)
        assert field.input_value() == str(value)
        assert rect('.badge') == badge and rect('.mesAvatarWrapper') == header, (rect('.badge'),badge,rect('.mesAvatarWrapper'),header)
        expected[key] = value + (initial[key] if key in ['x','y'] else 0)
        assert rect('.avatar img') == picture and rect('.avatar') == expected, (rect('.avatar img'),rect('.avatar'),expected)
        check_sliders(page)

    assert visible(-25) and visible(25) and not visible(40)
    assert page.locator('.target button').all_text_contents() == ['头像图片', '头像容器']
    tap('target', 'frame')
    assert page.locator('#field-width').input_value() == '70'
    assert page.locator('#field-height').input_value() == '70'
    slide('width', 94)
    assert visible(40)
    slide('width', 40)
    slide('x', 15)
    assert visible(-10) and visible(10) and not visible(-25) and not visible(25)
    slide('x', 30)
    assert visible(25) and not visible(-10)
    slide('height', 30)
    slide('y', 20)
    assert visible(15, 10) and not visible(15, 20)
    slide('y', 10)
    assert visible(15, -20) and not visible(15, 10)
    page.locator('[data-toggle="personal"]').tap()
    slide('x', 0)
    assert visible(-25, -10) and not visible(25, -10)
    page.reload()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 2)
    assert rect('.avatar img') == picture and rect('.avatar') == expected
    assert visible(-25, -10) and not visible(25, -10)
    page.locator('[data-toggle="personal"]').tap()
    assert visible(25, -10) and not visible(-25, -10)
    tap('plus', 'x')
    tap('plus', 'size')
    assert abs(rect('.avatar img')['width'] - 101) < 0.01
    assert visible(25, -10) and not visible(-25, -10)
    page.locator('[data-do="reset"]').tap()
    assert rect('.avatar img') == picture and not visible(-25, -10)
    tap('target', 'frame')
    page.locator('[data-do="reset"]').tap()
    assert rect('.avatar img') == picture and visible(-25) and visible(25) and not visible(40)
    # The theme can combine clip-path and a custom mask. Both should survive unchanged.
    page.locator('#chat').evaluate("el => el.className = 'flat'")
    page.locator('.avatar img').evaluate("""el => {
        el.style.clipPath = 'circle(48%)';
        el.style.mask = 'linear-gradient(black,transparent) center / 90% 90% no-repeat';
    }""")
    picture = rect('.avatar img')
    header = rect('.mesAvatarWrapper')
    badge = rect('.badge')
    initial = rect('.avatar')
    expected = initial.copy()
    slide('width', 40)
    assert page.locator('.avatar img').evaluate("""el => getComputedStyle(el).clipPath === 'circle(48%)'
        && getComputedStyle(el).maskSize === '90% 90%'""")
    page.close()
    print('PASS avatar frame isolation, persistence and independent resets')


def verify_ornaments(browser):
    """A separate sphere on the header and a relative outline on the container."""
    page = browser.new_page(viewport={'width':375, 'height':812}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    page.route('**/*', serve)
    css = """
        #chat {--portrait:140px}
        .mesAvatarWrapper {position:relative; width:100%; height:260px}
        .mesAvatarWrapper .avatar {position:absolute!important; width:var(--portrait)!important;
            height:var(--portrait)!important; left:40px!important; top:26px!important; border-radius:50%}
        .mesAvatarWrapper .avatar img {width:100%!important; height:100%!important; border-radius:50%}
        .mesAvatarWrapper::after {content:""; position:absolute; width:70px; height:70px;
            left:50px; top:86px; background:radial-gradient(white,transparent) center/70px 70px; border-radius:50%}
        .mesAvatarWrapper .avatar::before {content:""; position:absolute; left:-10%; top:-10%;
            width:120%; height:120%; border-radius:50%; box-shadow:0 0 2px black}
        @media (min-width:500px) {#chat {--portrait:180px}}
    """
    page.route('http://localhost/',lambda route: route.fulfill(content_type='text/html',
        body=HTML.replace('#chat {background:rgb(20, 30, 40);}',css)
            .replace('characters:[', 'characterId:0, characters:[')
            .replace('<div class="avatar">','<div class="mesIDDisplay">#893</div><div class="avatar">')))

    def tap(action, value=None):
        key = '' if value is None else f'[data-value="{value}"]'
        page.locator(f'button[data-do="{action}"]{key}').tap()

    def bounds(node, pseudo=None):
        return page.locator(node).evaluate("""(el, ps) => {
            const s = getComputedStyle(el, ps);
            return [s.width,s.height,s.left,s.top].map(parseFloat);
        }""", pseudo)

    def slide(key, value):
        page.locator('#field-'+key).evaluate("""(el,v) => {
            el.value = v;
            el.dispatchEvent(new Event('input',{bubbles:true}));
        }""",value)

    def verify_link():
        assert bounds('.avatar') == [210,210,55,36], bounds('.avatar')
        assert bounds('.mesAvatarWrapper','::after') == [105,105,70,126], bounds('.mesAvatarWrapper','::after')
        assert bounds('.avatar','::before') == [252,252,-21,-21], bounds('.avatar','::before')
        assert page.locator('.mesAvatarWrapper').evaluate(
            "el=>getComputedStyle(el,'::after').backgroundSize === '105px 105px'")
        assert page.locator('.avatar img').bounding_box() == photo
        assert page.locator('.mesIDDisplay').bounding_box() == badge
        assert page.locator('.mesAvatarWrapper').bounding_box() == header

    page.goto('http://localhost/')
    page.locator('#jiji-wardrobe-open').tap()
    check_day_palette(page)
    tap('target','frame')
    photo = page.locator('.avatar img').bounding_box()
    badge = page.locator('.mesIDDisplay').bounding_box()
    header = page.locator('.mesAvatarWrapper').bounding_box()
    assert page.locator('[data-toggle="followDecor"]').is_checked()
    check_switch_palette(page)
    assert page.locator('[data-field]').evaluate_all('items=>items.map(e=>e.valueAsNumber)') == [140,140,40,26]
    for name,value in [('width',210),('height',210),('x',55),('y',36)]:
        slide(name,value)
    verify_link()
    page.locator('[data-toggle="followDecor"]').tap()
    assert bounds('.mesAvatarWrapper','::after') == [70,70,50,86]
    assert bounds('.avatar','::before') == [168,168,-29,-24]
    page.locator('[data-toggle="followDecor"]').tap()
    verify_link()
    tap('target','decor')
    assert page.locator('#field-width').input_value() == '105'
    tap('plus','width')
    assert bounds('.mesAvatarWrapper','::after') == [106,105,70,126]
    tap('decoration','inner-before')
    tap('plus','y')
    assert bounds('.avatar','::before') == [252,252,-21,-20]
    tap('reset')
    tap('decoration','outer-after')
    assert page.locator('#field-width').input_value() == '106'
    tap('reset')
    verify_link()
    page.reload()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab',2)
    tap('target','frame')
    verify_link()
    page.set_viewport_size({'width':640,'height':380})
    page.wait_for_function("getComputedStyle(document.querySelector('.avatar')).width === '250px'")
    assert page.locator('#field-width').input_value() == '250'
    page.set_viewport_size({'width':320,'height':568})
    page.wait_for_function("getComputedStyle(document.querySelector('.avatar')).width === '210px'")
    tap('target','decor')
    assert page.locator('.tune .line,.tune .segments').evaluate_all(
        'boxes=>boxes.every(el=>el.scrollWidth <= el.clientWidth)')
    tap('target','frame')
    # Live theme edits must be remeasured, with only the 70px adjustment reapplied.
    page.locator('#custom-style').evaluate("el=>el.textContent += '#chat {--portrait:200px!important}'")
    page.wait_for_function("getComputedStyle(document.querySelector('.avatar')).width === '270px'")
    tap('reset')
    assert bounds('.avatar') == [200,200,40,26]
    assert bounds('.mesAvatarWrapper','::after') == [70,70,50,86]
    assert page.locator('#custom-style').text_content().startswith(css)
    assert page.locator('#jiji-avatar-styles').text_content() == ''
    page.close()
    print('PASS theme container and independent inner/outer ornament tracking')


def verify_ink(browser):
    page = browser.new_page(viewport={'width': 376, 'height': 770}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', serve)
    page.goto('http://localhost/')

    def tap(action, value=None):
        suffix = '' if value is None else f'[data-value="{value}"]'
        page.locator(f'button[data-do="{action}"]{suffix}').tap()

    def style(selector, prop='color'):
        return page.locator(selector).first.evaluate('(el, prop) => getComputedStyle(el)[prop]', prop)

    def chat():
        page.add_style_tag(content="""
        #chat .mes_text p {color:#112233!important}
        .mes_text q,.mes_text blockquote {color:#885533}
        .mes_text em,.mes_text i {color:#221144}
        .mes_text q em {color:inherit}
        """)
        page.locator('.mes_text').evaluate("""el => el.innerHTML =
            '<p>正文 <q>对白</q><em>心声</em><i>斜体</i><q><em><span>嵌套</span></em></q></p>' +
            '<blockquote><p>整段引用</p></blockquote><pre><code><i>代码</i></code></pre>' +
            '<i class="fa-solid">图标</i><a href="#"><em>链接</em></a>'""")

    chat()
    original = page.locator('.mes_text').inner_html()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 3)
    tap('heavier', 'size')
    size = style('.mes_text p', 'fontSize')
    assert page.locator('.typography .line').evaluate('''el => {
        const a = getComputedStyle(el.querySelector('.inkOpen'));
        const b = getComputedStyle(el.querySelector('[data-do="resetType"]'));
        return a.backgroundColor === 'rgba(0, 0, 0, 0)' && a.backgroundColor === b.backgroundColor
            && a.color === b.color && a.fontSize === b.fontSize && a.fontWeight === b.fontWeight;
    }''')
    tap('inkOpen')
    assert page.locator('[data-do="inkColor"][data-value="inherit"]').inner_text() == '沿用默认'
    page.evaluate("""() => {
        document.querySelector('#send_form').insertAdjacentHTML('beforeend','<q id="outside">界面</q>');
    }""")
    outside = style('#outside')
    page.locator('.mes_text').evaluate("""el => el.insertAdjacentHTML('beforeend',
        '<p class="long"><q>这是一段会在手机上自动换行的对白。这一段话也要好好地显示在聊天里。</q></p>')""")
    tap('inkPage', 'letters')
    assert page.locator('.inkLetters button').count() == 17
    assert page.locator('[data-do="inkMark"][data-value="inherit"]').inner_text() == '沿用默认'
    for mark in page.locator('.inkLetters button').evaluate_all('els => els.map(el=>el.dataset.value)'):
        tap('inkMark', mark)
        assert style('.mes_text q') == style('[data-example="quote"]')
        assert style('#outside') == outside and style('#outside', 'backgroundImage') == 'none'
        assert style('a em') == 'rgb(34, 17, 68)' and style('pre i') == 'rgb(34, 17, 68)'
        assert page.locator('p.long').evaluate('el=>el.scrollWidth <= el.clientWidth + 1'), mark
        if mark.startswith('wax'):
            assert style('.mes_text q', 'backgroundRepeat') == 'repeat-x'
            assert style('blockquote p', 'backgroundImage').startswith('url("data:image/svg+xml')
        if mark == 'brush':
            assert style('q', 'borderImageSource').startswith('url("data:image/svg+xml')
            assert style('q', 'borderImageSource') == style('blockquote p', 'borderImageSource')
            assert style('blockquote', 'borderImageSource') == 'none'
            assert style('q') == 'rgb(136, 85, 51)'
    tap('inkMark', 'brush')
    tap('inkPage', 'colors')
    assert page.locator('.inkLayers .on').inner_text() == '手涂底色'
    page.locator('#inkHex').fill('#af67caff')
    page.locator('#inkHex').blur()
    page.locator('#inkAlpha').press('Home')
    assert '%23af67ca00' in style('q', 'borderImageSource') and style('q') == 'rgb(136, 85, 51)'
    for _ in range(5):
        page.locator('#inkAlpha').press('PageUp')
    tap('inkColor', '#f2a8c5')
    assert '%23f2a8c580' in style('q', 'borderImageSource')
    tap('inkLayer', 'Color')
    tap('inkColor', '#237969')
    assert style('q') == 'rgb(35, 121, 105)' and '%23f2a8c580' in style('q', 'borderImageSource')
    tap('inkLayer', 'BrushColor')
    assert page.locator('#inkHex').input_value() == '#F2A8C580'
    tap('inkTarget', 'italic')
    assert not page.locator('.inkLayers').is_visible()
    tap('inkPage', 'letters')
    tap('inkMark', 'brush')
    tap('inkPage', 'colors')
    page.locator('#inkHex').fill('#7842ff66')
    page.locator('#inkHex').blur()
    assert '%237842ff66' in style('p em', 'borderImageSource') and '%23f2a8c580' in style('q', 'borderImageSource')
    assert style('p em', 'borderImageSource') == style('[data-example="italic"]', 'borderImageSource')
    tap('inkReset')
    assert not page.locator('.inkLayers').is_visible()
    assert style('q','borderImageSource') == 'none' and style('p em','borderImageSource') == 'none'
    tap('inkTarget', 'quote')
    tap('inkPage', 'letters')
    tap('inkMark', 'sugar')
    tap('inkTarget', 'italic')
    tap('inkMark', 'waxRose')
    assert style('p em', 'backgroundRepeat') == 'repeat-x'
    tap('inkTarget', 'quote')
    tap('inkPage', 'colors')
    tap('inkColor', '#237969')
    tap('inkColor', 'inherit')
    assert style('.mes_text q') == 'rgb(255, 248, 237)'
    assert style('p em', 'backgroundRepeat') == 'repeat-x'
    tap('inkReset')
    assert style('p em', 'backgroundImage') == 'none' and style('.mes_text q') == 'rgb(136, 85, 51)'
    page.locator('p.long').evaluate('el => el.remove()')
    assert page.locator('.inkSwatches button').count() == 18
    assert page.locator('#inkPad').is_visible()
    tap('inkColor', '#b34063')
    alpha = page.locator('#inkAlpha')
    alpha.press('Home')
    assert page.locator('#inkAlphaText').inner_text() == '0%'
    assert style('q') == 'rgba(179, 64, 99, 0)' and style('p em') == 'rgb(34, 17, 68)'
    for _ in range(5):
        alpha.press('PageUp')
    assert page.locator('#inkHex').input_value() == '#B3406380'
    tap('inkColor', '#237969')
    assert style('q') == 'rgba(35, 121, 105, 0.5)' and style('blockquote p') == style('q')
    # The two-dimensional selector must respond to real touches and pointer drags.
    pad = page.locator('#inkPad')
    page.locator('#inkHue').press('Home')
    pad.tap(position={'x':100,'y':20})
    selected = page.locator('#inkHex').input_value()
    assert selected.endswith('80') and selected != '#23796980'
    box = pad.bounding_box()
    page.mouse.move(box['x'] + 50, box['y'] + 30)
    page.mouse.down()
    page.mouse.move(box['x'] + box['width'] + 8, box['y'] - 6, steps=8)
    assert style('q') == 'rgba(255, 0, 0, 0.5)'
    page.mouse.up()
    tap('inkPage', 'frames')
    assert page.locator('.inkFrames button').count() == 12
    tap('inkPage', 'colors')
    assert page.locator('#inkHex').input_value() == '#FF000080'
    page.locator('#inkHex').fill('#5988cc44')
    page.locator('#inkHex').blur()
    assert alpha.input_value() == '27'
    assert style('q') == style('[data-example="quote"]')
    tap('inkColor', '#237969')
    assert page.locator('#inkHex').input_value() == '#23796944'
    alpha.press('End')
    tap('inkColor', '#b34063')
    tap('inkPage', 'frames')
    # A wrapping q and a multi-paragraph blockquote each have one outer box.
    page.locator('.mes_text').evaluate("""el => el.insertAdjacentHTML('beforeend',
        '<p class="long"><q>一行放不下的引语。<br>换行后仍然连在一起。' +
        '不应该把每一行分别装进单独的小盒子里。</q></p>' +
        '<blockquote class="long"><p><q>嵌套引语</q></p><p>第二段</p></blockquote>')""")
    for mark in page.locator('.inkFrames button').evaluate_all('els => els.map(el=>el.dataset.value)'):
        tap('inkMark', mark)
        assert page.locator('p.long q, blockquote.long').evaluate_all('''els => els.length === 2 && els.every(el => {
            const s = getComputedStyle(el);
            return el.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth + 1 &&
                [s.borderLeftWidth, s.borderRightWidth, s.borderTopWidth, s.borderBottomWidth].every(x=>parseFloat(x)>0)
        })'''), mark
        assert style('blockquote.long q', 'borderTopWidth') == '0px'
        # Gradients scale with the local font size, which differs in the preview.
        image = re.sub(r'[0-9.]+px', 'px', style('q', 'backgroundImage'))
        preview = re.sub(r'[0-9.]+px', 'px', style('[data-example="quote"]', 'backgroundImage'))
        assert image == preview, mark
    page.locator('.mes_text .long').evaluate_all('els=>els.forEach(el=>el.remove())')
    tap('inkPage','marks')
    assert page.locator('.inkGrid button').count() == 20
    # All twenty labels and their previews use the same CSS as the live chat.
    items = page.locator('.inkGrid button span')
    for mark in items.evaluate_all('els => els.map(el => el.parentElement.dataset.value)'):
        tap('inkMark', mark)
        assert page.locator('.inkGrid [aria-pressed="true"]').get_attribute('data-value') == mark
        assert page.locator('q').first.evaluate("""el => {
            const s = getComputedStyle(el);
            return s.backgroundImage !== 'none' || s.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
                s.borderTopStyle !== 'none' || s.boxShadow !== 'none' || s.textShadow !== 'none' ||
                s.textDecorationLine === 'underline';
        }"""), mark
    tap('inkMark', 'wave')
    tap('inkTarget', 'italic')
    tap('inkPage', 'colors')
    page.locator('#inkHex').fill('279')
    page.locator('#inkHex').blur()
    assert page.locator('#inkHex').input_value() == '#227799'
    tap('inkPage', 'marks')
    tap('inkMark', 'frame')
    tap('inkTarget', 'body')
    assert page.locator('.inkGrid').count() == 0
    page.locator('#inkPicker').evaluate("""el => {
        el.value = '#383543';
        el.dispatchEvent(new Event('input', {bubbles:true}));
    }""")
    assert page.locator('#inkHex').input_value() == '#383543'

    def verify_applied():
        assert style('.mes_text p') == 'rgb(56, 53, 67)'
        for selector in ['.mes_text q', 'blockquote p']:
            assert style(selector) == 'rgb(179, 64, 99)'
        for selector in ['q', 'blockquote']:
            assert style(selector, 'textDecorationStyle') == 'wavy'
        for selector in ['p em', 'p i', 'q em span']:
            assert style(selector) == 'rgb(34, 119, 153)'
        assert style('p em', 'borderTopStyle') == 'solid'
        for selector in ['pre i', '.fa-solid', 'a em']:
            assert style(selector) == 'rgb(34, 17, 68)' and style(selector, 'borderTopStyle') == 'none'
        assert page.locator('.mes_text').inner_html() == original

    verify_applied()
    tap('inkTarget', 'quote')
    assert style('[data-example="quote"]', 'textDecorationStyle') == 'wavy'
    assert style('[data-example="italic"]', 'borderTopStyle') == 'solid'
    before = style('.inkPaper', 'backgroundColor')
    tap('inkPaper')
    assert before != style('.inkPaper', 'backgroundColor')
    tap('panelMode')
    assert before == style('.inkPaper', 'backgroundColor')
    for w,h in [(320,568), (760,360), (390,844)]:
        page.set_viewport_size({'width':w, 'height':h})
        assert page.locator('.inkEditor *').evaluate_all('''els => els.every(el =>
            !el.clientWidth || el.scrollWidth <= el.clientWidth + 1)''')
        tap('inkPage', 'letters')
        assert page.locator('.inkNav button,.inkLetters button').evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
        tap('inkPage', 'frames')
        tap('inkMark', 'stars')
        assert page.locator('.inkFrames button').evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
        tap('inkPage', 'marks')
        tap('inkMark', 'note')
        if h >= 480:
            assert page.locator('.inkPaper').bounding_box()['y'] >= page.locator('.inkBar').bounding_box()['y']
        tap('inkMark', 'wave')
        assert style('q', 'textDecorationStyle') == 'wavy'
        tap('inkPage', 'colors')
    page.locator('#themes').select_option('冬日', force=True)
    assert style('q', 'textDecorationLine') == 'none'
    page.locator('#themes').select_option('Test', force=True)
    verify_applied()
    page.reload()
    chat()
    page.wait_for_function('getComputedStyle(document.querySelector("q")).textDecorationStyle === "wavy"')
    verify_applied()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 3)
    tap('inkOpen')
    tap('inkReset')
    assert style('q') == 'rgb(136, 85, 51)' and style('q','textDecorationLine') == 'none'
    assert style('p em','borderTopStyle') == 'none' and style('.mes_text p','fontSize') == size
    tap('inkBack')
    tap('scope', 1)
    tap('inkOpen')
    tap('inkPage', 'marks')
    tap('inkMark', 'line')
    tap('inkPage', 'colors')
    tap('inkColor', '#237969')
    tap('inkBack')
    tap('scope', 0)
    tap('inkOpen')
    assert style('q') == 'rgb(35, 121, 105)' and style('q','textDecorationLine') == 'underline'
    tap('inkPage', 'marks')
    tap('inkMark', 'none')
    assert style('q','textDecorationLine') == 'none' and style('q') == 'rgb(35, 121, 105)'
    tap('inkMark', 'inherit')
    tap('inkPage', 'colors')
    tap('inkColor', 'none')
    assert style('q','textDecorationLine') == 'underline' and style('q') == 'rgb(136, 85, 51)'
    tap('inkColor', 'inherit')
    assert style('q') == 'rgb(35, 121, 105)'
    # Independent translucent colors and a full frame survive a reload.
    tap('inkPage', 'frames')
    tap('inkMark', 'petal')
    tap('inkPage', 'colors')
    colors = {'quote':'#BA3B6080', 'italic':'#333399BB', 'body':'#AA6000CC'}
    for target, value in colors.items():
        tap('inkTarget', target)
        page.locator('#inkHex').fill(value)
        page.locator('#inkHex').blur()
    tap('inkBack')
    page.reload()
    chat()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 3)
    tap('inkOpen')
    for target, value in colors.items():
        tap('inkTarget', target)
        assert page.locator('#inkHex').input_value() == value
    assert 'data:image/svg+xml' in style('q', 'backgroundImage')
    # A different fill for each target survives a reload and does not replace the text color.
    fills = {'quote':'#19995799', 'italic':'#FF754DAA'}
    for target, value in fills.items():
        tap('inkTarget', target)
        tap('inkPage', 'letters')
        tap('inkMark', 'brush')
        tap('inkPage', 'colors')
        page.locator('#inkHex').fill(value)
        page.locator('#inkHex').blur()
    tap('inkBack')
    page.reload()
    chat()
    page.locator('#jiji-wardrobe-open').tap()
    tap('tab', 3)
    tap('inkOpen')
    page.set_viewport_size({'width':320, 'height':568})
    for target, value in fills.items():
        tap('inkTarget', target)
        assert page.locator('#inkHex').input_value() == value
        assert page.locator('.inkPalette, .inkLayers').evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)')
        tap('inkLayer', 'Color')
        assert page.locator('#inkHex').input_value() == colors[target]
    assert not errors, errors
    page.close()
    print('PASS color editor, quote and italic styles, persistence, resets and scope overrides')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        verify_ink(browser)
        verify_frame(browser)
        verify_ornaments(browser)
        for fallback in (False, True):
            verify(browser, fallback)
        browser.close()
