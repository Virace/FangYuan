# FangYuan 项目开发规范

## 1. 适用范围与权威来源

本规范适用于仓库内的主题源码、构建脚本、测试、配置和项目文档。规则优先级为：当前任务的用户要求、目录内更具体的 `AGENTS.md`、根目录 `AGENTS.md`、本文件及其他项目文档、仓库真实代码与命令输出。

每轮修改代码、配置或测试前至少读取 `AGENTS.md` 和本文件；涉及产品范围、硬约束或模块边界时，再分别读取 `PRODUCT.md`、`PROJECT_CONSTRAINTS.md`、`PROJECT_DESIGN.md`。`package.json` 是可执行命令的事实源，文档与其不一致时先核实并同步修正。

## 2. 技术栈与真实命令

- 构建环境使用 Node.js `>=22.23.4`，本地与 CI 基线为 `.nvmrc` 中的 `26.15.1`。静态托管不需要 Node。
- 包管理器使用 Aube `2.14.0`，由 `package.json` 的 `devEngines.packageManager` 固定。提交 `aube-lock.yaml`，安装策略在 `aube-workspace.yaml` 中维护。
- 模块：ESM；`package.json` 使用 `"type": "module"`。
- 应用采用 Astro 7 静态构建和 TypeScript 7 严格配置。交互 island 使用 Svelte 5 runes，样式以 Tailwind CSS 4 和 `src/styles/` 为主。
- 检查工具包括 Astro 类型同步、TypeScript 与模板映射器、Svelte Check、Biome、Node.js test runner 和 Playwright。

### 安装与运行

| 用途 | 命令 |
| --- | --- |
| 可复现安装 | `aube install --frozen-lockfile` |
| 本地开发 | `aube run dev` |
| 内部 demo 开发 | `aube run dev:internal` |
| 外部站点开发 | `aube run dev:external` |
| 生产构建 | `aube run build` |
| 内部 / 外部构建 | `aube run build:internal` / `aube run build:external` |

主线和 Pages 工作流从 `devEngines.packageManager` 读取 Aube 版本，在独立检出目录运行 `aube ci`。该命令会重建 `node_modules/`。本地使用表中的冻结安装命令。更新依赖时一起审阅清单和锁文件，保留 `aube-workspace.yaml` 的构建许可和项目内虚拟存储设置。

### 静态检查与格式化

| 用途 | 命令 |
| --- | --- |
| 同步 Astro 生成类型，再执行完整类型检查 | `aube run check` |
| 已同步时单独检查 TypeScript、Astro、Svelte 与声明隔离 | `aube run type-check` |
| Svelte 组件 | `aube run check:svelte` |
| `src/` Biome 检查 | `aube run lint` |
| `src/` Biome 安全修复与格式化 | `aube run format` |

`aube check` 检查依赖链接。`aube run check` 先运行 `astro sync`，再调用 `type-check`。干净检出或更换内容源后从 `check` 开始，已执行该入口时无需重复运行 `type-check`。TS 7 使用 `--runExternalCode` 加载 `tsconfig.json` 中的 Astro 和 Svelte 映射器，仅在信任的工作区和已审阅的依赖上执行。另用 `check:svelte` 检查 Svelte 编译器和无障碍诊断。

`aube run format` 和 `aube run lint` 只覆盖 `src/`，不重排根配置、`scripts/` 和 `tests/`。

Biome 解析 Markdown frontmatter，但保留代码块、frontmatter 和 HTML 示例的原文，避免格式化改变演示行号或内容语义。

### 测试入口

| 层级 | 命令 | 用途 |
| --- | --- | --- |
| 快速默认测试 | `aube run test` | 委托给 `test:node`，验证项目自有逻辑、脚本和边界适配 |
| Node 测试明细入口 | `aube run test:node` | 直接运行 `tests/*.test.mjs` |
| 构建集成 | `aube run test:build` | 串行准备真实 Astro 产物矩阵，并验证 GitHub 快照在内容缓存复用时刷新 |
| 核心浏览器回归 | `aube run test:e2e` | 构建内部 demo 后运行关键导航、交互与可访问性流程 |
| QingYan 浏览器专项 | `aube run test:e2e:qingyan` | 显式开启测试 API 的内部构建，验证通知、点赞、评论及验证码；与默认浏览器回归串行运行 |
| 完整系统测试 | `aube run test:system` | 依次运行快速测试、构建矩阵和核心浏览器回归 |

需要保留构建验证材料时，设置 `FANGYUAN_TEST_KEEP_ARTIFACTS=1` 后运行 `aube run test:build`。该模式保留本轮 `.temp/test-builds/run-*/` 和 Astro 生成状态，并跳过旧验证目录清理，便于人工检查与按精确路径手动清理。

## 3. 代码组织

- `src/pages/` 负责 Astro 路由入口与页面拼装，不复制内容、固定链接或配置合并规则。
- `src/layouts/` 负责页面骨架和跨页生命周期。
- `src/components/` 放可复用 UI；静态结构优先 Astro，需要浏览器状态的局部交互使用 Svelte island。
- `src/utils/` 承载稳定的内容、URL、站点输入、评论和浏览器工具逻辑；纯逻辑优先从页面中抽离后直接测试输入输出。
- `src/config.ts`、`src/default-config.ts`、`src/types/config.ts` 和 `src/content.config.ts` 是配置、默认值、类型与内容 schema 的中心点。
- `src/content/` 是仓库内 demo 内容基线；外部真实站点由 `FANGYUAN_SITE_ROOT` 指向，默认本地目录 `site/` 不进入版本控制。
- `scripts/` 放站点初始化、迁移、构建包装、Cloudflare demo 和 QingYan 本地联调工具。
- `tests/` 放 Node 行为测试与构建矩阵，`tests/e2e/` 放 Playwright 浏览器测试。

只有一个能力拥有多个相关模块、稳定公开面或独立测试边界时才新增子目录；不为单文件制造 `service`、`helper` 或其他形式分层。页面依赖中心配置与工具，工具不得反向依赖具体页面组件。

## 4. 命名与文档

### 文件与公开结构

- Astro / Svelte 组件使用 `PascalCase`；工具、常量和插件文件使用描述性 `kebab-case`。
- TypeScript 类型、接口和组件使用 `PascalCase`；函数、变量和对象字段使用 `camelCase`。
- 真正跨作用域且不可变的模块常量使用 `UPPER_SNAKE_CASE`；局部只读值仍使用语义化 `camelCase`。
- 环境变量使用 `FANGYUAN_*`、`PUBLIC_FANGYUAN_*` 或已有外部系统前缀的 `UPPER_SNAKE_CASE`。

### 变量与函数

- 标识符使用英文并表达角色或单位，例如 `postCount`、`firstVisiblePage`、`siteSourceContext`；除数学坐标、极小循环索引或上游约定外，不使用 `l`、`r`、`i`、`tmp`、`data`、`map` 一类无法独立说明含义的名字。
- 集合使用复数名；映射表写明键和值的语义，例如 `translationByLocale`。
- 布尔值优先使用 `is`、`has`、`can`、`should`；现有外部配置契约中的 `enable` 字段保持兼容，不为内部风格破坏 schema。
- 纯读取使用 `get`，带解析或归一化语义使用 `resolve`、`parse`、`normalize`，合并使用 `merge`，事件回调使用 `handle` 或明确动作名。
- 允许稳定领域缩写：`API`、`URL`、`HTML`、`CSS`、`DOM`、`RSS`、`TOC`、`ID`、`QR`；其他缩写应在当前模块中清楚且无歧义。
- 框架和外部契约名称不得为内部风格而改写，例如 Astro 路由导出的 `GET`、locale 标识 `zh_CN`、frontmatter 字段和 QingYan 请求字段。

公开类型、配置 schema、环境变量和非显然不变量需要说明契约或原因。注释不逐行复述实现、不记录修改过程、不保留失效说明；能由准确命名表达的内容不再写注释。

## 5. 错误与日志

- 构建期配置、内容、资源和固定链接错误应尽早失败，并提供用户可执行的消息；不得静默回退到可能发布错误内容的状态。
- 面向浏览器用户的错误只暴露操作结果和恢复路径，不显示本机路径、内部字段路径、堆栈、令牌或原始后端错误。
- QingYan 等外部服务未配置或运行时关闭时，相关 UI 按现有能力开关隐藏；网络失败应保留页面主体可用性。
- 脚本进程以非零退出码表示失败，诊断可写入标准错误；稳定自动化若依赖错误分类，应使用可测试的返回值或错误类型，而不是解析随意文案。
- 日志和测试产物不得记录密钥、Cookie、授权头、个人联系信息或真实站点私有内容。开发令牌只能使用明确的本地假值。

当前项目没有跨模块统一机器错误码体系；只有出现真实消费者契约时才建立，不预先制造编号。

## 6. 变更门禁

修改过程中实时纠正本轮新增或直接涉及的命名、导入、路由和包边界问题，不借局部任务扩大为全仓库整理。代码、脚本、命令或外部接口发生变化时，同步检索并更新直接相关文档。

### 按改动范围选择检查

- `.astro`、路由、页面拼装、内容挂载或构建集成：`aube run check`。
- `.svelte`：`aube run check:svelte`。
- `.ts`、类型、配置导出或浏览器工具：`aube run type-check`。
- `src/` 代码完成上述检查后运行 `aube run lint`；仅在 Biome 报可修复问题时运行 `aube run format`，再复跑 `aube run lint`。
- 项目自有逻辑、脚本或配置行为：运行相关 Node 测试，交付前至少运行 `aube run test`。
- 构建路径、内容输入、资源、Astro 配置或产物行为：运行 `aube run test:build`。
- 跨页导航、Svelte island、可访问性或浏览器生命周期：运行相关 Playwright 文件；完整交付运行 `aube run test:e2e`。
- 系统级初始化、发布候选或跨多个层级的改动：运行 `aube run test:system`，并叠加命中的静态检查。

### 测试策略

测试目标是防止内容或配置被错误解析、构建产物路径漂移、关键页面行为在导航后失效，以及外部能力开关破坏默认站点体验。

| 风险或稳定契约 | 可观察行为 | 最低有效证据 | 环境与位置 | 执行时机 |
| --- | --- | --- | --- | --- |
| 配置、固定链接、排序、迁移或脚本规则回归 | 给定输入得到稳定输出或明确失败 | Node 行为测试 | `tests/*.test.mjs`，无实时网络 | 修改对应规则时；默认快速门禁 |
| 外部 / 内部内容源、资源或 GitHub 快照缓存行为不一致 | 隔离构建产出正确 HTML / XML / 资源；同稿缓存下快照可刷新，非法输入明确失败 | 真实构建集成 | `tests/site-build.integration.mjs`、`tests/github-card-build.integration.mjs`，串行准备 Astro 产物 | 修改构建、内容输入、资源或快照生命周期时 |
| Swup 导航、island 交互或可访问性退化 | 浏览器中的标题、焦点、面板、主题、TOC 和 ARIA 行为正确 | Playwright E2E | `tests/e2e/`，内部 demo 构建与 Chromium | 修改浏览器交互或完整交付时 |
| 视觉布局或字体产生非语义变化 | 检查不同视口下正文和控件的可见性、尺寸、滚动前后的位置及遮挡，字体与光影由人工看图复核 | 本机 BSK 布局测量与截图 | 固定视口及主题，流程、基线和报告仅保存在被忽略的 `.visual/` | 明确视觉任务或发布前抽查 |
| QingYan / Cloudflare 真实部署差异 | 预发布环境能完成真实网络交互且不泄露内部错误 | 本地 mock/适配测试 + 预发布人工验收 | 本地测试不替代生产服务 | 修改外部契约或部署配置时 |

优先用现有行为测试或一次性复现验证问题。只有长期契约缺少有效证据时才增加持久测试。新增测试或变更验收预期前，说明用户可见风险、独立判断依据和已有检查的缺口。探索性 UI 和未稳定的第三方行为先以验收场景为准。

不得新增读取 `src/` 源码后用字符串或正则断言实现细节的测试。纯文案、注释、格式、私有重命名、文件移动和装饰性视觉调整通常使用目标 diff、静态检查或人工验收，不为测试数量新增自动化。

视觉品质、真实移动设备、生产 CDN / 缓存、真实 QingYan 服务和部署平台差异不能由默认本地测试完全证明，发布前按变更风险人工验收。系统测试不包含视觉快照，也不连接实时外部服务。

GitHub 卡片的构建与浏览器用例复用测试专用请求替换层和固定公开 payload，不访问实时 GitHub，也不使用真实令牌；生产构建保持实际 API 获取与失败降级。

## 7. 正式版本

新功能从 `develop` 拉出子分支，通过 PR 集成。发布前的小修、版本号和变更日志也在开发线收口。维护者核对 `package.json` 与 `CHANGELOG.md` 的版本后，从 `develop` 向 `main` 提 PR。主线校验通过后使用 merge commit 合入，让 Git 保留两条长期分支的共同历史。

正式版使用 `主版本.次版本.修订号`。兼容修复升修订号，兼容的新功能升次版本。移除公开能力、更改固定链接语义或要求既有站点迁移配置、内容或集成时升主版本。公开契约见 `PROJECT_CONSTRAINTS.md`。站点配置迁移编号 `fangyuanConfigVersion` 独立维护。

正式标签采用 `vX.Y.Z`，指向该版本在 `main` 上的合并提交。GitHub Release 使用同一标签。需要对外分发候选版时使用 `vX.Y.Z-rc.N` 并标为预发布。

## 8. 项目例外

- `develop` 是日常集成分支，`main` 只承载正式版；是否使用预发布分支按当轮发布决定。普通开发从 `develop` 建子分支。
- `site/` 是被忽略的本地外部数据源，不是仓库 demo 基线；默认可复用行为写入 `src/default-config.ts`。
- `public/` 不作为新增主题资源的默认入口；主题固定资源放 `src/theme-assets/`，可覆盖 demo 资源放 `src/assets/`，外部站点资源放 `<siteRoot>/assets/`。
- `client:only="svelte"` island 在 Swup 切页后仍依赖的关键定位、状态和过渡样式放入全局样式，不只放组件局部 `<style>`。
- Biome 仅负责 `src/` 的日常格式与 lint；脚本、测试和根配置维持其现有风格，除非专项任务明确调整工具覆盖范围。
- README 是阶段收口文档；语义未稳定的开发中间态不提前写入。
