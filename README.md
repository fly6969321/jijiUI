# 叽叽主题

适配 SillyTavern 1.19.0 和 1.19.1 的手机端界面。插件版本 1.2.4。无需构建，不依赖酒馆助手或额外的后端插件。

### 1.2.4 更新

- 修正「字体跟随全局」的作用范围。开启时，当前选中的字体也用于酒馆界面。关闭时，只用于聊天正文。开关不会改动已选字体或全局默认字体。

### 1.2.3 更新

- 在「应用」左侧增加「预览」，直接查看当前聊天换上这套美化的效果。预览栏可以在顶部和底部之间移动。
- 移除美化列表左侧的色块，把「导入」移到搜索框和「多选」之间。
- 字体库保留「本套美化」和「全局默认」。本套的两个开关依次为「美化原字体」「字体跟随全局」，移除开关之间的示例句。

[查看 1.2 版角色绑定、头像调整和字体库的手机截图](docs/preview-1.2.png)

### 1.2.2 更新

- 修复部分居中主题中调整头像大小会让头像跳到左侧的问题。按可见头像测量宽度并围绕中心缩放，保留现有的聊天布局和偏移。
- 角色绑定页新增主题名称搜索，支持空格分隔多个关键词。
- 字体预览框内可以直接切换「跟随全局」和「界面也使用所选字体」。所有开关统一缩小，绿色「开」、灰色「关」，点整行文字也能切换。

### 1.2.1 更新

- 修复手机端切到「头像」后面板移出屏幕、再次点入口没有反应的问题。切页时保持面板打开，正文区域可以滑动。头像面板打开时，再点魔杖中的「叽叽主题」即可返回美化库。
- 「导入美化」和「导入字体」统一改成面板底部的图标和文字，保留多文件选择。

### 1.2.0 更新

- 给扩展栏入口下方增加 6 像素间距，保留原有高度和图标大小。
- 打开「头像」时可以直接滑动正文，新增「定位头像」。修复角色绑定页美化过多时标题被遮挡的问题。
- 新增 8 款随包字体，在线列表按需显示真实字形。新增正文的字号和粗细设置。

## 在酒馆中安装

在「扩展 → 安装扩展」中粘贴以下仓库地址，安装后刷新页面。

```text
https://github.com/fly6969321/jijiUI.git
```

在扩展栏或魔杖菜单点击「叽叽主题」即可打开。安装后可在酒馆的扩展管理中检查更新。

如果之前手动安装过 ZIP 版，请只启用其中一份。使用 GitHub 的 Download ZIP 手动安装时，解压得到的目录通常为 `jijiUI-main`，请确认 `manifest.json` 在插件目录第一层。

## 手动安装独立 ZIP 包

从旧版手动升级时，直接用新版覆盖原插件目录中的文件并刷新页面，保留原目录名 `st-jiji-wardrobe`。新旧版共用角色绑定、头像调整和本机字体设置。旧版无需单独保留。

将压缩包解压到运行酒馆的设备上。默认单用户安装后应有下面的文件。

```text
SillyTavern/data/default-user/extensions/st-jiji-wardrobe/manifest.json
```

1. 压缩包已有一层 `st-jiji-wardrobe` 文件夹，解压到 `extensions` 目录即可。保留整个文件夹，包括 `fonts`。
2. 多用户环境将 `default-user` 换成实际账号目录。管理员也可以选择放在 `SillyTavern/public/scripts/extensions/third-party/`，供所有用户使用。只装一处。
3. 刷新酒馆网页，打开「扩展 → 叽叽主题」，或在输入框旁的魔杖菜单点「叽叽主题」。如果找不到入口，先检查是否多套了一层文件夹、账号是否正确、扩展是否已启用。

### 安卓 Termux

如果酒馆在 `~/SillyTavern`，ZIP 存在手机下载目录，且 Termux 已获得共享存储访问权限，可以直接运行下面的命令。

```sh
unzip -n ~/storage/downloads/st-jiji-theme-v1.2.4.zip -d ~/SillyTavern/data/default-user/extensions/
```

需要时用 `termux-setup-storage` 申请存储访问权限，用 `pkg install unzip` 安装解压程序。若下载时系统改了文件名，请相应修改命令。上面的 `-n` 会保留已存在的同名文件，适合首次安装。

### 手机访问远程酒馆

从服务器文件管理面板上传并解压 ZIP，或请管理员安装到对应账号目录。酒馆的「安装扩展」输入框接收 Git 仓库地址，无法直接读取这个 ZIP。

## 使用

### 美化库

- 点「预览」后，美化库收起，在当前聊天上临时显示所选主题的配色、自定义 CSS、聊天布局、头像和字体。可以滚动聊天，点上下箭头移动预览栏。预览不会触发酒馆的换肤保存，也不会替换消息或草稿。
- 点「返回」或按 Esc 恢复原样，回到美化库之前的搜索结果和位置。点「应用」才正式切换。也可直接点列表中的主题名或「应用」。刚导入的美化可以先预览，正式应用前仍需刷新酒馆。
- 预览会加载主题 CSS 引用的外部图片、样式和字体，请只预览可信来源的主题。依赖其他插件、脚本或页面重新加载的效果可能与正式应用后不同。
- 点搜索框右侧的「导入」可一次选择多个 JSON 或 CSS 文件。支持单份酒馆 UI 主题、主题数组和本插件导出的合集。独立 CSS 会沿用当前界面参数并替换自定义 CSS。JSON 缺失的参数参考当前界面，缺失的自定义 CSS 视为空白。
- 先看导入清单。同名美化自动加编号，不合规的文件名会调整。无法读取的项目会显示原因。请只导入可信文件，有些 CSS 会引用外部字体、图片或其他样式。
- 在「多选」中可以搜索、全选筛选结果、导出和删除。换关键词后，先前勾选的项仍会保留。导出一套得到标准主题 JSON，导出多套得到合集 JSON。导出只包含已保存在酒馆的主题，不带角色绑定、头像微调或本机字体。
- 删除前会提示受影响的角色卡。当前使用的美化和最后一套美化受保护。删除不可撤销，建议先导出。删除成功后，插件会解除对应绑定并移除该主题的头像设置和本机字体选择，保留角色卡和字体文件。
- 导入和删除直接读写酒馆主题文件。1.19 会在内存中保留原生列表，操作后需刷新一次。先保存未发送的文字，等生成完成，再点「刷新酒馆」。网络中断后请先刷新核对实际结果。

### 角色绑定

搜索角色名或卡片文件名，点角色进入美化选择页。在「搜索主题名称」里输入部分名称即可筛选，多个关键词用空格分开，英文不区分大小写。点搜索结果即可绑定。返回后保留原来的角色搜索词。再次点角色可更换或解除绑定。

绑定按角色的头像文件名区分，同名卡可以用不同美化。切换到绑定的单聊时自动换装。离开绑定角色进入群聊或未绑定角色后，默认回到之前的美化。聊天中手动改选的美化会优先保留。可关闭自动切换。

切换主题会执行酒馆原生换肤操作。若改过自定义 CSS 等设置，建议先在酒馆里保存当前美化，防止尚未保存的变化丢失。

### 头像

打开「头像」后，可以在面板外滑动聊天正文。选择「角色」或「自己」，点「定位头像」可在已加载的消息里找到距离可见区域中心最近的对应头像。拖动滑块或点加减号，每步 1 像素。大小可调 16 至 160 像素，横纵偏移各为 −150 至 150 像素。向左、向上用负值。点「面板移到顶部」能露出聊天底部。

大小以可见头像宽度为准，保留图片比例和原本占位。旧版若曾误把整行宽度当作头像大小，可选中对应一侧点「还原」再微调。默认按美化保存。开启「仅对该角色单独调整」会从本套共用值复制一份，只在这张卡使用这套美化时生效。关闭会移除这份单独设置。「还原」仅清除当前一侧的调整。只改聊天中的头像显示，不改原始图片或角色列表。

文档模式、隐藏头像、第三方主题裁切容器、强制定位等可能影响显示。若头像不见了，请先确认酒馆允许显示聊天头像。偏移过大可能覆盖正文。

### 字体库

- 「内置字体」共 18 款。新增霞鹜漫黑、得意黑、站酷小薇体、站酷庆科黄油体、钟齐志莽行书、钟齐流江毛笔草体、芫荽、俐方体 11 号。打开列表只读小样，使用时从酒馆加载对应字库。
- 「正文排版」可调字号（12 至 36 像素）和粗细（100 至 900），拖动时同步更新聊天正文。字号和粗细分别继承全局设置。即使没有选用新字体也能调整。「还原排版」只清除当前范围的字号和粗细，保留字体选择。字重的实际效果取决于字体和浏览器，单一字重的字体常常只有常规和粗体两档。
- 「热门在线」提供京华老宋体、汇文明朝体、寒蝉活宋体、屏显臻宋、呆萌手写体、霞鹜臻楷、寒蝉正楷体、江城圆体。它们来自 [ZeoSeven 热度榜](https://fonts.zeoseven.com/browse/hotlist/)。名单固定，实际榜单可能变化。打开列表会自动加载可见项及附近的预览。预览失败可点「重试预览」。浏览不改变聊天字体，点选字体时若加载失败会保留原字体。
- 「本套美化」可以单独选字体。「全局默认」为没有单独选择的美化提供默认字体。点「清除默认」会清空默认字体，已有的单独选择会保留。
- 「美化原字体」开启后暂停字体替换。关闭后恢复之前的选择，直接点选新字体也会退出原字体模式。
- 「字体跟随全局」控制已选字体的显示范围，两个页签共用这个开关。关时只改聊天正文，开时菜单、设置、输入框等酒馆界面也会用同一款字体。切换字体会保留开关状态。字号和粗细始终只调整正文。图标、代码块和第三方插件的独立面板可以保留自己的字体。
- 「导入字体」可多选 TTF、OTF、WOFF、WOFF2。浏览器先验证字体，重名自动编号。可多选删除本机导入的字体，内置字体会保留。
- 本机导入的字体文件、选择记录和排版设置按账号保存在此浏览器的 IndexedDB 中。清除网站数据、换域名或换浏览器不会保留这些记录，请自行留好原始字体。内置字库为网页版本，缺少的生僻字会由系统字体补齐。

## 数据与卸载

角色绑定、自动切换开关和头像调整保存在酒馆的扩展设置中。美化 JSON 由酒馆管理。插件不修改角色卡和聊天内容。第三方主题内引用的外部资源由浏览器按其 CSS 加载。

内置字体及本机字体无需访问第三方字体站。打开「热门在线」预览或应用所选在线字体时（含重启或切换到设置过该字体的美化），浏览器按 [ZeoSeven FontsAPI](https://fonts.zeoseven.com/docs/fontsapi/use/) 加载样式和所需的字形分片。第三方服务能收到请求的 IP 和分片信息。插件不会上传聊天原文。退出在线列表后仅保留正在使用的在线字体样式。

在酒馆里停用插件并刷新即可停止自动切换、头像和字体覆盖。手动安装的版本也可移除对应插件目录。已存的美化会保留。若想清理自导字体，请先在「字体库」多选删除，以免影响浏览器里其他酒馆数据。

## 字体来源与许可

随包字体附带 SIL Open Font License 1.1 文本与版权信息，见 `fonts` 内各份 OFL 文件。网页版本使用 FontTools 合并、选字和转换为 WOFF2，另生成仅含示例字的小样。Noto、霞鹜文楷和朱雀仿宋取常用简繁汉字、标点和拉丁字符。界面按原作标注来源，本次新增字体的衍生网页版本在字体文件中使用独立的家族名称。抖音美好体网页版本移除了源文件中解析失败的 GSUB 表。在线字体按发布方的网页嵌入方式引用，未收录其文件。

| 名称 | 上游来源 | 随附许可 |
| --- | --- | --- |
| 霞鹜文楷 · Jiji Reading Kai Web | [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) · [网页分片](https://github.com/frankslin/free-fonts/tree/main/lxgw-wenkai) | wk-OFL.txt |
| 朱雀仿宋 · Jiji Fangsong Web | [TrionesType](https://github.com/TrionesType/zhuque) · [网页分片](https://github.com/free-fonts-npm/zhuque-fangsong) | zq-OFL.txt |
| 寒蝉全圆体 · Jiji Soft Round Web | [寒蝉字型](https://github.com/Warren2060/ChillRound) · [网页分片](https://github.com/WinterholdPrime/webfont_ChillRound) | round-OFL.txt |
| 抖音美好体 · Jiji Ink Bold Web | [ByteDance Fonts](https://github.com/bytedance/fonts) | douyin-OFL.txt |
| Noto 黑体、宋体 | [Noto CJK SC](https://github.com/notofonts/noto-cjk) | noto-OFL.txt |
| 马善政楷书 | [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) | mashanzheng-OFL.txt |
| 站酷快乐体 | [ZCOOL KuaiLe](https://github.com/google/fonts/tree/main/ofl/zcoolkuaile) | zcoolkuaile-OFL.txt |
| 龙藏手写体 | [Long Cang](https://github.com/google/fonts/tree/main/ofl/longcang) | longcang-OFL.txt |
| 粉圆体 | [Huninn](https://github.com/google/fonts/tree/main/ofl/huninn) | huninn-OFL.txt |
| 霞鹜漫黑 · Jiji Marker Web | [LXGW Marker Gothic](https://github.com/lxgw/LxgwMarkerGothic) | marker-OFL.txt |
| 得意黑 · Jiji Slant Web | [Smiley Sans 2.0.1](https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1) | smiley-OFL.txt |
| 站酷小薇体 · Jiji Serif Web | [ZCOOL XiaoWei](https://github.com/google/fonts/tree/main/ofl/zcoolxiaowei) | xiaowei-OFL.txt |
| 站酷庆科黄油体 · Jiji Butter Web | [ZCOOL QingKe HuangYou](https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou) | qingke-OFL.txt |
| 钟齐志莽行书 · Jiji Cursive Web | [Zhi Mang Xing](https://github.com/google/fonts/tree/main/ofl/zhimangxing) | zhimang-OFL.txt |
| 钟齐流江毛笔草体 · Jiji Brush Web | [Liu Jian Mao Cao](https://github.com/google/fonts/tree/main/ofl/liujianmaocao) | maocao-OFL.txt |
| 芫荽 · Jiji Herb Web | [Iansui](https://github.com/google/fonts/tree/main/ofl/iansui) | iansui-OFL.txt |
| 俐方体 11 号 · Jiji Pixel Web | [Cubic 11](https://github.com/ACh-K/Cubic-11) | cubic-OFL.txt |

## 开发验证

使用 Node.js 22.7 或更新版本在插件目录运行 `node --test tests/*.test.mjs`。测试覆盖导入容错、文件名、角色切换、删除关联、头像样式、字体文件、排版继承、原字体与全局字体切换、预览字体释放和请求复用。

使用装有 Playwright 和 Chromium 的 Python 环境运行 `python3 tests/mobile.py`，可通过 `CHROMIUM_PATH` 指定浏览器路径。用例复现酒馆手机样式中根元素高度为零的情况，检查浮层和兼容模式下的横竖屏切换、居中和靠右布局的头像中心坐标、主题名搜索、当前聊天预览与恢复、字体开关状态、重新打开和两处导入。插件运行时无需安装测试工具。

此前版本在模拟酒馆接口的 Chromium 手机视口中检查了触摸滑动、定位头像、长列表绑定、排版保存、18 款内置字体的加载及在线字体切换。在线预览使用从 ZeoSeven 下载的样式表和示例字形分片在本地重放，另模拟了断网和重试。实际体验会受手机浏览器、第三方主题和网络影响。
