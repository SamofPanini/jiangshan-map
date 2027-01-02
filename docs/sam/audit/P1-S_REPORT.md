# P1-S 报告｜浏览器端年份切换、视域与恢复（第一段）

- 来源：Sam 2027-01-02 13:27 JST「已完成合并，确认后可回到之前的规划推进」；频道派发本线程（P1-S 浏览器端年份切换、视口与恢复）。没有单独的任务单，验收口径按 §2 从 ROADMAP 与既有记录推出，写在本报告里。
- 执行：频道执行线程，2027-01-02；基线 main `146ff902a08e97d50a8a9540d19a8ef2c4c7a0f6`（上游 d138671 并入）；分支 `claude/project-thread-hbpntz`
- 提交：`d889445`（第一段）→ 本次返工提交（验收 B 的四处与锁的范围，见 §9）
- 状态：**返工完成，待复验**。未合入 main，未推 main，未开 PR，未发布。

## 0. 开工前：新 main 与门槛

先在仓库里核了同步页 §19.4 的说法，再从新 main 开分支。

| 项 | 结果 |
|---|---|
| `origin/main` | `146ff902a08e97d50a8a9540d19a8ef2c4c7a0f6`，父提交 `dda2fd2b…` 与 `3cd3c700…`，与 §19.4 一致 |
| GitHub 上 main 的检查 | `Atlas Integrity CI`（push）成功；`Deploy GitHub Pages` 三个任务全部跳过 |
| `validate_atlas.js` | exit 0 |
| `build_atlas.js --check`、`perf_budget.js --check` 及 ci.yml 其余上游检查（拓扑、府州、战国、引用、繁体、专题、README、两个 Worker、Tier-A） | 全部 exit 0 |
| `audit_layout.js --check` | **本机跑不了**：找不到 headless Chrome。Playwright 的浏览器下载被本环境拒绝，与 1 月 1 日两个线程的情况相同。GitHub 上 main 的 CI 已跑过这一步并通过 |
| `node --test scripts/sam/*.test.js` | 9/9 |
| `accepted_provenance.js --check` | `ACCEPTED RECORD OK entries=1`（`e9145ff` 在 main 第一父链上） |
| Python 回归 | 只有登记过的那条已知失败：`build_huanghe1938_bmap_v3_test…test_repeat_and_g6_t2_ignored`，末位 `…277017` 对 `…277018`，与 dda2fd2 记下的跨机器失败相同 |
| `check_publish.js` 三份示例包 | 各 `PUBLISH REFUSED errors=0 blocks=27`；`--baseline e9145ff` 相同；`--baseline de094a0` 仍 `errors=1` |

没有不符，冻结按频道的说法视为解除。

## 1. 交付物清单

| 路径 | 内容 |
|---|---|
| `js/sam/research_layer_core.js`（改） | 纯函数：`sha256Hex`（纯 JS）、`parseResearchView`／`formatResearchView`、`parseSceneFlags`、`sceneStateFromQuery`、`buildScene`、`validateScene`、`compareScene` |
| `js/sam/research_layer.js`（改） | 视域与三个标志进网址；镜头停稳后同步网址；换年份保持视域（可关）；启动时应用 `research_view`；状态栏改位置、可收起；点选改为按命中栈判断；导出场景、读回场景；加载时保留数据字节 |
| `index.html`（改，只动 `sam-research-intake` 一段） | 加载失败时保留的研究参数多了四个；失败提示从 `bottom:100px` 改到搜索框下方 |
| `scripts/sam/research_scene.test.js`（新） | 11 组 |
| `scripts/sam/research_layer_core.test.js`、`scripts/sam/upstream_intake_loader.test.js`（改） | 假控制器补上新包装的方法桩，取数改为带 `arrayBuffer`；失败提示位置的断言改为 `top:56px`（假 DOM 没有搜索框时的兜底）；加载测试的输入网址加上四个新参数 |
| `docs/sam/audit/P1-S_mutants.js`（新） | 24 个变异体 |
| `docs/sam/audit/P1-S_browser/`（新） | WebKit 实测脚本：`srv.js`、`wd.js`（取自 upstream-intake-review）、`p1s_browser.js`（36 项）、`p1s_notice.js`（失败提示 6 项）、`p1s_years_timing.js`（年份边界与计时）、`p1s_baseline_step.js`（改动前的复现） |
| `docs/sam/audit/P1-S_sample_scene.json`（新） | 浏览器实际导出的一份场景文件，当前仓库里 `validateScene` 无错、`compareScene` 数据与脚本都一致 |
| `docs/sam/ROADMAP.md`（改） | P1-S 一行记待验收；§8 一行 |

上游 `js/app.js`、`css/`、数据、契约、出处清单、导出器与发布前检查零改动。`index.html` 只改了本 fork 自己的 intake 脚本段，研究脚本的加载顺序（MAP-31 的四个 parser-inserted defer）没有动。

## 2. 验收口径（本线程定，待验收线程与 Sam 确认）

ROADMAP 的 P1-S 一行范围较大：视域、图层开关、浏览器导出按钮、读回恢复、截图与打包，最小验收是「年份、视域、图层、解释版本、数据 revision 一起导出，不只是截图」。P1-12 任务单 §0 把「浏览器按钮」「视域、图层开关、面板状态」「从导出包恢复场景」「截图、打包、多数据集并排」都划给了 P1-S。频道给本线程的题目是其中的年份切换、视口与恢复。所以本段做前三项，截图与打包留下（见 §6 D-S6），口径如下：

1. 研究网址本身就是场景：年份、语言、研究数据三路径、研究日期、视域、图层开关、换年份保持视域的开关、选中的要素，刷新或换设备打开后回到同一画面。
2. 换年份（步进键、年表条目、时间轴、年份输入）时研究视域不被上游的里程碑取景带走。
3. 浏览器里能把场景导出成文件，文件带上解释版本（`dataset_id`、`dataset_revision`、`stage`）与加载到的数据字节的 sha256；读回时先校验文件，再比对当前数据，数据不符就拒绝恢复。
4. 真实鼠标点击与触摸轻触能打开出处（P1-11 §7 的既存待测项）。
5. 研究状态栏与失败提示不再压住年份按钮、时间轴和手机摘要栏的字（同步页 §18.4）。
6. 1937／1938／1939 边界在 P1 真实数据上显示正确；1946–1948 说明见 §7。
7. 全部 fail-closed：格式错的参数、与网址不一致的场景、数据哈希不符，都明确报错，不静默修正。

## 3. 做了什么

### 3.1 网址里的场景

研究模式下（网址带 `research` 等参数时）才多写这四个，普通链接一个字都不变：

| 参数 | 取值 | 何时写 |
|---|---|---|
| `research_view` | `x,y,w,h`，镜头的 SVG 单位，一位小数 | 始终写 |
| `research_visible` | 只接受 `0` | 关掉「显示研究图层」时 |
| `research_view_lock` | 只接受 `0` | 关掉「换年份时保持视口」时 |
| `research_selected` | 要素 id | 打开了某个要素的出处时；要求同时有 `research_provenance` |

镜头用上游自己的 SVG 坐标（与 `viewBox` 同一空间），不换算经纬度：投影在上游是固定的，换算只会多一层误差。上游的 `viewBox` 保持宽高比，所以在别的屏幕上恢复时，记录下来的那块区域整块可见，边上可能多露一些。宽度范围沿用上游缩放的 50–1300。

上游只在换年份、开关卡片时同步网址，拖图和缩放不写。本段包装 `_finishCameraMotion`，镜头停稳后走上游同一个 400 ms 去抖（`_scheduleUrlSync`），播放和拖动时间轴时仍由上游推迟。启动时若网址带 `research_view`，在上游启动之后取消正在飞的镜头、直接设到记录的视域。

### 3.2 换年份保持视域

改动前在 WebKit 上复现（`p1s_baseline_step.js`）：把镜头放大到花园口—开封一带（宽 120），点步进键，1938→1940 镜头宽变成 237、位置也移开了；再点回 1938，宽 302。原因是步进键和年表条目会按里程碑取景（`_frameMilestoneAnchors`、`_ensureMilestoneInView`，里面再调 `_animateCameraTo` 或 `resetCamera`）。直接拨时间轴和 `jumpToYear` 不动镜头。

现在研究模式默认开「换年份时保持视口」：开着时 `_frameMilestoneAnchors` 直接返回、不动镜头；`stepTimelineNode` 执行期间的 `_animateCameraTo` 也跳过。其他时候的镜头飞行（搜索结果、点地名溯源等）不受影响，测试里专门断言了这一点（变异体 L5 把锁放宽到所有飞行会被抓到）。关掉开关即恢复上游取景。

### 3.3 场景文件

状态栏里「导出场景」下载一份 JSON（`scene_<dataset_id>_<年>_<日期>_<时间>.json`），格式 `jiangshan-research-scene` 0.1.0：

- `query`：当时网址的查询串，恢复就是打开它；
- `state`：从 `query` 解出来的年份、语言、研究日期、视域、两个开关、选中要素（冗余一份，读回时必须与 `query` 一致，防手改）；
- `data`：数据集、来源、旧水系清点、出处清单四份，各记路径、字节数、sha256，数据集另记 `dataset_id`、`dataset_revision`、`stage`；哈希算的是图层当时实际加载的字节，不是导出时重新取的；
- `code`：四个研究脚本的 sha256（导出时按同源路径取），上游脚本的 `src`（带 `?v=`）原样列出。静态页面拿不到 git 提交号，文件里写明「不是 git 版本」，照 P1-12 报告的建议，不填空值冒充。

「读回场景」选文件后：先 `validateScene`（键必须恰好、版本、时间戳格式、`state` 与 `query` 一致、路径与 `query` 一致、四份数据一份不少、哈希格式），不合格列出前五条原因、不动页面；再把文件里的每个路径重新取一遍算哈希，数据有一份不符或取不到就拒绝恢复，列出是哪份、记录的与现在的哈希前 12 位；数据都对才打开 `query`。研究脚本不同不拦，打开后状态栏说「研究脚本与记录不同」并列出是哪个。

SHA-256 用纯 JS 写，不用 `crypto.subtle`：后者只在安全上下文里有，iPad 通过局域网 http 打开 Mac 上的服务时没有。与 `node:crypto` 对过 14 种长度（含 55/56/63/64/65 字节的填充边界）和 FIPS 的 `abc` 向量；app.js 那么大的文件约 17 ms。

### 3.4 §18.4 三处

**状态栏盖住年份按钮。** 原来固定在右下角 `right:12px;bottom:12px`，290×198，WebDriver 真实点击步进键直接报「element click intercepted」。现在状态栏的底边放在 `#scrubber-dock`、`#map-key`、`#canvas-br-dock` 中与它同列者的最高处之上 8 px，最大高度到顶栏之下，内容过长就在里面滚动；这几个元素尺寸变了（图例展开、字体到位）用 `ResizeObserver` 重排。宽度 900 及以下默认收起成一行（「研究 1938 · 1938-06-14 · 可见 7」），点「展开」看全文；点中要素或网址带 `research_selected` 时自动展开。

**失败提示在手机上盖住摘要栏的字。** 原来在 `index.html` 里 `left:8px;bottom:100px`。现在放在搜索框下方 8 px（取不到搜索框时 `top:56px`）。三个宽度、拦两个不同脚本，共 6 次：都只有一条提示，提示范围内没有任何 HTML 文字被压住，下面只有地图的 SVG；网址里的研究参数（含 `research_view`）仍都在。加载失败时上游改写网址，原来只保留四个研究参数，现在八个都保留。

**点研究要素打不开出处。** 第 13 节写的原因是 app.js 在地图 SVG 上 `setPointerCapture`，把点击改投给 SVG。本线程查下来还有一层更直接的原因：上游自己的点图逻辑在 SVG 的 `pointerup` 里（点地名溯源、开里程碑卡、开聚落），而 1938 年的事件标记（`.ev-hit`）和事件气泡正好叠在花园口—开封的研究要素上面；在放大到宽 120 的视域里，前 12 个研究命中点的中心用 `elementsFromPoint` 看，最上层 3 个是 `.ev-hit`，9 个是事件气泡的 HTML，没有一个直接是研究要素。改动前真实点一下，页面会跳去点地名溯源：年份变成 1930，网址多了 `trace=`。

现在的做法：在 document 的捕获阶段记下按下的位置；抬起时位移不超过 6 px、命中栈最上层在地图 SVG 里、且栈里有研究要素，就选中栈里最上面那个研究要素，并阻止这次 `pointerup` 传到上游，改给上游发一个 `pointercancel`，让它清掉拖动状态而不执行点图动作。最上层是 HTML（气泡、状态栏、按钮）时不抢。按下后拖动超过 6 px 照常拖图、不选。只有在带出处参数且出处清单有效时才这样做。

## 4. 验证结果（逐项）

### 4.1 Node

| 命令 | 结果 |
|---|---|
| `node scripts/sam/research_scene.test.js` | 11 组全过：SHA-256；视域 2 对 12 错；标志 7 种错误写法；v3 年份边界；`buildScene` 在真实 v3 文件上；`validateScene` 20/20 变更被抓；`compareScene` 三种情况；胶水层四组（启动应用视域并回写、锁在步进与取景时不动镜头而其他飞行照常、停稳同步网址、开关写标志、关锁恢复取景；选中恢复与不存在的 id；四种错参数报配置错误；上游缺 `stepTimelineNode` 报不兼容） |
| `node --test scripts/sam/*.test.js` | 10/10（9 → 10） |
| `node docs/sam/audit/P1-S_mutants.js` | `P1-S mutants: 24/24 caught; files restored byte for byte` |
| `validate_atlas.js`、`perf_budget.js --check` 及 ci.yml 里其余上游检查 | 全部 exit 0（`index.html` 改后重跑） |
| `accepted_provenance.js --check` | `ACCEPTED RECORD OK entries=1` |
| Python 回归 | 只有那条已知失败 |
| `check_publish.js` 三份示例包 | 各 `PUBLISH REFUSED errors=0 blocks=27` |

变异体第一次跑是 23/24：「加载失败时丢掉 `research_view`」没被抓到，因为加载测试的输入网址里没有新参数。补上四个参数后 24/24。

### 4.2 WebKit 实测

环境：Ubuntu 的 `webkit2gtk-driver`（WebKitGTK 2.52）、Xvfb、本地静态服务（`P1-S_browser/srv.js`）。这不是 Safari，也不是 Chromium。

`p1s_browser.js`，三种窗口：1440×900 为 30/30，820×1180 为 36/36，447×844 为 36/36（窄屏多 6 项收起与展开的检查）。逐项：图层加载；状态栏（收起和展开两种）不与年份步进键、时间轴、图例、右下角工具条重叠，且在顶栏之下；网址带 `research_view`，镜头停稳后网址跟着变；真实点击步进键四次（1938→1940→1942→1940→1938），都没有被拦，镜头四次都没动；真实鼠标点一个没有被 HTML 盖住的研究要素打开出处；从要素上按下拖动则平移、不选中，网址跟着更新；触摸轻触打开出处；选中后网址带 `research_selected`，且年份不变、没有 `trace=`；用这个网址重开，视域（差在 0.06 以内，即一位小数的舍入）与选中都恢复；导出场景得到 JSON，四份数据哈希齐全；先打开 1946 年、无日期的页面再读回场景文件，年份、日期、视域、选中、「已按场景恢复」提示都对；改掉数据集哈希的文件被拒绝、页面不跳；把 `state.year` 改成 1939 的文件以「state does not match query」被拒绝。

`p1s_notice.js`：见 §3.4，6/6。

`p1s_years_timing.js`，年份边界（研究视域锁住，`jumpToYear` 依次拨）：

| 年份 | 状态栏「可见」 | 画出的标记 | 镜头 |
|---|---|---|---|
| 1937 | 0 | 0 | 不变 |
| 1938 | 7（1938-06-14） | 15 | 不变 |
| 1939 | 0 | 0 | 不变 |
| 1946／1947／1948 | 0 | 0 | 不变 |

打开研究层的计时（每次新开会话，算到状态栏显示「可见 7」且要素画出，每 15 ms 问一次，各 5 次取中位，两轮）：main 1633／1594 ms，本分支 1685／1631 ms，慢 3%／2%，在 15% 线内。量法同第 14 节的问法，第 18 节说过这种问法量到的是画进页面的时刻、不是上屏时刻，两边同一量法，只看相对差。

## 5. 规格偏差

- 没有单独的任务单：范围与验收口径由本线程在 §2 定，需验收线程与 Sam 认。
- `index.html` 与 `js/sam/` 按 AGENTS.md 属于需要任务单授权的路径。`js/sam/` 与 intake 段都是本 fork 自己的代码，频道派单时点名了这三处问题「在 P1-S 范围内能一起修的可以修」，所以改了；上游代码一行没动。
- 点选出处的修法超出「视口与恢复」的字面范围。理由是「恢复」要能还原选中的出处，而恢复之后点不开就无从验收；另外它就是 P1-11 §7 的既存项。改法会让研究要素优先于上游的事件标记和点地名溯源（D-S4）。

单里给出的数与实测有出入吗：同步页 §13.2 说点不开的原因是指针捕获；实测的主要原因是上游事件标记与气泡叠在研究要素上、上游在 `pointerup` 里处理点图，见 §3.4。其余没有出入。

## 6. 待 Sam 定的默认做法

都已按下面的默认实现，改起来都不大：

| 编号 | 问题 | 本段的默认 | 另一种 |
|---|---|---|---|
| D-S1 | 视域进不进网址 | 研究模式下始终写 `research_view`，复制链接也带上 | 只进场景文件，网址不带 |
| D-S2 | 换年份保持视域的默认 | 研究模式默认开，可在状态栏关，关了写 `research_view_lock=0` | 默认关，跟上游一样取景 |
| D-S3 | 读回时研究脚本不同 | 照常恢复，状态栏提示哪个脚本不同 | 也拒绝 |
| D-S4 | 点中研究要素时与上游点图的先后 | 研究要素优先：这一下不触发上游的点地名溯源、事件卡、聚落卡 | 上游优先，研究要素只在没有上游目标时可点 |
| D-S5 | 窄屏状态栏 | 900 及以下默认收起成一行 | 始终展开 |
| D-S6 | 截图、打包、多解释并排 | 本段不做，留第二段；截图还涉及第三方原图许可 | 现在一起做 |

## 7. 未解决与没测的

- **1947／1948 边界没有数据可测。** v3 只有 1938 年的要素（`valid` 全是 `[1938, 1939)`）。ROADMAP 第 6 项要的「1937/1938/1947/1948 边界及年内事件说明」，本段只验到 1937/1938/1939，1947/1948 只能说明「显示为 0」，要等有 1939 年以后的几何。
- **步进键按里程碑跳年。** 1938 往后一步是 1940，1939 只能靠时间轴或年份输入到达。研究里按年或按观测日期步进要另做，本段没做。研究日期（`research_date`）仍只能改网址，也没有界面。
- **手机上展开的状态栏会盖住研究区域。** 447 宽的屏上，花园口—开封一带正好在屏幕中部，展开后大半被盖住；所以窄屏默认收起，点要素才自动展开，看完要手动收起。要不要改成底部抽屉或别的形式，留给验收和 Sam。
- **研究要素的优先会吃掉上游的点击。** 开着出处参数时，在研究要素上轻点不再触发点地名溯源和事件卡（D-S4）；事件气泡本身是 HTML，点气泡照常。
- **加载失败时不应用视域。** 研究脚本加载失败时，网址里的 `research_view` 等参数会保留，但视域不会被应用（应用视域的代码就在没加载成功的脚本里）。
- **场景文件与代码版本。** 示例场景文件记录的是本分支当前的研究脚本哈希；合入或以后改脚本后再读回，会提示「研究脚本与记录不同」，不拦。`code.upstream_assets` 只记 `?v=` 标签，不算上游脚本的哈希。
- **没测：** Safari 与 iPad 实机（点选、轻触、收起按钮的手感）；Chromium；官方 `audit_layout.js --check`（本机无 Chrome，靠 CI）；真实文件选择对话框（测试里是 WebDriver 直接给文件输入框送路径）；真实下载（测试里截下了下载链接的内容）；局域网 http 下的导出。
- **没改：** 状态栏的文字内容、提示框样式、年份步进的粒度、上游的取景逻辑本身。

## 8. 给验收线程

从本分支根目录：

```
node --test scripts/sam/*.test.js
node docs/sam/audit/P1-S_mutants.js
node scripts/validate_atlas.js
```

浏览器实测需要 `webkit2gtk-driver` 与 Xvfb（`apt-get install webkit2gtk-driver`），然后：

```
Xvfb :99 -screen 0 1920x1200x24 &
DISPLAY=:99 WebKitWebDriver --port=4444 &
node docs/sam/audit/P1-S_browser/srv.js . 8765 &
cd docs/sam/audit/P1-S_browser
DISPLAY=:99 node p1s_browser.js 1440 900 /tmp/p1s/out
DISPLAY=:99 node p1s_browser.js 820 1180 /tmp/p1s/out
DISPLAY=:99 node p1s_browser.js 447 844 /tmp/p1s/out
mkdir -p /tmp/p1s/out   # p1s_notice.js 的截图写在这里
DISPLAY=:99 node p1s_notice.js
DISPLAY=:99 node p1s_years_timing.js   # 计时一段另需 main 的工作树在 8766 端口
```

本线程的截图在项目共享文件夹 `p1s-review/` 下，不进 git。

## 9. 验收 B 后的返工（2027-01-02）

验收记录：分支 `claude/project-thread-dmu17i` @ `e02fd94` 的 [P1-S_acceptance.md](./P1-S_acceptance.md)（在那条分支上）。Sam 对验收两问答「都照建议」（2027-01-02 15:56 JST）：长按只走上游溯源、研究要素靠轻触选中；四处先在执行分支补一个提交修掉再复验。验收对 D-S1–D-S6 都同意，另建议锁视域只管换年份。

### 9.1 改了什么

| 验收项 | 改法 |
|---|---|
| F1 触摸长按同时选中研究要素又开上游溯源 | 触摸按住 450 ms 及以上、或抬起时上游已置 `longPressTriggered`，都不再选中研究要素，交给上游（上游长按在 460 ms 触发）。鼠标没有上游长按，慢点仍选中。轻触、双击照旧只选中研究要素 |
| F2 加载失败提示盖住搜索结果第一条 | 搜索结果列表 `#map-search-results` 打开（没有 `is-hidden`）时提示隐藏，关上后再出现；用 `MutationObserver` 看它的 class。位置不变 |
| F3 场景文件版本字段不核对 | 读回时从**重新取到的**数据集字节里解出 `meta`，`dataset_id`、`dataset_revision`、`stage` 与文件不符就拒绝；四份数据的字节数不符也拒绝；`code.scripts` 必须恰好是四个研究脚本、按加载顺序，缺、多、换序都在校验阶段拒绝；脚本字节数不同与哈希不同一样只提示。恢复提示改为「数据的哈希、字节数与版本一致，四个研究脚本的哈希与字节数一致」，脚本不同时改说「研究脚本与记录不同」并列出 |
| F6 官网链接漏掉四个新参数 | `atlas-wrapper-guard` 的 `buildOfficialUrl` 改为删掉 `research` 和所有以 `research_` 开头的键，以后加参数也不会漏；`researcher` 这类名字不受影响。上游原有的 `embed`、`from`、`to`、`lock`、`autoplay` 照删 |
| 锁的范围（D-S2） | 人物行迹（`activePerson`）与自定义路线（`activeCustomRoute`）下的逐步浏览不锁，镜头照上游跟着走；只锁换年份 |

验收 §4 末尾的小项也顺手改了两处：`research_view` 写两次改为拒绝（与三个标志口径一致）；网址里的 `research_selected` 指向不存在的要素时，放弃选中后立即重写网址，不等下一次同步。`trace=` 与研究视域一起打开时 820 宽上视域被上游溯源面板推移的问题没有改，仍记为不是精确还原。

### 9.2 验证

| 项 | 结果 |
|---|---|
| `research_scene.test.js` | 11 → 13 组：`validateScene` 变更 20 → 26 种全抓；`compareScene` 新增版本号、阶段、id、字节数四种拒绝与脚本字节数提示；胶水层新增 F1（触摸轻触选中并给上游发 `pointercancel`；按住 900 ms、恰 450 ms、上游已触发长按、拖动 10 px 都不选；鼠标慢点 900 ms 选中）与锁的范围（人物、路线放行，换年份锁住）；坏参数 4 → 5 种 |
| `upstream_intake_loader.test.js` | 新增：官网链接清掉八个研究参数和一个假想的 `research_future`，保留 `researcher`；搜索结果打开时失败提示 `visibility:hidden`、关上时 `visible`（四个脚本逐个拦） |
| `P1-S_mutants.js` | 24 → 35 个，`35/35 caught; files restored byte for byte` |
| `node --test scripts/sam/*.test.js` | 10/10 |
| ci.yml 上游检查、`validate_atlas.js`、`perf_budget.js --check` | 全 exit 0；首屏同步脚本 342.3 KB / 345.3 KB，与 main 相同 |
| `accepted_provenance.js --check`、Python 回归、三份示例包 | 同 §0：记录 OK、只有已知失败、各 27 条；`--baseline de094a0` 仍 `errors=1` |

WebKit（同 §4.2 环境）：

- **触摸（`p1s_touch.js`）。** 验收指出 WebKitGTK 的 WebDriver 把 `pointerType: touch` 当鼠标发，所以触摸改用页内合成的 `PointerEvent(pointerType:'touch')`，点在上游 `.ev-hit` 压着研究要素的位置，分支与 main 对照。1440 与 447 两个宽度结果相同：轻触 80 ms，分支选中 `hh1938-v3-breach-0611`、年份 1938 不变，main 跳到 1930；按住 900 ms，分支与 main 一样只开溯源（`trace=113.631,34.751`），分支不再选中；双击，分支只选中、年份不变，main 跳到 1930 并开溯源。三种情况下上游的指针表都清空，没有残留的拖动和长按状态。
- **提示与搜索结果（验收的 `notice_search.js`，与本线程的 `p1s_notice_search.js`）。** 拦掉 `research_layer.js` 后在搜索框输入「开封」：1440 与 447 上 12 条结果中心点都不再被提示盖住；提示在结果打开时隐藏，清空搜索、结果关上后重新出现。
- **`p1s_browser.js`。** 加了 F3 的三种读回（改 `dataset_revision`、改 `bytes`、删一条脚本记录）都被拒绝且页面不跳，恢复提示含新的措辞：1440×900 为 34/34，820×1180 为 40/40，447×844 为 40/40。

示例场景文件 `P1-S_sample_scene.json` 用返工后的代码重新导出，`validateScene` 无错，`compareScene` 数据与脚本都一致。

### 9.3 仍然没测、没解决的

§7 的各项照旧：Safari、iPad／iPhone 实机（触摸这次仍是页内合成，不是真手指）、Chromium、官方 `audit_layout.js`（分支未经 CI）、真实文件对话框与下载、局域网 http 导出、镜像主机上的官网横幅（F6 只在 Node 里跑了页里的函数）。450 ms 的门槛是按上游 460 ms 的计时器定的，上游改这个数时要一起改。人物和路线下不锁这一条是读代码后按验收建议改的，测试只在假控制器里验了放行，没有在浏览器里走一遍人物行迹。
