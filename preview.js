// Mirror SillyTavern 1.19's visual theme properties without calling its
// change handlers, writing power_user or replacing the chat DOM.
const colors = {
    main_text_color:'Body', italics_text_color:'Em', underline_text_color:'Underline',
    quote_text_color:'Quote', blur_tint_color:'BlurTint', chat_tint_color:'ChatTint',
    user_mes_blur_tint_color:'UserMesBlurTint', bot_mes_blur_tint_color:'BotMesBlurTint',
    shadow_color:'Shadow', border_color:'Border',
};
const dimensions = {
    blur_strength:['blurStrength', 0, 200], shadow_width:['shadowWidth', 0, 100],
    font_scale:['fontScale', .25, 4], chat_width:['sheldWidth', 1, 100, 'vw'],
};
const flags = {
    fast_ui_mode:'no-blur', waifuMode:'waifuMode', noShadows:'noShadows',
    hideChatAvatars_enabled:'hideChatAvatars', expand_message_actions:'expandMessageActions',
    reduced_motion:'reduced-motion', show_swipe_num_all_messages:'swipeAllMessages',
};
const inverted = {
    timer_enabled:'no-timer', timestamps_enabled:'no-timestamps', timestamp_model_icon:'no-modelIcons',
    message_token_count_enabled:'no-tokenCount', mesIDDisplay_enabled:'no-mesIDDisplay', hotswap_enabled:'no-hotswap',
};

function setVariables(style, theme) {
    for (const [key, suffix] of Object.entries(colors)) {
        const color = theme[key];
        if (typeof color === 'string' && CSS.supports('color', color)) {
            style.setProperty('--SmartTheme' + suffix + 'Color', color, 'important');
        }
    }
    for (const [key, [prop,min,max,unit = '']] of Object.entries(dimensions)) {
        const n = Number(theme[key]);
        if (n >= min && n <= max) style.setProperty('--' + prop, n + unit, 'important');
    }
}

// The original stylesheet and root inline properties can include unsaved edits.
// Leave both intact, and keep a record of just the layout flags that changed.
export function previewStyles(theme) {
    const sheet = document.getElementById('custom-style')?.sheet;
    const disabled = sheet?.disabled;
    const variables = document.createElement('style');
    const custom = document.createElement('style');
    const changed = [];
    const toggle = (node, name, enabled) => {
        if (!node || node.classList.contains(name) === enabled) return;
        node.classList.toggle(name, enabled);
        changed.push([node, name, enabled]);
    };
    const restore = (restoreLayout = true) => {
        variables.remove();
        custom.remove();
        if (sheet) sheet.disabled = disabled;
        if (restoreLayout) {
            for (const [node, name, enabled] of changed) node.classList.toggle(name, !enabled);
        }
    };
    try {
        variables.textContent = ':root{}';
        // Keep @import at the start of its own sheet. Never parse theme text as HTML.
        custom.textContent = typeof theme.custom_css === 'string' ? theme.custom_css : '';
        if (sheet) {
            sheet.disabled = true;
            sheet.ownerNode.after(variables, custom);
        } else document.head.append(variables, custom);
        setVariables(variables.sheet.cssRules[0].style, theme);
        for (const [key, name] of Object.entries(flags)) {
            if (key in theme) toggle(document.body, name, !!theme[key]);
        }
        for (const [key, name] of Object.entries(inverted)) {
            if (key in theme) toggle(document.body, name, !theme[key]);
        }
        for (const [key, names] of [['chat_display',['bubblechat','documentstyle']],
            ['avatar_style',['big-avatars','square-avatars','rounded-avatars']]]) {
            if (key in theme) names.forEach((name,i) => toggle(document.body, name, Number(theme[key]) === i + 1));
        }
        if ('compact_input_area' in theme) toggle(document.getElementById('send_form'), 'compact', !!theme.compact_input_area);
        return restore;
    } catch (error) {
        restore();
        throw error;
    }
}

// Keep the reader on the same message as the theme changes its height. When
// returning to the library, restore the position from before the preview.
export function chatPosition() {
    const chat = document.getElementById('chat');
    if (!chat) return () => {};
    const top = chat.scrollTop;
    const atEnd = chat.scrollHeight - chat.clientHeight - top < 2;
    const bounds = chat.getBoundingClientRect();
    const anchor = !atEnd && [...chat.children].find(el => el.getBoundingClientRect().bottom > bounds.top);
    const offset = anchor ? anchor.getBoundingClientRect().top - bounds.top : 0;
    return (returning = false) => {
        if (!chat.isConnected || (anchor && !anchor.isConnected)) return;
        const delta = anchor ? anchor.getBoundingClientRect().top - chat.getBoundingClientRect().top - offset : 0;
        chat.scrollTo({ top:atEnd ? chat.scrollHeight : returning ? top : chat.scrollTop + delta, behavior:'instant' });
    };
}
