<div align="center">

# Claude Web 3.0

**把 SillyTavern 变成专注阅读的 Claude 风格对话空间——附带可互动的桌面吉祥物 Clawd。**

<p>
  <img alt="Version 3.0.0-preview.191" src="https://img.shields.io/badge/%E7%89%88%E6%9C%AC-3.0.0--preview.191-C6613F?style=flat-square&labelColor=262624" />
  <img alt="SillyTavern UI Extension" src="https://img.shields.io/badge/%E9%80%82%E7%94%A8-SillyTavern%20%E7%95%8C%E9%9D%A2%E6%89%A9%E5%B1%95-D97757?style=flat-square&labelColor=262624" />
  <img alt="Native ESM No Build" src="https://img.shields.io/badge/%E6%9E%B6%E6%9E%84-%E5%8E%9F%E7%94%9F%20ESM%20%C2%B7%20%E9%9B%B6%E6%9E%84%E5%BB%BA-5E5D59?style=flat-square&labelColor=262624" />
  <img alt="Host Untouched" src="https://img.shields.io/badge/%E5%AE%BF%E4%B8%BB-%E9%9B%B6%E4%BF%AE%E6%94%B9%20%C2%B7%20%E5%81%9C%E7%94%A8%E5%8D%B3%E8%BF%98%E5%8E%9F-4F6F52?style=flat-square&labelColor=262624" />
  <img alt="Themes" src="https://img.shields.io/badge/%E4%B8%BB%E9%A2%98-%E5%AE%98%E7%BD%91%20%C2%B7%20%E7%BA%AF%E7%99%BD%20%C2%B7%20%E5%9C%A3%E8%AF%9E-8C4A32?style=flat-square&labelColor=262624" />
  <a href="LICENSE"><img alt="License GPL-3.0-only" src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF-GPL--3.0--only-3D3D3A?style=flat-square&labelColor=262624" /></a>
</p>

简体中文 | [English](README_EN.md) | [更新公告](NOTICE.md)

</div>

---

## 亮点一览

**Claude Web 3.0**（`cw3-conversation`）是面向 SillyTavern 的独立界面扩展，与 Claude Web 2.0 仓库互相独立，安装 3.0 不会替换原有 2.0。

### 主题与配色
- **三套内置外观**：默认**官网主题**采用暖纸色的日夜配色（暖纸 `#f7f5f0` / 深炭 `#1d1c1a`），另有更干净的**纯白**底色，以及内置可拔插的**圣诞主题「平安夜来信」**（含红银微灯、微雪、细线图标与节日欢迎页；未手动选过主题时在 12 月 20–26 日自动开启，其余时间默认官网主题）。
- **明暗与自定义取色**：支持日间、夜间、跟随系统、按时段自动切换；提供 **9 项自定义取色器**（页面、输入框、气泡、侧栏、文字、辅助文字、分隔线、强调、悬停），采用「用户取色 > 主题色 > 基础色」三层继承，自定义颜色不会被主题覆盖。

### 专注阅读与对话体验
- **随手可调的阅读面板**：顶栏 **「Aa」** 一键调整字号缩放、正文行距（1.2–2.2 倍）、长文排版与头像显隐；偏好设置支持 6 种字体及本机自定义字体、300–700 字重和引号内文字变色；「背景」页可调节酒馆背景图的半透明、模糊、压暗和滤镜。
- **长对话细节打磨**：楼层跳转、单句引用收藏、代码块日夜高对比语法高亮与一键复制、流式合帧渲染、可选生成计时；兼容角色卡无剧透模式遮罩与人物立绘 / 视觉小说模式。

### 精简侧栏与统一控件
- **干净清晰的导航分层**：侧栏只保留 **预设、API 连接、世界书、角色卡** 4 个高频入口，搭配「新建对话」「最近对话」（支持置顶、收藏、改名/删除同步与全文搜索，侧栏打开时按 `Ctrl / Cmd + K` 快捷搜索）；其余设置与「切换用户角色」「编辑侧栏」收拢在左下角**个人菜单**；第三方扩展放在酒馆顶栏的抽屉入口自动归入「更多」。
- **全站统一自绘控件**：滑动开关、自绘下拉菜单与输入建议列表（不弹割裂的系统原生菜单）、统一滑块、7 级字号体系，动效尊重系统与酒馆的「减弱动态效果」。

### 互动吉祥物 Clawd
- **有物理手感的桌面伙伴**：支持待机眨眼与小动作、响应输入与 AI 生成状态；可拖拽、带惯性甩出，**飞在空中也能直接接住**；支持多只小 Clawd 堆叠，抽走支撑会自然下落。
- **轻量可开关**：支持圣诞与万圣节装扮（大体积美术按需懒加载），可在设置中分别开关 Clawd、堆叠、待机动效与装饰。

---

## 快速安装

### 方式一：通过扩展管理器安装（推荐）

1. 打开 SillyTavern，进入 **「扩展」→「安装扩展」**。
2. 填入仓库地址，**分支留空**，确认安装：
   ```text
   https://github.com/claudenoshujin/cw3-conversation
   ```
3. 安装完成后刷新页面即可生效。

### 方式二：手动安装

将本仓库放入当前 SillyTavern 用户目录下的 `extensions/cw3-conversation/`（确保 `manifest.json` 位于第一层），随后在扩展管理中启用并刷新。**无需替换任何酒馆宿主文件。**（若从早期平铺文件版手动升级，建议先清空该目录再放入新文件。）

> [!IMPORTANT]
> **如果你之前装过 Claude Web 2.0：**
> - 希望保留旧版时，**不要**把 3.0 文件直接覆盖进 2.0 目录。
> - 两者同时启用时扩展会**优先运行 2.0**。请先在 **「管理扩展」** 中**停用 2.0 → 启用 3.0**，保存正在编辑的内容后再刷新。

---

## 常用设置与回退

- **切换主题 / 明暗 / 字体 / 配色**：点击侧栏左下角**个人菜单 →「偏好设置」→「外观」**（侧栏底部月亮按钮可一键切换日/夜）。
- **调整 Clawd**：进入 **「偏好设置」→「Clawd」**，可分别开关 Clawd、堆叠、待机动效、装饰与万圣节装扮。
- **调整背景**：在 **「背景」** 页设置。
- **调整圣诞细节**：主题为圣诞时，在 **「偏好设置」→「外观」→「风格」** 调整微灯、微雪、图标等选项。
- **还原原生界面**：进入 **「扩展」→「Claude Web」**，关闭「启用 Claude Web」，页面随即重新加载，即可干净退回酒馆原生界面（不影响聊天、预设与角色卡）。
- **切回 2.0**：停用 3.0 后重新启用原 2.0 扩展并刷新。

---

## 兼容范围与验证边界

| 项目 | 说明 |
| --- | --- |
| **已测试环境** | 隔离环境桌面端 SillyTavern `1.18.0`（桌面与模拟手机视口）；R191 历史回归含 Android 14 模拟器下的 TauriTavern `2.5.1` |
| **未认证范围** | 以上覆盖**并非** Android / iOS 实体真机认证；真机触控、系统输入法、部分第三方扩展及不同宿主版本下表现可能存在差异 |
| **包含内容** | 仅含纯前端扩展本体，不含宿主性能补丁、第三方插件、个人设置、预设或聊天记录 |

---

## 架构与本地开发检查

项目采用原生 ESM、无打包工具、按职责划分的七层结构，完整设计原则、色板、字号与动效规范见 [docs/DESIGN.md](docs/DESIGN.md)：

```text
entry.js / shell.css      根目录入口（manifest.json 稳定指向此处）
styles/                   11 份按级联顺序加载的组件样式表
src/
├── core/                 纯工具、统一设置中心 prefs.js、图标与动效（不认识酒馆）
├── host/                 酒馆内部对象、API 与 TauriTavern 补丁的唯一边界层
├── chat/                 阅读面板、消息操作、楼层、引用、代码块、输入框与滚动
├── drawers/              抽屉壳层、预设面板与 src/drawers/pages/ 各设置页
├── clawd/                吉祥物 Clawd 互动、物理、堆叠与按需加载样式
├── shell/                侧栏、个人菜单、自绘下拉/建议、外观与总装配
└── themes/noel/          独立可拔插的圣诞主题包
```

本地零依赖校验（需要 Node.js）：

```bash
node tools/check.mjs   # 校验路径存在性、单向依赖方向与 7 级字号规范
node tools/test.mjs    # 运行核心模块与回归测试套件
```

---

## 项目许可

除另有注明外，Claude Web 3.0 的源代码采用 [GNU 通用公共许可证第 3 版](LICENSE)（仅限第 3 版，`GPL-3.0-only`）。

### 字体许可

本仓库随附 **Hanken Grotesk** 和 **Newsreader** 的 Latin 字体文件，均采用 **SIL Open Font License 1.1**：

- [Hanken Grotesk 版权声明与许可全文](fonts/hanken-grotesk-OFL.txt)
- [Newsreader 版权声明与许可全文](fonts/newsreader-OFL.txt)

> [!NOTE]
> 上述字体许可仅适用于相应字体文件，**并不代表**本项目全部文件使用该许可。
