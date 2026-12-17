# admin-console

基于 React、TypeScript 和 Vite 的管理后台，提供数据看板、文章管理、频道管理、用户管理和基于角色的权限控制。项目使用 Ant Design、React Router、TanStack Query、Axios、MSW 和 Apache ECharts。

## 环境与启动

本地搭建时使用 Node 24.6.0、npm 11.5.1；项目要求 Node 24 或更高版本。

```bash
npm ci
npm run dev
```

打开终端中 Vite 提供的地址，访问 `/admin/articles`。本地 Mock 和线上演示的初始管理员账号为 `admin`、密码 `admin-demo`。登录后会返回原访问地址。文章列表提供分页、筛选、排序、详情、新增、编辑和删除。

频道管理位于 `/admin/channels`，支持按名称搜索、新建、改名、启用、禁用和删除频道。点击关联文章数量可以打开该频道的文章列表。

数据看板位于 `/admin/dashboard`，展示文章总数和各状态统计、状态分布、各频道文章数量，以及最近 12 个月的新增趋势。点击统计卡可打开对应文章列表。

## 用户与权限

点击顶栏昵称打开账号菜单。所有角色均可查看用户名和角色、修改自己的昵称。修改密码需要输入原密码，成功后需重新登录，请先保存正在编辑的内容。

用户管理位于 `/admin/users`。管理员可以按用户名、角色、状态筛选用户，创建账号、编辑昵称、分配单一角色、启禁用、重置密码和删除账号。用户名创建后不可改。当前管理员不能禁用、删除自己或修改自己的角色。

| 初始账号   | 初始密码        | 权限                                                     |
| ---------- | --------------- | -------------------------------------------------------- |
| `admin`    | `admin-demo`    | 全部合法操作，含自审、管理用户和频道、删除文章和导出 CSV |
| `editor`   | `editor-demo`   | 新增、复制、编辑、提交和撤回审核，查看审核记录           |
| `reviewer` | `reviewer-demo` | 审核通过、驳回、下架，查看审核记录                       |
| `viewer`   | `viewer-demo`   | 只读                                                     |

四个角色均可看数据看板、文章和频道。访客不能查看内部审核意见。第一版按角色授权，不限制文章所有权。CSV 在浏览器生成，导出权限只控制应用内的导出操作。

演示账号随本地 IndexedDB 保存，请勿使用真实密码。旧版演示数据首次升级需重新登录，保留文章、频道和图片。每个账号在本地保留一个有效会话，禁用、删除或重置密码会撤销会话。角色变化从下一次接口请求开始生效，切回标签页或遇到 403 会刷新当前身份。MSW 仅用于演示，生产环境由服务端对每次请求鉴权。

用户接口位于 `/api/admin/users`。GET 接受 `keyword`、`role`、`status`、`page`、`pageSize`，返回 `{ items, total }`。POST 接受用户名、昵称、角色和初始密码。PATCH `/:id` 可更新昵称、角色或状态。新增和编辑返回用户资料，不含密码和会话标识。DELETE `/:id` 和 POST `/:id/reset-password` 成功返回 204。

## 数据与 Mock

- `.env.development` 的 `VITE_ENABLE_MOCK=true` 开启开发环境 MSW，启动时先等待 worker 就绪，再挂载应用。
- Mock 提供 35 篇种子文章和技术、产品、随笔三个频道，拦截真正的 Axios HTTP 请求。文章、频道和封面保存在浏览器的 IndexedDB 中，同一浏览器配置和站点地址下的标签页共享数据，刷新后也能读取。
- IndexedDB 随站点隔离。首次访问时使用种子数据，清除该站点的 IndexedDB 会恢复种子数据。
- 设置 `VITE_ENABLE_MOCK=false` 可关闭 Mock；须另行提供真实的认证、文章、频道、上传和用户管理服务。
- 文章列表和详情均须返回 `status` 和非负整数 `reviewRound`，普通响应不含审核意见。列表 GET 支持按 `status` 筛选。创建和 PATCH 只接受标题、正文、频道、封面，禁止指定状态或轮次。
- 频道列表 GET 返回 `{ items }`。每项包含 `id`、`name`、`enabled`、`createdAt`、`updatedAt` 和 `articleCount`。新增 POST 接受 `{ name }`，更新 PATCH 接受 `name` 和/或 `enabled`，两者都返回保存后的频道。删除 DELETE 成功返回 `204`，仍有关联文章时返回 `409`。
- 数据看板通过 `GET /api/admin/articles/stats` 获取全量聚合。响应包含 `total`、`published`、`draft`、`pending_review`、`rejected`、`archived`、`byChannel: { channelId, count }[]` 和 `createdByMonth: { month, count }[]`。新增趋势基于当前文章的 `createdAt`，按北京时间返回含当月在内的最近 12 个自然月，月份使用 `YYYY-MM`，没有新增的月份补零。
- 生产构建默认不会启动 MSW；设置 `VITE_DEMO_MODE=true` 可部署无后端的演示版。正式使用需要关闭演示模式并提供真实 `/api` 服务或反向代理。
- 本仓库不包含真实认证后端、服务器数据库、Redis 或自动保存。

### 认证与个人信息接口

正式环境沿用同源 `/api`。真实后端需要提供以下接口。

| 接口                             | 请求与响应                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/login`           | 接收 `{ username, password }`。成功返回 `{ id, username, nickname, role, permissions }` 并设置会话 Cookie。凭据错误返回 `401`。 |
| `GET /api/auth/me`               | 会话有效时返回 `{ id, username, nickname, role, permissions }`，其中 `id` 为正整数。未登录或过期返回 `401`。                    |
| `PATCH /api/auth/me`             | 接收 `{ nickname }`，仅更新当前会话用户的昵称，成功返回与 GET 相同的完整用户信息。                                              |
| `POST /api/auth/change-password` | 接收 `{ currentPassword, newPassword }`。原密码错误或新密码无效返回 `400`，成功撤销会话、清除 Cookie 并返回 `204`。             |
| `POST /api/auth/logout`          | 撤销会话并清除 Cookie，成功返回 `204`。                                                                                         |

两个自助修改接口均由服务端根据会话确定用户，会话失效返回 `401`。

后端为会话 Cookie 配置 `HttpOnly`、`Secure` 和合适的 `SameSite`，对写入请求实施 CSRF 防护，并对 `/api/admin/*` 逐请求鉴权。认证接口响应应禁止缓存。演示环境使用浏览器可读的 Mock Cookie 模拟会话，默认 8 小时有效，同站点的标签页共享。

### Mock 请求异常排查

- 切回标签页时，应用会先恢复当前页面的 Mock 拦截，再从共享的演示数据重新查询过期内容。
- 若 Chrome 已有 `mockServiceWorker.js` 控制器，但 API 仍返回 HTML，请检查 **Application → Service Workers → Bypass for network** 是否开启，并确认开发 Mock 已启动。控制器存在不等于当前请求被拦截。
- Mock 开启时，未被拦截而到达 Vite 的 `/api` 请求返回明确的 `503 / MOCK_NOT_INTERCEPTED` JSON 错误，不再回退到前端 HTML。
- API 层在进入 Query 缓存前校验文章、统计和频道响应；HTML 或错误结构会报 `INVALID_RESPONSE`，不会被当成成功的空列表。此类配置/契约错误不自动重试；界面提供明确的查询重试入口，写请求不会因此重复提交。
- 修正浏览器设置或启动配置后点击“重试”；若此前已经缓存了 HTML，先刷新一次页面，清掉旧的内存缓存。正常的新鲜缓存仍可复用，查询或重置不一定产生新网络请求。

## 主要规则

- 默认第 1 页，每页 10 条，无筛选，按创建时间与 ID 倒序。
- 创建时间 `createdAt`、更新时间 `updatedAt` 均支持升序/降序；时间相同时按 ID 同方向排序。两列表头按 URL 显示单一激活排序。
- 新增时两个服务端时间相等，编辑成功仅刷新 `updatedAt`，客户端不能覆盖时间字段。
- 切换排序字段或方向回到第 1 页，保留每页数量和已生效的筛选条件。
- “重置”清空筛选草稿和 URL 参数，恢复全部默认条件；默认地址下也可清空草稿，不强制失效缓存。
- URL 保存已提交的查询条件；筛选草稿由 Form 管理。若频道查询成功后发现 URL 指向已不存在的频道，可单独清除频道筛选并保留其他条件。
- 频道名称去除首尾空白后限 1–20 个字符，启用和禁用频道共用同一名称范围。改名保留频道 ID，文章与导出使用最新名称。
- 关联文章数包含所有状态。存在关联时不能删除频道。禁用频道仅限制新增关联，已有文章仍可保留原频道并编辑、流转、筛选、统计和导出。复制禁用频道下的文章时需重新选择频道。
- 新建和复制均生成草稿，审核轮次为 0。列表支持五种状态筛选，筛选写入 URL，服务端在排序和分页前应用筛选。
- 列表中可下架已发布文章，支持批量下架。管理员可单篇或批量删除草稿、已驳回和已下架文章，删除时同步清理审核记录。待审核和已发布文章禁止编辑、删除。
- 查询新鲜时间 1 分钟，无组件使用后缓存保留 5 分钟。
- 编辑器先准备好数据再初始化，旧缓存须刷新成功；初始化后的草稿不跟随后台数据回填。
- 新增成功返回默认列表，通过“查看文章”直接进入刚新增的详情。
- 编辑、删除与新增均区分写入失败和后续查询刷新失败；查询重试不会重复提交写入。
- 返回按钮使用经过校验的列表来源地址，无来源时返回默认列表；不篡改浏览器后退行为。

## 文章审核

1. 在列表中对草稿（`draft`）或已下架文章（`archived`）点击「提交审核」。文章进入待审核（`pending_review`），轮次加一。撤回后回到草稿。
2. 按「待审核」筛选，点击「审核」查看详情。通过后立即发布（`published`），驳回（`rejected`）必须填写原因。管理员允许自审，所有角色都必须走审核流程。
3. 已驳回文章保存后回到草稿，不要求内容发生变化。下架后可直接重新送审，也可先编辑保存为草稿。详情页按时间倒序展示每轮提交、撤回和审核结果。
4. 旧版 IndexedDB 数据保留原状态，缺少轮次时补 0，不补造历史。状态变更与审核记录由 Mock 在同一事务中保存。

以下接口相对 `/api/admin/articles/:id`，POST 成功返回更新后的文章。权限不足返回 403，非法流转或轮次不匹配返回 409，客户端刷新后需重新确认。

| 接口                  | 权限                      | 请求或响应                                                   |
| --------------------- | ------------------------- | ------------------------------------------------------------ |
| POST /submit-review   | `article:submit-review`   | 无参数                                                       |
| POST /withdraw-review | `article:withdraw-review` | `{ reviewRound }`                                            |
| POST /approve         | `article:approve`         | `{ reviewRound, comment? }`                                  |
| POST /reject          | `article:reject`          | `{ reviewRound, comment }`，原因不能只有空白                 |
| POST /archive         | `article:archive`         | 无参数                                                       |
| GET /review-records   | `article:review-history`  | 返回审核记录数组，含轮次、操作、前后状态、操作人、意见及时间 |

## 代码格式化

```bash
npm run format        # 批量格式化
npm run format:check  # 检查格式
```

`npm ci` 会启用 Git 提交钩子。提交前会自动格式化暂存的文件，并暂存格式化后的内容。

在 VS Code 安装工作区推荐的 Prettier 扩展后，支持的文件会在保存时自动格式化。

## 测试与构建

```bash
npm run test:run
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e -- --project=chromium
```

单元及集成测试使用独立 QueryClient、MemoryRouter、真实 Ant Design 组件与 Node MSW。jsdom 测试关闭组件动画以避免依赖 CSS 过渡时钟；浏览器测试使用实际动画和开发应用。Playwright 自行启动 5173 端口的开发服务器，运行前确保该端口未被其他服务占用。

若浏览器下载受限而本机已安装 Google Chrome，可使用 `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --project=chromium`。本次浏览器验收采用了该方式，使用系统 Chrome 157；Playwright 默认仍使用其配套 Chromium。

生产文件生成在 `dist/`；`npm run build` 本身不启动生产服务器，也不表示已经对接真实后端。

## 文档

- [设计方案](docs/superpowers/specs/2026-11-17-article-admin-design.md)
- [实施计划](docs/superpowers/plans/2026-11-17-article-admin-implementation.md)
- [双时间排序与重置增量设计](docs/superpowers/specs/2026-11-18-article-time-sorting-design.md)
- [增量实施计划](docs/superpowers/plans/2026-11-18-article-time-sorting-implementation.md)

本项目使用本地 Git 进行版本管理；远程仓库和推送需单独配置与授权。已版本化的 `.env.development` 只保存公共 Mock 开关，密钥或个人配置应放入已忽略的 `.env.local`，不要写入源码或提交。

## 部署到 Vercel（MSW 演示版）

1. 在 Vercel 导入此 GitHub 仓库，Framework Preset 选择 **Vite**，Root Directory 保持仓库根目录。
2. Node.js 选择 **24.x**，构建命令为 `npm run build`，输出目录为 `dist`。
3. 添加环境变量 `VITE_DEMO_MODE=true`，选中需要的 Production 和 Preview 环境，然后部署。修改环境变量后须重新部署。
4. 打开 `/admin/articles`，验证列表、新增、编辑、删除及详情页刷新。

仓库的 `vercel.json` 已配置 `/login` 和 `/admin/*` 的路由回退；API 路径不会被重写为 HTML。MSW 在浏览器启动时就绪后再挂载应用，`public/mockServiceWorker.js` 随静态资源发布。

演示模式无需后端或数据库。文章、频道和封面保存在同站点的 IndexedDB 中，刷新后仍可访问。需要允许浏览器 Service Worker，且不要启用其 Bypass for network。

正式对接后端时移除 `VITE_DEMO_MODE` 或设为 `false`，并配置 `/api` 代理。所有 `VITE_` 变量都会进入浏览器代码，不能用于保存密钥。

### GitHub 自动部署

Vercel 项目 `wjf2/article-admin` 已关联 `hzwangjiangfeng/admin-console`，生产分支为 `main`。推送或合并到 `main` 后，Vercel 自动构建并更新生产站点；其他分支用于预览部署。Production 和 Preview 环境已配置 `VITE_DEMO_MODE=true`。

- 线上入口：https://admin-console-wjf.vercel.app/admin/articles
- 部署记录：https://vercel.com/wjf2/article-admin/deployments

如果自动部署停止，请检查 Vercel 项目的 Git 关联，以及 GitHub 中 Vercel App 对本仓库的访问权限。
