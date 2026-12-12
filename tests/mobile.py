"""Phone regression test for the transformed, zero-height root in SillyTavern 1.19."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = """<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
html { transform:translateZ(0) }
body { position:fixed; margin:0; height:100dvh; width:100%; overflow:hidden; touch-action:none }
#chat { overflow:auto; height:calc(100dvh - 100px) }
.mes { height:1200px }
.avatar { width:50px; height:50px }
</style>
<div id="extensions_settings"></div><div id="extensionsMenu"></div>
<select id="themes" hidden><option>Test</option></select>
<div id="chat"><div class="mes" is_user="false"><div class="mesAvatarWrapper">
<div class="avatar"></div></div></div></div>
<script type="module">
import { init } from '/ext/index.js';
const context = {powerUserSettings:{theme:'Test'}, extensionSettings:{}, characters:[],
    eventSource:{on(){}}, eventTypes:{}, getRequestHeaders:()=>({}), saveSettingsDebounced(){}};
window.SillyTavern = {getContext:()=>context};
init();
</script>"""
MODULES = {
    '/script.js': 'export const is_send_press=false, saveSettings=()=>{};',
    '/scripts/user.js': 'export const getCurrentUserHandle=()=>"test";',
    '/scripts/power-user.js': 'export const getThemeObject=()=>({});',
}


def serve(route):
    path = urlsplit(route.request.url).path
    if path == '/':
        return route.fulfill(content_type='text/html', body=HTML)
    if path in MODULES:
        return route.fulfill(content_type='text/javascript', body=MODULES[path])
    if path == '/api/settings/get':
        return route.fulfill(json={'themes': []})
    if path.startswith('/ext/'):
        return route.fulfill(path=ROOT / path.removeprefix('/ext/'))
    route.abort()


def verify(browser, fallback):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(4000)
    if fallback:
        page.add_init_script('delete HTMLElement.prototype.showPopover; delete HTMLElement.prototype.hidePopover;')
    page.route('**/*', serve)
    page.goto('http://localhost/')
    page.locator('#jiji-wardrobe-open').tap()
    assert page.locator('html').bounding_box()['height'] == 0

    def tap(action, value=None):
        suffix = '' if value is None else f'[data-value="{value}"]'
        page.locator(f'button[data-do="{action}"]{suffix}').tap()

    panel = page.get_by_role('dialog')
    for width, height in [(390, 844), (320, 568), (760, 360), (390, 844)]:
        page.set_viewport_size({'width': width, 'height': height})
        tap('tab', 2)
        box = panel.bounding_box()
        assert 0 <= box['y'] and abs(box['y'] + box['height'] - height) <= 1
        tap('plus', 'size')
        assert page.locator('.avatar').bounding_box()['width'] == 51
        tap('reset')
        tap('dock')
        assert panel.bounding_box()['y'] == 0
        tap('dock')
        tap('tab', 1)
    tap('tab', 2)
    assert page.evaluate('document.elementFromPoint(100, 200).closest("#chat") !== null')
    page.locator('#jiji-wardrobe-wand').tap()
    for tab, action in [(0, 'import'), (3, 'fontImport')]:
        if tab:
            tap('tab', tab)
        assert page.locator('footer').bounding_box()['height'] <= 50
        with page.expect_file_chooser() as chooser:
            tap(action)
        assert chooser.value.is_multiple()
    tap('tab', 2)
    tap('close')
    assert panel.count() == 0
    page.locator('#jiji-wardrobe-open').tap()
    tap('close')
    page.close()
    print('PASS mobile panel', 'fixed fallback' if fallback else 'popover')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for fallback in (False, True):
            verify(browser, fallback)
        browser.close()
