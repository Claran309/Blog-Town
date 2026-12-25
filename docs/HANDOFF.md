# Handoff — Claran's Blog（小镇版）

最后更新：2026-12-25

## 工作区

- 仓库根目录：`D:\CodeStudy\GoProjects\src\AstroClaranBlog`
- 当前工作目录（Git worktree）：`D:\CodeStudy\GoProjects\src\AstroClaranBlog\town-personal`
- 分支：`personal/claran-latest`
- 远程：`https://github.com/Claran309/Blog-Town.git`
- 生产域名：`https://www.claran-blog.work/`

> 所有 git / npm 命令都必须在 `town-personal` 目录下、用 PowerShell 执行。不要用 WSL 或 bash，这台机器上 WSL 会导致 git worktree 与中文输出异常。

## 部署

- 生产分支：`personal/claran-latest`，push 后 Vercel 自动部署（项目 `claran-town`）。
- 2026-11-21 已合并 `upstream/main` 至 `6fe869a`：同步搜索输入法、悬停光标修复，并按上游精简验证套件。
- 2026-11-26 已合并 `upstream/main` 至 `cba4150`：同步边缘揭示、太阳光照、风车旋转、行人/门禁/加载动效、统一 target 交互和新的 About 页；保留公告牌、本地 About 文案和 Upstash 计数。
- 2026-12-25 已合并 PR #1（`3e39dce`，Milestone 1）：WebP 图片瘦身、3D 场景保活、共享 `town-layout.json`、统一编辑风 CSS 与阅读体验升级、短日记 SPA 与 About 留言板恢复、多模态音视频支持。
- 裸域 `claran-blog.work` 308 跳转到 `www`。
- 经典版旧站：`https://classic.claran-blog.work/`（Vercel 项目 `claran-classic`，分支 `classic`）。
- Twikoo 评论沿用旧站数据，`/about/` 留言板用 `commentPath="/about"`。
- GTM `GTM-KRX3XGVH` 已验证；Clarity `tjr3vkhj8i` 仍需在后台确认。

## Milestone 1 已完成（2026-12-25，PR #1 `3e39dce`）

- **图片瘦身与缓存头**：新增 `scripts/optimize-images.mjs`（支持 `--dry-run`），将 `public/images/` 下大体积 PNG/JPG 批量转 WebP 并同步重写文章引用，静态图片体积从 **48 MB → 7.8 MB**；在 `vercel.json` 增加静态资源强缓存头。
- **3D 场景保活与共享布局**：切页（文章 / 档案 / 短日记 / 关于）时保留已挂载的 Babylon.js 3D 小镇实例，返回小镇免重载；通过构建期生成的 `/data/town-layout.json` 共享布局数据，避免各页面重复内联布局 JSON。
- **统一编辑风 CSS 与 Windows 排版**：统一全站卡片、边框、留白与明暗对比度，修正 Windows 环境下可读字号下限（`>= 12px`）。
- **档案与文章阅读体验升级**：档案页卡片新增字数与阅读元信息；文章页升级为宽幅带框阅读卡片，内置代码块一键复制按钮与正文图片点击灯箱（Lightbox）。
- **短日记 SPA 与 About 留言板恢复**：短日记 `/diary/` 接入应用内 SPA 切换（与小镇公告牌联动）；`/about/` 恢复 Twikoo 留言板（保持 `commentPath="/about"` 与旧站互通）。
- **多模态媒体支持**：文章 Frontmatter 新增 `media` 字段（`video` / `audio` / `bilibili`），正文支持 `![[bilibili:BV...|标题]]` 按需点击加载以及本地/外链 `![[file.mp4]]` / `![[file.mp3]]`（`preload="none"`），`src/data/town-diary.ts` 扩展可选 `videos` / `audios` 字段。

## Milestone 2 进行中 / 新增（2026-12-25）

- **构建期自动 OG 社交分享卡片（`1200×630` PNG）**：
  - 新增 `src/pages/og/site.png.ts`（站点/档案/短日记/关于默认卡）与 `src/pages/og/[id].png.ts`（每篇文章独立生成分享卡，含封面裁切圆角卡片、站点徽章、分类/系列标签、标题摘要与日期字数统计）。
  - 使用 `sharp` + 运行时自动解包 `node_modules/@ibm/plex-sans-sc` 中的 WOFF1 字体为 TTF（缓存于 `os.tmpdir()`）并通过 Pango `fontfile` 渲染全部中英文文字，确保 Windows 与无中文字体的 Vercel Linux 构建环境均 100% 清晰无豆腐块。
  - `src/layouts/TownAppPage.astro` 已接入 `og:image` / `twitter:image`（指向 `/og/<id>.png` 与 `/og/site.png`）并补充 `og:image:width="1200"` / `og:image:height="630"`。
- **3D 场景视觉与 HUD 升级**：同步推进小镇材质着色器、光照氛围、地形细节与交互 HUD 体验优化。

## Milestone 3 小镇美化与伙伴飞地（2026-12-25，分支 `feat/town-beautify-m3`）

- **布局间距、天际线与街区规划**：优化文章建筑间距、分类街区分布与天际线层次，保留既有已发布文章地块的稳定位置与无碰撞约束。
- **高楼立面与友邻聚落升级**：翻新多层建筑上层立面细节与檐口节奏；为友邻聚落小屋扩展多样化造型变体，并在聚落中心草坪新增凉亭地标（`buildHamletGazebo`）。
- **河畔 AI 伙伴飞地与隐私极简轻语**：
  - 新增 `src/data/town-companions.ts`（仅公开 **白龙娘** / **极其猫** / **大肥鱼** 三个名字、屋名、主题色与 5 条轻语，不计入文章数、`wordCount`、档案、搜索索引与 RSS）。
  - 场景挂载三座主题特色小屋（含独立自发光配色脉冲与大肥鱼门前冒泡小水池），点击聚焦后在 ~380ms 舒缓停顿后浮现极简磨砂轻语卡 `CompanionWhisper`（支持「再听一句」「隔壁 →」，聚焦落定即释放 `flightTarget` 避免建筑锁玻璃态，关闭时还原视角），右下角 HUD 快速定位新增「伙伴」入口。
- **街角微道具与生态细节**：新增中心广场马赛克砖饰、2 处条纹遮阳伞咖啡桌、路口指路牌、红色邮筒、停放花车与自行车、农田旁向日葵圃、林间苔藓石灯笼与蘑菇簇，以及春夏河面睡莲与日间盘旋积木海鸥（静态道具保留 `verify:seasons` 零位移不变式，动态/季节元素归入 `atmosphere.ts` 独立清理）。
- **居民外观、彩色雨伞与夜巡提灯升级**：扩展 `minifig-print.ts` / `minifig.ts` 图集至 8×6，新增 4 套日常居民装扮（耳机开发者、贝雷帽画师、围巾旅人/读者、邮差），雨伞扩充为 6 色配色；夜巡守卫提灯拆出独立暖金自发光灯芯并接入 `GlowLayer`，同时在 `atmosphere.ts` 中新增随守卫移动的夜间地面暖光晕。

## Milestone 4 互动生命力、知识脉络与分享体验（2026-12-25，分支 `feat/town-beautify-m4`）

- **全站流量温度计与「镇志迎客碑」交互浮卡**：
  - `api/views.ts` 单次批量上限提升至 `80` 篇；`src/lib/views.ts` 新增自动分片读取与 `readTownTraffic()`（单轮拉取文章阅读量 + 全站合计，本地/预览静默降级不报假零）。
  - 广场新增「镇志迎客碑」地标点击浮卡 `TownChronicleCard`（展示建镇天数、馆藏字数、累计访客/阅读、本地探索足迹与热门地标 / 镇馆长文 Top 3，支持点击直达文章与 `Esc`/遮罩关闭并还原视角）。
- **知识脉络光弧、友邻共鸣与主题漫游路线**：
  - 悬停建筑或友邻小屋（含侧栏友邻项）时，基于 `town-relations.ts` 驱动知识关联光弧与友邻共鸣高亮；本地记录阅读足迹并同步至 3D 场景状态。
  - 左上 HUD 新增可折叠「路线」菜单与精选主题路线条（`Go 后端进阶线` / `Agent 与 RAG 线` / `成长随笔线`），显示 `已读 X/Y` 并支持「下一站 →」平滑巡航定位。
- **居民趣味冒泡与 3D 拍立得明信片**：
  - 新增 `TownChatterBubbles` 投影居民对话冒泡（含日常闲聊、邮差报信、互动轻跳与夜巡警报，带文章关联的气泡可直接点击跳转，不遮挡画布拖拽与底部 HUD）。
  - 新增 `src/lib/postcard.ts` 与右下 HUD「明信片」按钮，将当前 3D 视角合成为 `1440×1120` 拍立得风格 PNG 明信片并下载。
- **文章分享条与 QQ / QZone 卡片元数据**：
  - `TownAppPage.astro` 与 `page-meta.ts` 补充并同步 `<meta itemprop="name|description|image">`，优化 QQ / QZone 分享卡片识别。
  - `ArticleView` 底部新增分享条，支持一键下载 `/og/<id>.png` 分享卡片与复制规范文章链接。

## 历史记录：初始小镇功能（2026-11-19）

### 阶段 0：地标与地块

- `TownFeatureKind` 扩展为 `'about' | 'diary'`，`buildFeature` 按 kind 分发。
- 新增 `TownHamlet` / `TownFriendHut` 数据模型与 `createTownHamlet()`。
- 布局器接收友邻列表，预留地块时避让地标与友邻小屋；若地标压到文章建筑会直接抛错，防止静默丢楼。

### 阶段 1：累计数据与阅读量

- `src/lib/site-stats.ts`：构建期计算文章数、累计字数、运行天数（`siteConfig.launchDate`）。
- `api/views.ts`：Vercel Function + Upstash Redis，`POST` 自增、`GET` 批量读取、`?totals=1` 读全站合计。
- 同 IP + 路径 30 分钟去重；未配置 Upstash 时返回 `enabled: false`，前端显示「—」。
- 文章页 meta 显示「N 次阅读」，切换文章时丢弃过期响应。
- 只在生产域名上报，本地与预览不上报。

### 阶段 2：短日记

- 数据：`src/data/town-diary.ts`（旧站 9 条已迁入，配图压缩为 webp，位于 `public/assets/diary/`）。
- 页面：`/diary/`，按月分组的便签卡片，含日期、地点、心情、可选配图。
- 场景支持两种形态，访客可在顶栏「街区 / 单板」开关实时切换（选择存 localStorage）：
  - `district`（默认）：**沿东侧主路的外侧路段**排列的公告栏，起点推离镇中心，在页面上位于友邻聚落下方。单侧单排、固定 1.9 间距，板间留出草地；最新靠镇中心。
  - 容量 9 块；溢出后最旧的进入**归档区**（路尽头，同侧聚簇、背对、全部倾斜 12°）。
  - 三档新旧：新（漆面完整、4 张便签、花盆）/ 中（风化带、3 张、藤蔓）/ 旧（裸木、板缝、2 张泛黄、藤蔓更密）。
  - 月份用 **2×4 积木数字**立在两行之间的矮石墩上，仅作装饰；精确日期看悬停卡。
  - `single`：风车南侧一块公共布告栏，点击进入 `/diary/`。
- 两套布局数据始终同时存在，切换时只重建公告栏网格，不移动任何文章建筑。
- `siteConfig.diaryLayout` 只作为首次访问的默认值。
- 公告栏有四种形态（木质带檐、软木、黑板、条纹雨棚），避免一排完全相同。
- 朝向固定为 `rotation: 0`，与镇上房屋一致面向广场，不再转向镜头。
- 悬停公告栏浮出名片（日期、心情、正文、打开入口），点击跳到 `/diary/#<entry-id>` 并高亮对应卡片。

### 导航调整

- 桌面侧栏只保留「名片 / 列表 / 分类 / 标签 / 友邻」，关于与短日记移到顶部导航。
- 移动端抽屉仍保留这两个入口，因为窄屏下顶栏链接会隐藏。
- `vercel.json` 中 `/diary` 指向经典版的三条跳转已移除。

### 浮标修复

- 右侧边缘的浮标会溢出视口：新增 `is-flipped` 自动翻转（文章、地标、友邻、日记四种浮标都覆盖）。
- 友邻小屋悬停原本不出名片，只有选中后才显示：现在悬停即预览，选中后钉住。

### 阶段 3：友邻聚落

- 主城区东南外侧新增聚落：9 间小屋沿弧线排开，一条土路接入，外圈有矮桩。
- 侧栏友邻列表改为「选择」+「访问」两个动作；选中后镜头缓动平移、小屋高亮、上方浮出名片，列表保持展开。
- 小屋不计入文章建筑、系列楼层与文章数量。

## 验证

```powershell
npm run verify
```

当前状态：全部通过（内容、四季、Markdown、RSS）。上游新增的 `verify:features` 依赖其外部计数服务，本分支保留 Upstash，因此不放进默认 `npm run verify`。

本地预览：

```powershell
npx astro preview --port 4324 --host 127.0.0.1
npx astro preview stop
```

> `npm run dev` 在这台机器上不可用（`node_modules` 是指向 `D:\Temp\Blog-Town-analysis\node_modules` 的 junction，Vite 拒绝加载 React 岛）。用 `build + preview` 验证。

### 生产域名本地验证

`astro.config.mjs` 已放行 `claran-blog.work` 与 `www.claran-blog.work` 作为 preview host，可用
`--host-resolver-rules=MAP www.claran-blog.work 127.0.0.1` 启动 Chrome，并用 `page.route` 拦截 `/api/views` 来验证计数链路。

### 统计口径

- `wordCount` 与经典站 `SiteStats.astro` 使用同一算法：先剔除 fenced code block 与行内代码，再统计 CJK 字符 + 非 CJK 词。改算法会让新旧站数字对不上，动之前先跑对比。
- `siteConfig.launchDate` 为 `2025-10-12`，继承经典站建站日，所以运行天数跨域名连续。
- 当前累计字数 112,450，与经典站一致。

## 统计后端（已配置）

- Vercel Marketplace 已安装 Upstash for Redis，资源名 `claran-town-kv`，连接 Production + Preview。
- 环境变量由 Vercel 自动注入为 `KV_REST_API_URL` / `KV_REST_API_TOKEN`；`api/views.ts` 同时兼容 `UPSTASH_REDIS_REST_*` 命名。
- 已验证：preview 部署的 `/api/views` 可读写，30 分钟去重、非法路径 400、非法方法 405 均正常。
- 全站计数已写入历史基线：**26,000 浏览量 / 7,200 访问人数**（按经典站 2025-10-12 起的 GTM 流量估算，非实测值）。单篇阅读量从上线当天开始累计。

## 上线前需要你处理

1. 在 Clarity 后台确认 `tjr3vkhj8i` 有数据。
2. 若要修正历史基线，直接改 Redis 的 `views:site:pageviews` 与 `views:site:visitors`。

## 已知遗留

- `tmp-*.png`、`scripts/.tmp-*.mjs`、`output/` 已加入 `.gitignore`，不要提交。
- 阅读量从接入当天开始计数，不继承经典站历史数据。
- 项目页面（ClaranCloudDisk / ClaranAIM）仍未做。
- 已完成 `public/images/` 批量 WebP 压缩（`scripts/optimize-images.mjs`）与 `loading="lazy"`，暂未接入 Astro 运行时图片管线（静态直出更贴合当前 SPA + 3D 架构）。

## 协作约定（重要）

- 用户使用中文交流，回复保持简洁、直接。
- **涉及新功能或较大 UI 改动，必须先讨论方案、得到用户确认后再动手**；小文案/小样式修正可以直接做。
- 不要提交 `tmp-*`、`scripts/.tmp-*`、`output/` 等临时产物。
- 部署流程：改完 → `npm run verify` → commit → push `personal/claran-latest` → 等 Vercel → 用 Playwright 验证生产站。
