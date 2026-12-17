# Octop Lite Full

基于 Octop 官方前端源码（MIT）构建的全功能主题：官方全部页面与交互
原样保留，叠加针对「专家多、会话多」的 Lite 导航增强。

- 上游基线：TencentCloud/Octop `dashboard/` @ `b734aac`（v1.0.3b12）
- 主题 id：`octop-lite-full`，版本 1.0.7，要求 Octop ≥ v1.0.3b12

## 与官方默认主题的差异

1. **跨专家「最近会话」**：聊天侧栏顶部混合列表，带专家标签、
   置顶/未读/生成中/待确认状态，置顶优先、其余按最后活跃排序，
   展示 20 条，点开直达，不用先选专家；区域高度可拖拽调整并记住。
2. **Ctrl/Cmd+K 全局标题搜索**：任意页面唤起，搜会话标题+专家名，
   键盘选择打开。（正文全文搜索为后续版本）
3. **专家记录默认折叠**：极简布局首次使用时默认折叠全部专家文件夹，
   只展开当前专家（官方 issue #3502 的诉求）；手动展开后记住偏好。
4. **全局新建会话**：侧栏按钮或 Ctrl/Cmd+Shift+O，先选专家再建
   会话；选完不自动展开该专家的记录列表。
5. **Lite 配色**：暖纸色背景 + 青绿品牌色为界面默认（配色选择器里
   可切回官方任一配色），深浅色都支持。
6. **禁用 Service Worker**：主题形态下 SW 会缓存旧壳遮蔽主题切换
   （官方主题文档警告），故不生成、不注册。代价：Web Push 通知不可用，
   PWA 离线缓存不可用；其余功能不受影响。

![Octop Lite Full 深色界面：跨专家最近会话与全局新建会话](docs/screenshots/recent-sessions.jpg)

![全局新建会话：先选专家再建会话（专家描述已打码）](docs/screenshots/new-chat-picker.jpg)

其余全部与官方一致：对话、专家（含新建/编辑/市场/团队）、自动化、
Token 统计、个性化（技能/记忆/通道/连接器/知识图谱/技能包）、
工作台、远程桌面/手机、ACP、云端协同、管理（用户/模型/存储/插件/
安全/应用设置/语音/更新/审计/SSO）、个人设置、登录（含 MFA/Passkey/
SSO）、初始化向导、邀请与分享页。

## 安装

1. Octop 升到 **v1.0.3b12+**，先在默认主题确认正常。
2. 管理员登录 → 应用设置 → 主题 → 上传 `octop-lite-full.zip`
   → 对 Octop Lite Full 点「使用」→ 刷新页面。
   **注意**：官方 v1.0.3b12 默认主题的上传有 bug（前端把 multipart
   请求的 Content-Type 写死成 application/json，后端返回 422），
   首次安装若上传报 422，改用手动方式：把 ZIP 解压到
   `~/.octop/themes/octop-lite-full/`（含 theme.json 与 dist/），
   刷新主题页后点「使用」；或用 curl 带管理员 token POST 到
   `/api/admin/themes/upload`（multipart 字段名 `file`）。
   本主题已修复该 bug，装上 Lite 后在主题页上传恢复正常。
3. 验证：登录、专家列表、打开旧会话、发消息、审批卡、Ctrl+K、
   侧栏最近会话、手机浏览器打开、切回默认主题再切回来。

## 回滚

应用设置 → 主题 → 对默认主题点「使用」。若页面打不开（坏主题不自动
回退）：改 `~/.octop/config.json` 里 `theme` 为 `"default"` 后刷新，
或以 `OCTOP_THEME=default` 启动。

## 开发与打包

```bash
npm install
npm run dev        # Vite 开发服务器（需另有 Octop 后端，见 vite 代理配置）
./build-theme.sh   # 构建 + 生成 octop-lite-full.zip
```

产物：`dist/` 约 74 MB（1565 文件，含 .br/.gz 预压缩兄弟文件与
public 静态资源），ZIP 约 36 MB，在官方主题限制内
（压缩 ≤100 MB、解压 ≤250 MB、条目 ≤5000）。

## 上游升级合并流程

1. 拉官方新版仓库，取其 `dashboard/` 覆盖本仓库基线文件
   （保留 `src/lite/`、`theme.json`、`preview.svg`、`build-theme.sh`、
   `README.md`、`LITE_CHANGES.md`、`LICENSE`）。
2. 同步刷新 `src/pages/Agent/Channels/components/channel-catalog.json`
   （源：上游 `src/octop/infra/gateway/channels/catalog.json`）。
3. 按 `LITE_CHANGES.md` 逐项重放对上游文件的修改。
4. 更新 `theme.json` 的 `version` 与 `min_octop_version`（如需），
   跑 `./build-theme.sh`，在测试实例验证后上传覆盖安装
   （同 id 重新上传即替换）。

改动面小（新增文件集中在 `src/lite/`，修改上游文件 13 个且多为
几行），预计每次合并为小时级工作；冲突风险主要在
`SessionList.tsx` / `MinimalAgentSessionNav.tsx` 的挂载点与
`themePalettes.ts` / `theme-vars.css` 的配色块。

## 已知限制

- 官方 v1.0.3b12 默认主题上传主题 ZIP 返回 422（官方前端 bug，
  本主题已修复）；首次安装需手动解压到 themes 目录或 curl 上传，
  见「安装」第 2 步。装上 Lite 后上传功能恢复正常。
- 已在作者的 fnOS NAS 真实 Octop 实例上日常使用（v1.0.7）；
  首次安装仍建议按上面清单验证，重点看最近会话与 Ctrl+K 的数据拉取。
- Web Push / PWA 离线不可用（禁用 SW，见差异 6）。
- 标题搜索只搜标题与专家名，正文搜索待后续本地索引版本。
- 最近会话每次拉取每专家最近 30 条、搜索面板每专家 100 条；
  专家数很多时请求量线性增长（20 秒缓存防重复拉取）。

## 定制与配置服务

主题本身免费开源。也接以下付费服务，有需要请通过 GitHub Issues 留言，
注明 Octop 版本、部署方式（NAS/Docker/桌面）和想实现的效果，评估后报价。

| 服务 | 内容 | 价格 |
|---|---|---|
| 主题小定制 | 配色方案、导航布局微调、最近会话条数/高度等参数调整，交付可安装 ZIP | ¥99 起 |
| 主题功能定制 | 在 Lite 增强层新增一个明确功能，先评估再报价 | ¥299 起 |
| Octop 落地配置 | NAS/Docker 部署、专家搭建、渠道接入、定时任务，按清单交付并陪跑验证 | ¥299 起 |
| 模型路由调优 | 多供应商分流规则、免费额度排序、成本与限流诊断，出具配置与说明 | ¥399 起 |

边界：定制只改 Lite 增强层和配色层，不改 Octop 官方核心逻辑，
上游升级后定制版合并另行报价；远程配置不长期持有客户凭据
（临时账号或共享屏幕操作，交付后客户自行改密）；
不接绕过平台规则的自动化、代充代买账号等与官方条款冲突的配置。
付款：小定制先付后做；功能定制与配置服务先付 50%，交付验证后付清。
售后：交付后 7 天内修复交付范围内的缺陷。

## 支持作者

主题免费开源，日常维护靠业余时间。如果它帮你省了找会话的时间，
欢迎请作者喝杯咖啡；捐赠完全自愿，不影响任何功能使用。

<img src="docs/donate-wechat.png" alt="微信收款码" width="260">
