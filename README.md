# Claude Web 3.0 · R191

面向 SillyTavern 的界面扩展。R191（`3.0.0-preview.191`）提供阅读视图、侧栏、设置抽屉、Clawd 桌面装饰和内置圣诞主题「平安夜来信」。这是独立的 3.0 预览版，不会替换 2.0 仓库。

## 安装

1. 打开 SillyTavern 的「扩展」→「安装扩展」。
2. 输入 `https://github.com/claudenoshujin/cw3-conversation`，分支留空，确认安装。
3. 如果已装 Claude Web 2.0，在「管理扩展」中先停用 2.0、启用 3.0，保存正在编辑的内容并刷新。如果同时启用，扩展会优先运行 2.0。
4. 在「扩展」→「Claude Web」中调整设置。圣诞主题不需要另装：展开「圣诞主题」，切换「启用平安夜来信」。微灯可选「红银常亮」或「关闭」。

手动安装：将本仓库内容放入当前 SillyTavern 用户的 `extensions/cw3-conversation/` 目录（`manifest.json` 在该目录第一层），再启用并刷新。不需要替换宿主文件。希望保留旧版时，不要把 3.0 文件直接覆盖到 2.0 的目录。

## 版本与兼容范围

- R191 包含移动端键盘收起后的滚动位置保护及前端内容暂存调整。不要把这些调整理解为消除所有长帧。
- 历史回归覆盖桌面 SillyTavern 1.18.0 和 Android 14 模拟器中的 TauriTavern 2.5.1；不是 Android 或 iOS 实体手机认证。不同宿主、插件组合和个人设置下表现可能不同。
- 发布包只含扩展本体，不含宿主性能补丁、第三方插件、个人设置、预设或聊天。停用 3.0 并刷新即可返回原生界面；若要恢复 2.0，再重新启用原扩展。

## 字体

随附 Hanken Grotesk 和 Newsreader 的 Latin 字体文件，两者使用 SIL Open Font License 1.1；对应版权声明和许可全文见 [Hanken Grotesk](fonts/hanken-grotesk-OFL.txt) 与 [Newsreader](fonts/newsreader-OFL.txt)。字体许可仅适用于相应字体，并不代表本项目全部文件使用该许可。
