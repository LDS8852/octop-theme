# Octop Lite Full — 相对上游的改动清单

上游基线：TencentCloud/Octop `dashboard/` @ `b734aace0670541a970d3aade6be43621ebaba19`
（v1.0.3b12，2026-12-11）。本仓库首笔提交为未改动的官方源码副本，
其后每笔提交为 Lite 改动。上游升级时：拉新版 dashboard 覆盖基线，
再按本清单逐项重放（新增文件直接拷贝，修改文件按说明合并）。

## 新增文件（src/lite/，与上游零冲突）

| 文件 | 目的 |
|---|---|
| `src/lite/crossExpertSessions.ts` | 跨专家会话聚合：并行拉各专家 threads、置顶优先+最近活跃合并、标题过滤、20s 缓存 hook |
| `src/lite/RecentSessionsSection.tsx` | 跨专家「最近会话」混合列表（专家标签、置顶/未读/生成中/待确认、点开直达） |
| `src/lite/TitleSearchPalette.tsx` | Ctrl/Cmd+K 全局标题搜索面板（标题+专家名，键盘选择打开） |
| `src/lite/lite.module.less` | 上述组件样式，全部走官方 `--fn-*` 变量 |
| `src/lite/crossExpertSessions.test.ts` | 聚合/过滤纯逻辑单测 |

## 修改上游文件

| 文件 | 改动 | 目的 |
|---|---|---|
| `src/pages/Chat/components/SessionList.tsx` | import + 在会话列表上方挂 `RecentSessionsSection`（搜索时隐藏） | 经典布局跨专家最近会话 |
| `src/pages/Chat/components/MinimalAgentSessionNav.tsx` | 同上挂载；新增首次使用默认折叠全部专家文件夹（仅展开当前专家） | 极简布局最近会话 + #3502 默认折叠 |
| `src/App.tsx` | AgentProvider 内懒加载挂 `TitleSearchPalette` | 全局 Ctrl+K |
| `src/styles/themePalettes.ts` | 新增 `lite` 配色（类型/列表/色板/AntD tokens）+ `DEFAULT_APPEARANCE_PALETTE="lite"` | Lite 暖纸青绿为界面默认，专家头像默认色不变 |
| `src/styles/theme-vars.css` | 新增 `data-palette="lite"` 浅/深变量块（青绿品牌色 + 暖纸背景） | Lite 视觉 |
| `src/styles/appearanceStorage.ts` | 外观默认配色改 `DEFAULT_APPEARANCE_PALETTE` | 首次打开即 Lite 配色 |
| `src/context/ThemeContext.tsx` | 初始默认配色同上 | 避免首帧闪官方色 |
| `src/styles/themePalettes.test.ts` | 期望列表加 `"lite"` | 配合新配色 |
| `src/locales/zh.json` / `en.json` | `header.palette.lite` 标签 | 配色选择器显示名 |
| `vite.config.ts` | outDir 改本项目 `dist/`；VitePWA `disable: true` | 主题产物目录；主题形态禁用 SW（防缓存旧壳遮蔽主题切换） |
| `src/main.tsx` | 移除 SW 注册代码块 | 同上 |
| `src/pages/Agent/Channels/components/constants.ts` | catalog.json 改本地副本导入 | 上游从后端目录跨界导入，fork 内自包含 |
| `src/pages/Agent/Channels/components/channel-catalog.json` | 新增：上游 `src/octop/infra/gateway/channels/catalog.json` 副本 | 同上，升级时同步刷新 |

## 仓库级新增

`theme.json`（id `octop-lite-full`）、`preview.svg`、`build-theme.sh`
（一键构建打包）、`README.md`、本文件、`LICENSE`（上游 MIT 原文）、
`.gitignore`。

## 官方已有、未重复造的功能

专家置顶、专家排序模式、隐藏专家、侧栏自定义导航、会话标题搜索
（侧栏搜索框，含跨专家目录拉取）、经典布局仅展开当前专家——均为
官方现有能力，Lite 直接沿用。
