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
| `src/lite/StatusCenter.tsx` | 运行状态中心状态条（固定区常驻，v1.1.1 从 RecentSessionsSection 拆出） |
| `src/lite/NewChatPicker.tsx` | 全局「新建会话」按钮 + 专家选择弹层（v1.0.3） |
| `src/lite/TitleSearchPalette.tsx` | Ctrl/Cmd+K 全局标题搜索面板（标题+专家名，键盘选择打开） |
| `src/lite/lite.module.less` | 上述组件样式，全部走官方 `--fn-*` 变量 |
| `src/lite/crossExpertSessions.test.ts` | 聚合/过滤纯逻辑单测 |
| `src/lite/settingsSync.ts` / `settingsSyncBus.ts` | 设置跨浏览器同步（v1.2.0，借道 sidebar_nav）与事件总线 |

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

## v1.3.1（2026-12-29，用户实测反馈）

- 修复单专家账号记录模式回退专家列表：移除「专家数 > 1」保护，
  只有一个专家的账号也直接显示记录。
- 专家模式不再显示最近会话区，恢复官方原样（分组/归档区随记录
  模式显示）。

## v1.3.0（2026-12-29，用户实测反馈）

- **侧栏记录模式（默认）**：左侧直接显示跨专家会话记录、不渲染
  专家行与隐藏专家开关（隐藏专家不跨浏览器持久化，新浏览器不必
  逐个隐藏）；「记录/专家」分段开关在固定区 StatusCenter 下方，
  专家模式与此前完全一致。新增 `src/lite/sidebarMode.ts`（纯
  解析/序列化，localStorage 键 `octop-lite:sidebar-mode`，未设置/
  非法回落记录模式，含单测）+ `src/lite/SidebarModeToggle.tsx`
  （hook + 切换 UI，监听快照应用事件重读）。
- **模式跨浏览器同步**：`settingsSync` 快照新增可选字段
  `sidebarMode`（旧快照无字段解码为 undefined、不覆盖本地；
  非默认的专家模式计入 hasLocalSettings 初始上传）。单测补
  往返/旧快照兼容/非法值丢弃。
- **最近记录条数加大**：展示 20 → 50 条，「加载更多」每次 +50、
  上限 200，模式/专家筛选变化时重置；每专家拉取 30 → 50 条
  （请求数不变、单响应体积变大）。专家标签可点击只看该专家
  记录，带清除筛选 chip。记录模式下记录区填满侧栏滚动区、无
  拖拽手柄、强制展开；分组/归档区两种模式照常。
- 上游文件触点（均为既有 Lite 挂载点，无新增文件）：经典
  `SessionList.tsx` 与极简 `MinimalAgentSessionNav.tsx` 各加
  mode hook + 切换组件渲染 + 记录模式跳过专家行/隐藏开关渲染；
  `chatThemeOverrides.partial.less` 的 `.liteScrollArea` 改
  flex 纵列（记录区填满）。新建会话选专家、导航 scope tabs
  在记录模式保持可达；搜索时仍走官方搜索结果渲染。

## v1.0.1 修复：主题上传 422（官方 bug）

| 文件 | 改动 | 目的 |
|---|---|---|
| `src/api/modules/themes.ts` | `upload()` 改用 `requestUpload()` 发送 FormData（原用 `request()`） | 官方 bug：`request()` 的 `buildHeaders` 写死 `Content-Type: application/json`，覆盖 multipart boundary，后端 FastAPI 解析不到 `file` 字段返回 422；`requestUpload` 走 `buildAuthHeaders` 不设 Content-Type，与 backup/auth 等上传一致。返回类型与错误处理（ApiResponseError、token 续期）与 `request()` 一致，调用方 ThemesPanel 无需改动 |

升级合并时若官方已修复此问题，以官方实现为准，删除本条改动即可。
注意：此修复只在装上 Lite 后生效；首次安装仍受官方默认主题 bug 影响，
需手动解压到 `~/.octop/themes/octop-lite-full/` 或 curl 上传（见 README）。

## v1.0.2（2026-12-17，用户实测反馈）

- 最近会话改两行布局：第一行标题占满宽度，第二行专家名 + 时间（`src/lite/RecentSessionsSection.tsx`、`lite.module.less`）。
- 修复侧栏拖不动：官方 `RailEdgeControl.module.less` 漏定义 `.resizeGrip`（手柄零尺寸），补全高 12px 拖拽区；会话栏宽度范围 200–360 → 240–520px（`useChatSidebarState.ts`），持久化键仍为官方 `octop:chat-sidebar:width`。上游若修复手柄样式，合并时以官方为准、保留宽度范围。
- 深色 Lite 配色补齐 `--fn-sidebar-bg`/`--fn-bg-elevated`/`--fn-bg-modal`/`--fn-bg-tertiary`（此前导航栏仍是官方深灰），背景青绿调略加深。

## v1.0.3（2026-12-17，用户实测反馈）

- 最近会话滚动修复：侧栏为 flex 纵列且仅专家列表区（`.sessionItems`）可滚，
  最近会话区此前无高度上限、自身 `overflow:hidden`，展开后撑爆侧栏把专家
  列表挤没且区内滚不动。现 `.recentSection` 限高 `min(440px, 48dvh)`、
  flex 纵列，条目包进 `.recentList`（`overflow-y:auto`、不设
  overscroll contain，滚到底链式滚动到下方专家列表），标题头固定。
- 最近会话第二行缩小：专家标签/时间/状态徽标 11px→10px、标签内边距
  0 6px→0 4px、行高收紧（15px）、行 padding 8px→6px、置顶标记 10px、
  未读点 8px→6px；标题 13px→13.5px。
- 新增全局「新建会话」按钮（`src/lite/NewChatPicker.tsx`）：挂在经典
  SessionList 与极简 MinimalAgentSessionNav 侧栏、最近会话区上方；
  点击或 Ctrl/Cmd+Shift+O 弹出专家选择（仅可聊天专家、官方 ExpertIcon
  头像+名称+描述、可搜索、↑↓+Enter、Esc 关闭，移动端全屏弹层），
  选中走官方 `onNewChat(agentId)`（handleNewChatWithAgent：切专家、
  跳 /chat/<agentId> 空会话），不造平行逻辑。

## v1.0.4（2026-12-17，用户实测反馈）

- 一体滚动：最近会话移入外层滚动区顶部——经典布局移进 `.sessionItems`
  内（`SessionList.tsx`），极简布局新增 `.liteScrollArea` 包裹最近会话+
  专家列表、`.minimalAgentNav` 改 `overflow:hidden` 顶部固定
  （`MinimalAgentSessionNav.tsx`、`chatThemeOverrides.partial.less`）。
  向下滚专家时最近会话被顶上去；最近会话内部保留限高
  `min(440px, 48dvh)` 独立小滚动，滚到底链式滚动到外层。
  专家区无 onScroll 分页监听（加载更多为按钮），无监听迁移问题。
- 最近会话内部滚动条改细小贴边：WebKit 4px、track 透明、thumb 默认
  透明、hover 最近会话区才显 `--fn-text-quaternary`、thumb hover
  `--fn-text-tertiary`；Firefox `scrollbar-width:thin` +
  `scrollbar-color` 同步（`lite.module.less`）。
- 对话页侧栏去掉「创建专家」按钮（`ChatNavCreateButton`，经典+极简），
  「新建会话」按钮移到其位置与刷新/排序图标同行（`NewChatPicker`
  新增 `inline` 样式：flex 占满剩余宽、30px 高）；专家管理页等其他
  创建入口与空状态创建入口保留。Ctrl/Cmd+Shift+O 不变。

## v1.0.5（2026-12-17，用户实测反馈）

- 修复侧栏拉到最小时「新建会话」按钮文字被挤压换行：图标+文字包
  `.newChatLabel`（`white-space:nowrap`、`flex:0 0 auto` 不收缩），
  按钮本身 `nowrap`+`overflow:hidden`；按钮设为 inline-size 容器，
  按钮宽 <230px（按钮行总宽约 <300px，含刷新/排序图标）时经
  `@container` 查询自动隐藏右侧 `Ctrl+Shift+O` 快捷键提示，宽时
  正常显示（`src/lite/NewChatPicker.tsx`、`lite.module.less`）。
  经典+极简布局同享此组件；移动端原有隐藏提示规则不变。

## v1.0.6（2026-12-17，用户实测反馈）

- 最近会话排序/刷新：排序字段映射无误（`toSession.updatedAt` =
  API `last_active`，空会话才用 `created_at`），根因是此前只在挂载时
  拉一次、无轮询，续聊旧会话后顺序永不更新，看似按创建时间排。
  `useCrossExpertSessions` 新增刷新机制：20s 轮询（仅页面可见）+
  窗口聚焦/切回可见刷新 + `invalidateCrossExpertSessions()` 失效事件
  （新建会话时触发）；置顶优先、其余按 `last_active` 降序不变，
  单测补「旧创建刚续聊排在新创建旧更新之前」。
- 最近会话展示 10 → 20 条（`SHOW_COUNT`，每专家取 30 不变）。
- 全局新建会话选专家后不自动展开该专家记录：新增
  `src/lite/suppressAgentExpand.ts` 抑制标记，经典布局
  `expandedAgentId` 命中抑制时返回 null（手动点专家行清除抑制、
  点当前专家只展开不跳转），极简布局强制打开当前专家 effect
  命中抑制时改为保持折叠（手动 toggle/点专家清除抑制）。
  最近会话点击跳转行为不变。

## v1.2.0（2026-12-21，用户实测反馈）

- **主题设置跨浏览器同步**：隐藏专家、配色、会话分组/归档、最近
  会话高度、专家文件夹折叠原只存 localStorage，换浏览器逐个重设。
  服务端 `/preferences` 无通用 KV，借道 `sidebar_nav.items`（后端
  对 item key 无格式/长度校验，官方前端忽略未知 key）：快照
  `{v:1, updatedAt, hiddenExperts, appearance, sessionGroups,
  recentHeight, folderCollapsed}` JSON → UTF-8 base64url 分片
  （每片 key ≤185 字符，`lite:sync:v1:<序号>:<总数>:<分片>`，
  hidden:true）存入。新增 `src/lite/settingsSync.ts`（编解码/
  收集/应用/合并/运行时）+ `settingsSyncBus.ts`（零依赖事件总线，
  防 import 成环）；`AuthGuard` 登录后 `initSettingsSync(userId)`。
  模型 last-write-wins：启动服务端 updatedAt 新于本地元数据
  （`octop-lite:settings-sync-meta`）则应用到各 localStorage 键并
  派发 applied 事件（隐藏专家 hook/ThemeContext/分组/高度/折叠
  各自重读）；服务端无数据而本地有设置则上传初始值；本地变更
  （writeHiddenExpertIds、writeStoredAppearance 用户键、
  saveGroupsState、persistHeight、saveCollapsedFolders）发事件，
  防抖 800ms 后 GET 最新偏好、保留 groups 与非 lite: 条目、替换
  lite: 条目 PATCH，绝不 clobber 官方导航布局。内容无变化跳过
  回写防循环；快照 >32KB 跳过上传并 warn；GET/PATCH 失败静默
  保留本地。本地 localStorage 始终是运行时数据源。
- **导航防护**：`sidebarNavLayout` 的 `preservedPlacements` 保留
  `lite:` 条目；`editorFromCatalog`/`sectionsFromLayout` 对
  「只有 lite: 条目」的 layout 按默认导航处理（否则未出现 key
  被误判全部隐藏）；`SidebarNavCustomizer` 打开时拉最新偏好刷新
  preserved（防 prop 滞后丢条目），重置/默认保存保留 lite: 条目。
- **风险**：切回官方主题时，官方无上述防护，lite-only layout
  可能让官方导航显示异常，官方自定义器重置可恢复但清掉同步
  数据；官方若给 sidebar_nav key 加校验，同步静默失效退回本地；
  多浏览器同时改设置为 last-write-wins，后写覆盖先写。

## v1.1.1（2026-12-18，用户实测反馈）

- **运行状态中心常驻固定区**：v1.1.0 状态条渲染在滚动区内
  （`RecentSessionsSection` 顶部），滚动后被顶出视野。拆为独立
  组件 `src/lite/StatusCenter.tsx`，由经典 `SessionList` 与极简
  `MinimalAgentSessionNav` 在新建会话按钮行下方、滚动区上方
  渲染，常驻可见；无状态仍不占位，点击行为不变（单待确认
  直达、多条展开清单）。`useCrossExpertSessions` 增加共享缓存
  命中（TTL 15s < 轮询 20s）与在途请求去重，双实例不重复请求。

## v1.1.0（2026-12-17）

- **运行状态中心**：`RecentSessionsSection` 顶部状态条，汇总
  `summarizeStatus`（crossExpertSessions 新增纯函数）的运行中
  （turn_active）/待确认（awaiting_user）/未读数，复用既有 20s
  轮询数据不新增请求；无状态不占位，单个待确认点击直达，
  多个展开清单点选。经典+极简共用组件，移动端可见。
- **标题检索优化**：新增 `src/lite/searchMatch.ts`，拼音全拼/
  首字母（tiny-pinyin，dist 约 36KB、无依赖，仅搜索引用）+
  子序列模糊 + 相关性排序（标题前缀>包含>首字母>全拼>专家名>
  模糊，置顶/近 5 天活跃加权）；每专家取数本已是 100（v1.0.x
  既有），结果命中高亮、显示专家名+相对时间。
- **会话分组/归档**：新增 `src/lite/sessionGroups.ts`（localStorage
  键 `octop-lite:session-groups`，sessionId → {groupId, archived,
  agentId, agentName, title}）与 `SessionLiteMenu.tsx`（antd
  Dropdown … 菜单：置顶/移动到分组/新建分组/归档）；最近会话区
  下方分组区（可折叠、删组）与已归档区（恢复）；归档会话从
  最近列表隐藏。专家记录行（SessionList/MinimalAgentSessionNav）
  官方 … 菜单追加分组/归档项（置顶沿用官方项）。
- **最近会话置顶**：行 … 菜单置顶/取消置顶，复用官方
  `octopThreadsApi.patch(agentId, id, {pinned})`，后失效缓存刷新
  排序；分组区行同菜单。
- **配色可配置**：themePalettes 新增「暖橙 amber」预设（深/浅
  背景+侧栏+强调成套，theme-vars.css 全变量块）；其余预设补
  背景/侧栏色调覆盖；自定义色 `customPaletteCssVars` 增加同色相
  背景/侧栏/容器派生。入口仍为头像菜单配色选择器，持久化与
  深/浅正交，默认仍 Lite 青绿。
- 新增单测：sessionGroups、searchMatch、summarizeStatus、
  配色集合与自定义背景派生。

## v1.0.7（2026-12-17，用户实测反馈）

- 最近会话区下边界可手动拖拽调整高度（专家全隐藏时可拉满下方空间）：
  下边界细条手柄（`ns-resize`、中央小横线 hover/拖拽时显现、
  `touch-action:none` 触摸可用，Pointer Events + 指针捕获实时拖动），
  高度范围 120px–85dvh（`src/lite/recentHeight.ts` 钳制，含单测），
  松手持久化 `localStorage` 键 `octop-lite:recent-height`、下次打开
  恢复，双击手柄恢复默认限高 `min(440px, 48dvh)`；手柄可聚焦，
  ↑/↓ 方向键每次 ±16px。折叠最近会话时手柄不渲染，展开恢复用户
  高度。经典+极简布局共用组件一并生效；一体滚动与内部小滚动条
  不变（显式高度时 `.recentList` flex 撑满）。
