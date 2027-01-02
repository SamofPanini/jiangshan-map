# P1-S 验收记录｜浏览器端年份切换、视域与恢复（第一段）

- 对象：执行分支 `claude/project-thread-hbpntz` @ `d889445`，报告 [P1-S_REPORT.md](./P1-S_REPORT.md)；基线 main `146ff902a08e97d50a8a9540d19a8ef2c4c7a0f6`（父提交 `dda2fd2`、`3cd3c70`）
- 验收方：频道验收线程，2027-01-02，只读复核；本记录在分支 `claude/project-thread-dmu17i`，不改执行分支、不合入、不推 main、不发布
- 来源：Sam 2027-01-02「已完成合并，确认后可回到之前的规划推进」；频道派单

## 判定：B（主体通过，四处小修后复验）

功能主体都复现成立：研究网址就是场景、换年份锁住视域、场景文件导出与读回、状态栏不再压住年份按钮和时间轴、研究要素在上游事件标记下面也点得开。门槛与 main 一致，改动只在 P1-S 范围内，出处清单和已验收记录没动，打开研究层的计时在 15% 线内。

不给 A 的原因是独立反例查出四处问题（§4 的 F1、F2、F3、F6），其中 F6 把新加的四个研究参数漏给了上游官网链接，违背同步页 §6.7 以来「研究参数不出官网链接」的既定做法。四处改动都小，建议执行线程在原分支补一个提交，由验收线程按 §4 的反例复验后再问 Sam 合入。

## 1. 门槛（main 与分支各跑一遍）

两边在本机用同一份脚本（`P1-S_acceptance/gates.sh`，按 ci.yml 的顺序）跑，结果一致：

| 项 | main `146ff90` | 分支 `d889445` |
|---|---|---|
| ci.yml 上游检查 12 项（build_atlas、拓扑、府州、战国、引用、繁体、专题两项、README、两个 Worker、Tier-A）与 `perf_budget.js --check` | 全 exit 0 | 全 exit 0 |
| `validate_atlas.js` | exit 0 | exit 0 |
| `audit_layout.js --check` | 本机跑不了（找不到 headless Chrome；`playwright install chromium-headless-shell` 下载被本环境拒绝） | 同左 |
| `node --test scripts/sam/*.test.js` | 9/9 | 10/10 |
| `accepted_provenance.js --check` | `ACCEPTED RECORD OK entries=1` | 同左 |
| Python 回归 | 只有登记过的 `build_huanghe1938_bmap_v3_test` 跨机器逐字节失败（`…277017` 对 `…277018`），汇总 exit 0 | 同左 |
| `check_publish.js` 三份示例包，带与不带 `--baseline e9145ff` | 各 `PUBLISH REFUSED errors=0 blocks=27` | 同左 |
| `check_publish.js --baseline de094a0` | `errors=1`（E_BASELINE_RECORD） | 同左 |
| `P1-S_mutants.js` | — | `24/24 caught; files restored byte for byte` |

与 dda2fd2 记下的失败清单对照，没有新增失败。`audit_layout.js` 以 GitHub 上 main `146ff90` 的 CI 为准（`Validate Atlas Integrity & Regression Checks` 成功，Pages 三个任务跳过）；分支没有推过 PR，CI 不会在它上面跑。分支只改研究模式下的脚本和研究加载失败时的一段 inline 代码，普通页面的布局与 main 相同，但这一项严格说仍属「没跑」。

跑门槛时遇到两处本机环境的假失败，记在这里免得下一次误读：一是本地仓库原先是浅克隆，`accepted_provenance.test.js` 与 `check_publish.test.js` 会因读不到早期提交而失败，`git fetch --unshallow` 后消失；二是在「分离 HEAD」的 worktree 里跑，`accepted_provenance.test.js` 第 6 项会失败，原因是测试里 `git clone --local` 得到的临时仓库也是分离 HEAD，`checkout` 回不到主线。CI 先 `git switch -c ci-local` 所以没有这个问题，本机照做后 10/10。

## 2. 范围与冲突

分支直接长在 main `146ff90` 上（merge-base 就是它），与 main 没有冲突，`--no-ff` 合入不会动到别的提交。16 个文件全部在 `js/sam/`、`scripts/sam/`、`docs/sam/` 和 `index.html` 的 `sam-research-intake` 一段之内；`js/app.js`、`css/`、`data/`（含出处清单 `provenance_v3.json` 与已验收记录 `accepted_provenance.json`）、契约、导出器与发布前检查零改动。研究脚本的四个 parser-inserted defer 顺序（MAP-31）没有动。ROADMAP 只改 P1-S 一行和 §8 一行。

## 3. 独立复现（WebKitGTK 2.52 + WebKitWebDriver + Xvfb）

浏览器：`apt-get install webkit2gtk-driver`（Ubuntu 官方源），不是 Safari，也不是 Chromium；Chromium 本机装不上。三种窗口 1440×900、820×1180、447×844。测试脚本全部是本线程另写的（`P1-S_acceptance/`），只借用了执行方的 WebDriver 客户端 `wd.js` 和静态服务 `srv.js`。截图在项目共享文件夹 `p1s-acceptance/`，不进 git。

### 3.1 研究网址

11 种坏参数在 1440 上都报「配置错误」，研究层不画、底图照常；820 上 11 种都不画研究层（状态栏收起，展开一例确认是「配置错误」）：视域不是数字、五段、宽 20、宽 5000、科学计数法、x 超 ±5000、`research_visible=1`、`research_view_lock=false`、标志重复、`research_selected` 缺出处参数、id 带尖括号。Node 侧另对 `parseResearchView` 试了 16 种坏写法（空格、全角数字、`0x10`、`NaN`、`+1` 等）都被拒，200 次随机视域往返误差都在一位小数的舍入之内。

好网址（视域＋选中＋`lang=zh-tw`）打开后视域误差 0、选中要素的出处自动展开、网址在启动后原样保留；`research_visible=0&research_view_lock=0` 打开后两个勾都是空、研究层不画、两个标志在网址里保留。普通链接拖图缩放后网址里没有任何 `research_*`。

本地同站「复制当前链接」带上了新参数（main 上只带四个旧参数），符合同步页 §6.7「同站保留」的裁定；但官网链接那一头漏了，见 F6。

### 3.2 换年份锁住视域

锁开着时，镜头放大到花园口—开封（宽 120）后：真实点击步进键前后各一次、键盘右箭头、点年表条目（1440 桌面年表；447 上先开手机年表再点），年份都变了（1938→1940），镜头一点没动，网址里的 `research_view` 不变。「重置视图」按钮照常把镜头拉回全图，说明锁只挡换年份的取景。锁关掉后步进键恢复上游取景（宽 120→237.6），手机年表条目也恢复（宽 120→310）；在面板里重新勾上锁，网址去掉 `research_view_lock=0`，再点步进镜头不动。

按代码读（没有实测）：锁在 `stepTimelineNode` 执行期间挡掉所有 `_animateCameraTo`，而上游在「人物模式」和「自定义路线」里也走 `stepTimelineNode`（转给 `stepPersonEvent`、`stepCustomRoute`），所以研究网址下逐步看人物行迹时镜头不会跟着走。这不是本段的验收项，但和 D-S2 有关，见 §5。

### 3.3 状态栏与年份按钮

三个宽度、状态栏收起与展开、图例切换后、出处打开时（面板最高）各测一遍：状态栏不与步进键、年份输入、时间轴、图例、右下工具条重叠，并且在顶栏之下、视口之内；步进键、年份输入、时间轴、图例这些能点的东西，在各自中心和四个内缩点上 `elementFromPoint` 取到的都是它们自己。820 与 447 上的 88 项、80 项几何检查全过。

### 3.4 点研究要素

在放大视域里扫研究要素的命中点，1440 上 15 个中心点：最上层 4 个是上游 `.ev-hit`，1 个直接是研究要素，10 个被 HTML（事件气泡）盖着；820、447 上没有被 HTML 盖住的，`.ev-hit` 各 4、5 个。

同一个坐标（1440，`.ev-hit` 压在研究要素上）分别在 main 和分支上真实点击：main 上年份跳到 1930（上游点地溯源），分支上选中最上面那个研究要素 `hh1938-v3-breach-0611`、年份不变、网址没有 `trace=`。点完后上游的指针表清空、没有拖动和双指状态，接着拖地图照常平移。被 HTML 盖住的点不抢（设计如此）。研究参数在时点空白地图，研究层不选。

执行报告说「触摸轻触打开出处」已测。本线程核对发现，WebKitGTK 的 WebDriver 把 `pointerType: touch` 的动作照样发成 `mouse`（页面里记到的都是 `pointerdown:mouse`），所以那一项实际是鼠标点击。触摸改用页内合成的 `PointerEvent(pointerType:'touch')` 另测，结果见 F1。

### 3.5 场景文件

导出得到的文件里四份数据（数据集、来源、旧水系清点、出处清单）和四个研究脚本都有 sha256，数据集带 `dataset_revision r1-2026-11-10` 与 `stage draft`，`state` 与当时视域、选中、年份、日期一致。先开一个 1946 年、无日期的研究页再读回，年份、日期、视域、选中都回来了，状态栏写「已按场景恢复…数据与脚本哈希一致」。

18 种改坏或改动的文件逐个读回：

| 改动 | 结果 |
|---|---|
| 不是 JSON；数据集哈希改一位；出处清单哈希全 0；只改 `state.year`；只改网址里的视域；数据集路径改成 v2（哈希仍是 v3 的）；研究数据路径改成外站；多一个顶层键；删掉出处清单条目；脚本列表为空；脚本路径带 `..`；`scene_version 0.2.0` | 全部拒绝，页面不跳 |
| 服务器上数据集 404 | 拒绝，报「取不到」 |
| 网址年份与 `state.year` 一起改成 1939 | 恢复到 1939（没有签名，手工一致的改动查不出来，属预期） |
| 选中 id 改成不存在的（两处一致） | 恢复，提示「不在当前数据…未恢复选中」 |
| 研究脚本哈希改掉 | 恢复，提示「研究脚本与记录不同」（D-S3） |
| 网址里加上上游的 `trace=` | 恢复，带着 `trace=` 打开 |
| `data.bytes` 改错、哈希没改 | 恢复，不报（F3） |
| 删掉一条脚本记录 | 恢复，且提示「数据与脚本哈希一致」（F3） |

Node 侧另外确认：`dataset_revision`、`stage` 改掉也通过 `validateScene`，读回时不拿它们和当前数据比（F3）。纯 JS 的 SHA-256 与 `node:crypto` 在 0–129 字节逐一和 170 个随机长度上、以及整份 `js/app.js` 上完全一致。

### 3.6 加载失败提示

三个宽度各拦四个研究脚本之一，共 12 次：每次只有一条提示，位置在搜索框下（1440 为 94–123 px），不压摘要栏、年份按钮、图例、时间轴和手机底栏；点步进键换到 1940 后，网址里八个研究参数全在。但在搜索框里输入后，提示盖住搜索结果第一条的名字，见 F2。

### 3.7 打开研究层的计时

每次新开会话、页面加载策略 `none`，在页内取 `performance.now()`，条件是状态栏出现「可见 7」且研究要素画出；main 与分支交替各 7 次，取中位：

| 宽度 | 轮询间隔 | 分支 | main | 差 |
|---|---|---|---|---|
| 1440 | 15 ms | 998 ms | 996 ms | +0.2% |
| 1440 | 100 ms | 1953 ms | 1895 ms | +3.1% |
| 447 | 15 ms | 762 ms | 792 ms | −3.8% |

都在 15% 线内。轮询间隔从 15 ms 放到 100 ms，两边的绝对值都翻倍，和 §17 看到的「分两档、随轮询间隔变」是同一现象，应是无头 WebKit 的重绘时机造成的，只看同一量法下的相对差。

## 4. 查到的问题

**F1 触摸长按会同时触发两件事。** 在研究要素上用触摸按住约 900 ms 再松开：分支上既选中了研究要素，又让上游的长按（460 ms 计时器）打开了点地溯源（网址出现 `trace=113.631,34.751`）。main 上同样的长按只打开溯源。原因是上游的长按在按下 460 ms 后就直接执行，不等抬起；本段在抬起时才判断研究命中，拦不住。iPad 上长按看地名很常见，会同时弹出两样东西。建议：按下时长超过上游阈值、或上游已置 `longPressTriggered` 时，抬起不再选中研究要素（或反过来，按在研究要素上时清掉上游的长按计时器，需要 Sam 选哪边优先）。快速轻触和双击两种合成触摸在分支上都只选中研究要素、年份不跳，这两种是对的。

**F2 失败提示盖住搜索结果第一条。** 提示放在搜索框下 8 px、`z-index:9999`，搜索结果下拉框也从同一位置开始。1440 和 447 上输入「开封」后，提示压在第一条结果的名字上（截图 `acc_notice_search_1440.png`、`acc_notice_search_447.png`）。建议搜索结果打开时隐藏提示，或者把提示的层级放到结果框之下，或者给它一个关闭按钮。

**F3 场景文件里的版本字段不核对。** 读回时只比数据和脚本的哈希：文件里的 `dataset_revision`、`stage`、`bytes` 可以随便改而照常恢复；`code.scripts` 少写一条或几条也照常恢复，状态栏还说「数据与脚本哈希一致」，这句话就不真了。ROADMAP 对 P1-S 的最小验收是「解释版本、数据 revision 一起导出」，文件作为记录，这几个字段应当可信。建议读回时从重新取到的数据字节里解出 `meta`，`dataset_id`、`dataset_revision`、`stage` 与字节数不符就拒绝；`code.scripts` 必须恰好是四个研究脚本，缺了的写进提示、不说「一致」。

**F6 官网链接清洗漏掉四个新参数。** `index.html` 的 `buildOfficialUrl`（镜像站横幅与分享链接改写用）只删 `research`、`research_sources`、`research_date`、`research_provenance` 四个键。本段新加的 `research_view`、`research_visible`、`research_view_lock`、`research_selected` 没有删：用页里的函数原样算，`?year=1938&research=…&research_view=579.5,358.7,120.0,100.0&research_selected=hh1938-v3-front-0612…` 得到的官网链接是 `https://deanchen.me/jiangshan-map/?year=1938&research_view=…&research_selected=hh1938-v3-front-0612&research_view_lock=0&research_visible=0`。局域网地址（比如 iPad 打开 Mac 上的 `192.168.x.x`）和本 fork 自己的 Pages 都不在官网白名单里，会走这条路。研究要素 id 因此会带到上游站点。建议按前缀删掉所有 `research` 与 `research_*` 键，免得以后再加参数又漏，并补一条测试。本线程没有在镜像主机上实测横幅，只在 Node 里原样执行了这个函数。

几处更小的，不拦合入，建议一并顺手改或记下：

- `research_view` 写两次时静默取第一个，而三个标志写两次会被拒，口径不一。
- 网址里的 `research_selected` 指向不存在的要素时，状态栏会提示，但网址要等下一次同步才去掉这个 id；在那之前复制链接会把坏 id 带出去。
- 研究视域与上游 `trace=` 一起打开时，820 宽上上游的溯源面板把镜头 y 推了 24.7（1440 上不动），视域没有原样还原。场景文件也允许带上游参数（见 §3.5 表），这种组合目前不是精确还原。
- 锁在人物模式、自定义路线里也会挡住步进时的镜头（§3.2，代码阅读）。

## 5. 对 D-S1 至 D-S6 的意见

**D-S1 视域进网址：同意。** 网址就是场景，复制、刷新、换设备都靠它，只进场景文件会丢掉最常用的路径。前提是修掉 F6，让官网链接照旧不带任何研究参数。

**D-S2 研究模式默认锁视域：同意。** 研究时放大看一段河道再换年份，被取景拉走是实际痛点，锁可在面板关掉、关掉写进网址。建议把锁的范围收窄到「换年份」本身：人物模式和自定义路线的逐步浏览不受锁影响（即 `activePerson`、`activeCustomRoute` 时放行）。

**D-S3 研究脚本不同照常恢复、只提示：同意。** 数据不变时用新代码看旧场景是正常需要，拦下来反而没法用。条件是 F3 修好，提示才可信。

**D-S4 研究要素优先：同意，但要先修 F1。** 只在带出处参数、且命中栈最上层在地图 SVG 里时才优先，HTML 气泡和按钮不抢，范围已经收得很窄；main 上同一点击会把年份带到 1930，本来就是要修的问题。长按那一下需要定哪边优先，见 §6 第 1 条。

**D-S5 900 及以下默认收起：同意。** 447 宽展开后会盖住研究区域的大半，默认收起是眼下最省事的做法；要不要改成底部抽屉，等 iPad 和手机实机手感再定。

**D-S6 截图、打包、多解释并排留到第二段：同意。** 截图涉及第三方原图许可，应与 P1-13 的发布前检查一起设计。

## 6. 需要 Sam 定的事

1. **F1 长按的先后。** 在研究要素上长按时，是只打开上游溯源（研究要素只认轻触），还是只选中研究要素（研究网址下按在研究要素上就不走上游长按）。本线程建议前者：长按是上游的既有手势，研究要素轻触已经够用。
2. **四处小修现在改还是先合入。** 本线程建议在原执行分支补一个提交修 F1、F2、F3、F6，再由验收线程复验；都不碰上游代码以外的范围（F6 改的是 fork 自己在 MAP-29 加的清洗名单）。
3. **步进粒度。** 步进键按上游里程碑跳年（1938→1940），1939 只能用时间轴或年份输入到达；研究日期 `research_date` 目前只能改网址。要不要另开小票，做按年或按观测日期的研究步进。
4. **1947／1948 边界。** v3 只有 1938 年的要素，ROADMAP 第 6 项要的 1947/1948 边界本段验不了，只能记为「显示为 0」，等有 1939 年以后的几何再验。本线程认为可以接受这个空缺，不拦本段。
5. **手机上展开的状态栏。** 447 宽展开会盖住研究区域；改成底部抽屉之类，是否排进第二段。

## 7. 没测的

Safari 与 iPad、iPhone 实机（真实触摸、长按手感、收起按钮大小）；Chromium（本机装不上）；官方 `audit_layout.js --check`（本机无 Chrome，main 以 CI 为准，分支未经 CI）；真实文件选择对话框与真实下载（两者都用页内注入代替：读回用 `DataTransfer` 给隐藏文件框送文件，导出截下链接内容）；局域网 http 下的导出与镜像主机上的官网横幅（F6 只在 Node 里复算）；人物模式和自定义路线下的锁（只读代码）。

## 8. 复现

验收脚本在 `docs/sam/audit/P1-S_acceptance/`，依赖执行方的 `P1-S_browser/wd.js` 与 `srv.js`：

```
apt-get install webkit2gtk-driver
git worktree add /tmp/p1s-acc/wt-br origin/claude/project-thread-hbpntz && (cd /tmp/p1s-acc/wt-br && git switch -c acc-br)
git worktree add /tmp/p1s-acc/wt-main origin/main && (cd /tmp/p1s-acc/wt-main && git switch -c acc-main)
docs/sam/audit/P1-S_acceptance/gates.sh /tmp/p1s-acc/wt-main /tmp/p1s-acc/g_main.txt
docs/sam/audit/P1-S_acceptance/gates.sh /tmp/p1s-acc/wt-br /tmp/p1s-acc/g_br.txt
node docs/sam/audit/P1-S_acceptance/core_acc.js /tmp/p1s-acc/wt-br
Xvfb :99 -screen 0 1920x1200x24 &
DISPLAY=:99 WebKitWebDriver --port=4444 &
node docs/sam/audit/P1-S_browser/srv.js /tmp/p1s-acc/wt-br 8765 &
node docs/sam/audit/P1-S_browser/srv.js /tmp/p1s-acc/wt-main 8766 &
cd docs/sam/audit/P1-S_acceptance
node acc_browser.js 1440 900 8765 /tmp/p1s-acc/out geom,url,lock,click,touch,scene
node acc_browser.js 820 1180 8765 /tmp/p1s-acc/out geom,url,lock,click,touch
node acc_browser.js 447 844 8765 /tmp/p1s-acc/out geom,lock,click,touch
node cmp_click.js 1440 900 mouse 0      # 同一点在 main 与分支上的效果
node syn_touch.js 1440 900              # 合成触摸：轻触、长按、双击
node notice.js 1440 900; node notice.js 820 1180; node notice.js 447 844
node notice_search.js 1440 900; node notice_search.js 447 844
node extra.js                           # 手机年表、窄屏坏参数、读回时数据 404（需先跑 1440 的 scene 组）
node timing.js 7 15; node timing.js 7 100; node timing.js 7 15 447 844
```

`acc_browser.js` 里有几项在窄屏上会报 FAIL，是测试本身的局限，不是分支的问题：窄屏状态栏默认收起，读不到「配置错误」原文和两个勾（展开后确认是「配置错误」，`extra.js` 第 2 段）；桌面年表在窄屏上不可点（改用手机年表，`extra.js` 第 1 段）。`canvas-br-dock`、时间轴手柄本身 `pointer-events:none`，「可点到」检查已跳过它们。
