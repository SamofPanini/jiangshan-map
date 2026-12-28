# P1-11 验收记录｜出处（云端部分）

验收方是本频道另开的验收线程（Claude，云端，Linux，Node v22.24.0，Python 3.13.18），2026-12-28。验收对象是分支 `sam/p1-11-provenance-i3mtvs` 的最新提交 `be4e803`（其下为执行提交 `412c42a`、任务单草稿 `18af89e`），基线 main `2c93887`。本记录只放在验收方自己的分支 `sam/p1-11-acceptance-j4vaa5`，执行方分支没有改动，main 没有合入。整单因原件未到标 BLOCKED，这次只验云端做得了的 11a、11b、11c、11d、11g；11e（档号、送付状日期）与 11f（页图同一文件核对）等原件上传后补验。云端没有能打开本地静态服务的浏览器，点选查看的终验留给 Sam，见 §7。探针与变异脚本放在 `docs/sam/audit/P1-11_acceptance/`，都在仓库副本上跑，跑完还原。

## 1. 结论

> **复验（2026-12-28，`6e34c87`）：R-1～R-4 全部落实，云端部分通过，见 §9。按 Sam 三项裁定改后的 `e53bec1` 复核通过并合入 main，见 §10。** 以下 §1–§8 是对 `be4e803` 的首轮记录，保留原样。

评分 B，退回小修：R-1～R-4（§6）修完、由验收方复验后即可算云端部分通过，不需要重做。出处清单的内容经独立复核是对的：15 个要素各有一条，指向的文件都在、sha256 都对得上，三份黄河数据、地名表、控制点文件、契约和上游代码一个字节都没动，送付状日期两说并存没有择一，档号仍标未核，没有任何坐标或日期由模型补造。校验器对结构性的破坏是真的 fail-closed（自写 24 项结构探针全部拒绝）。

扣分归属如下。执行方：清单里自己加的两组数值（控制点复核记录、页内像素坐标）明明能离线对照，校验器却没核，改了也照样 `PROVENANCE OK`；测试套件对校验器做 20 个变异只杀死 12 个，报告说测过的「缺许可层」实际测到的是另一条分支；`js/sam/research_layer_core.js` 在任务单 §6 白名单之外，报告没列为偏差；三处文字过期。规格方：单 §5 只要求结构检查，「状态值本身是不是真的」（例如把未核的档号改成已核）没有机器能拦，这是单的设计边界，不算执行失误；单也没给清单生成脚本和 Wikidata 复核脚本在仓库里留位置，所以清单本身不能重生成；「1 角秒」判据单里没规定。

## 2. 实跑结果（be4e803）

JS 五套测试全部 exit 0：`check_provenance.test.js`「26 cases passed」；`research_layer_core.test.js` 四行 PASS，含「P1-11 provenance params, manifest/dataset match, summary text, click/tap selection, hit targets, close, URL state, bad manifest, off by default」；`validate_research.test.js` 三行 PASS；`georef_core.test.js`「11 required assertions groups passed」；`hydro_inventory.test.js`「14 required cases passed」。

Python 四套里三套 exit 0（`bmap_georef_test.py`、`build_fronts_1938_bmap_v2_test.py`、`fosizhi_zip_inventory_test.py`）。`build_huanghe1938_bmap_v3_test.py` 的 `test_repeat_and_g6_t2_ignored` 失败，在 main `2c93887` 上同样失败，与本单无关（§4）：

```text
AssertionError: b'{\n[927 chars]277017\n          ]\n        ]\n      },\n    [82284 chars]n}\n' != b'{\n[927 chars]277018\n          ]\n        ]\n      },\n    [82292 chars]n}\n'
FAILED (failures=1)
```

校验器对真实清单：

```text
check_provenance: provenance data/sam/huanghe1938/provenance_v3.json sha256=aefee331b4610f1102fe2d84d8eaea51f8ee218f11fe6b6c29d4644e7da8870a features=15 sources=2 pages=8 arms=42 arbitrations=9 gcp_sets=1 builds=1
check_provenance: data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson sha256=3a76b592c2a53601928321f37e03756b089b9b2ded21676bb9fed71273f9ec97 features=15 dataset_id=sam-huanghe1938-bmap-v3 revision=r1-2026-11-10
check_provenance: mode p1 (not_investigated/conflict reported, not failed)
ring L1 present=5 not_in_repo=0 not_investigated=2 no_access=0 known_absent=2 conflict=1
ring L2 present=8 not_in_repo=8 not_investigated=16 no_access=0 known_absent=0 conflict=0
ring L3 present=45 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L4 present=111 not_in_repo=90 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L5 present=28 not_in_repo=0 not_investigated=4 no_access=0 known_absent=0 conflict=0
ring L6 present=28 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring license present=2 not_in_repo=0 not_investigated=2 no_access=0 known_absent=0 conflict=0
gcp bmap-r2-dedup points=26 wikidata=26 checked_by_main_session=4
gaps not_investigated=24 conflict=1
PROVENANCE OK
exit=0
```

加 `--require-complete`：exit 1，25 条 `E_INCOMPLETE`，与报告 §2.7 一致。

`node scripts/sam/validate_research.js --data …v3.geojson --sources …fronts_sources.json --legacy-inventory docs/sam/audit/hydro_inventory.json`：exit 0，只有 `W_LICENSE_UNKNOWN` 警告。

上游回归 `node scripts/validate_atlas.js`：exit 0，`✓ Jiangshan Atlas validation (full) passed`，末行 `110 curated regional/rival regime profiles verified`。

## 3. 范围与数据完整性

`git diff --name-status 2c93887..be4e803` 共 10 个文件，其中 `ROADMAP.md`、P1-11 与 P1-12 任务单来自草稿提交 `18af89e`（协调方所写，不算执行方改动）。执行方实际改的 8 个文件：新建 `provenance_v3.json`、`check_provenance.js`、`check_provenance.test.js`、`P1-11_REPORT.md`；改 `js/sam/research_layer.js`、`js/sam/research_layer_core.js`、`scripts/sam/research_layer_core.test.js`、P1-11 任务单抬头三行。

- `git diff --quiet 2c93887..be4e803 -- huanghe1938_bmap_v3.geojson fronts_sources.json data/sam/gazetteer docs/sam/CONTRACT.md index.html scripts/validate_atlas.js` 为真；`data/` 下唯一变化是新建的清单；`bmap_georef/`、`trace14/`、`bmap_reads/`、`scripts/sam/tools/` 零改动。黄河数据坐标没有改。
- 白名单外：任务单抬头三行（报告已申报，是协调方要求记裁定）；`js/sam/research_layer_core.js`（单 §6 只列了 `research_layer.js` 和它的测试，报告 §1 列在交付物里，但 §3 规格偏差没提）。改动内容是解析可选参数和三个纯函数，放在 core 里是合理的，单本身漏列也有份，所以只要求补申报（R-4）。
- 不带 `research_provenance` 时：bootstrap 的提前返回条件、URL 状态、渲染路径都只在 `wantsProvenance` 为真时多做事，测试「off by default」覆盖；读代码看不出改变原行为的路径。面板文字用 `textContent` 写入，没有注入风险；面板容器继承 `white-space:pre-wrap`，摘要的换行能显示。

## 4. 「逐字节测试改成容差」这件事

执行方没有改测试文件：`build_huanghe1938_bmap_v3_test.py` 在分支上与在 main 上一模一样地失败。他做的是报告 §2.4 里的一次性容差比对，结论写进清单 `builds.*.rerun`。我独立重跑生成器（P1-8 报告记的命令，输出到临时文件），用自写比较器（`P1-11_acceptance/tolcmp.py`）比：

```text
features=15 loo_max_m=8215.54
struct_diffs=0 nonfloat_diffs=0 floats=332 differing_floats=145 max_abs_diff=1.421e-14
889c13cc62be0ef4ace46616e4eabcb139eb39e18aacf54305e4f4ca15a2737b  /tmp/rerun/v3.geojson
```

与执行方的数逐项相同。判断：没有越出任务单（单 §2 第 6 条自己就点了这件事），也不会掩盖真问题，因为结构和全部非浮点值仍是逐字节比，浮点差最大 1.42e-14 度（约 1.6 纳米），而任何真实改动（换一个控制点、换变换、改一段描线）都在 1e-6 度以上，差八个数量级。两点要补：一是这次比较用的脚本不在仓库，`rerun` 的证据只指回报告自己的一句话，属于自报；二是 P1-9b 正式改用容差时，比较器要进仓库，容差写死（建议 1e-9 度，约 0.1 mm），并配一条「扰动 1e-7 度必须失败」的反例，旧的逐字节断言改成容差版或标明只在原机成立，不要留一条长期红灯。`generated_at_commit` 记 `43a336f` 而状态写 `present`，依据是数据与生成器同在该提交首次入库、其后输入都没改，我查 `git log` 属实（v3 数据与生成器只出现在 `43a336f`，控制点集与 jobs 在同日更早的提交），加上重跑在 1.4e-14 内复现，认定可以接受；只是它是推定，`reason` 已写明。

## 5. 独立复核

### 5.1 校验器是否真的 fail-closed（`P1-11_acceptance/probe.js`）

在 `git archive` 出来的仓库副本上逐项破坏、跑校验器、还原。结构类 24 项全部按预期拒绝（基线通过）：要素的 L2／L4／L5 清空又不写缺口（`E_RING_EMPTY`）；读数文件 sha256 在清单里改、在磁盘上改（`E_SHA_MISMATCH`）；指向不存在的文件（`E_FILE_MISSING`）；`../` 路径（`E_PATH`）；`present` 而 sha256 为 null；`not_in_repo` 缺 `location`；未核事实缺 `reason`；冲突只剩一个候选、冲突却择了值（`E_CONFLICT`）；证据锚文字不在文件里、证据文件不存在、裁定锚文字不在文档里（`E_ANCHOR`）；数据坐标末位改一个数字（`E_DATASET_SHA`）；地名表改一个控制点坐标并把 sha256 重新钉上（`E_GCP`）；控制点改成非 Wikidata 来源（`E_GCP_NON_WIKIDATA`）；要素改名（多一缺一）；页内位置指向本要素以外的页；未知顶层键；删掉页图许可层；`--require-complete`。

语义类 9 项里 8 项放行（`PROVENANCE OK`），分两类（复验时更正：首轮这里误写为 7 项，按下列两类实数是 4＋4）：

1. **能离线核却没核（执行方）**：控制点复核记录里 `diff_m` 改成 900 而 `verdict` 仍是 match；`repo_lat` 改得与地名表不同；`qid` 改得与 `source_url` 不同；某要素第一个页内位置 x 挪 500 像素，已不对应数据 `claims[].locator` 里的那段文字。这四组值清单自己写了、对照物就在仓库里，校验器应当核（R-1、R-2）。我另外用脚本核了真实清单：22 点的 `repo_lat/lon` 与地名表逐位相同、`qid` 与 `source_url` 一致、`diff_m` 重算差都不到 0.1 m，所以**现有数据没问题，问题在没人看守**。
2. **状态本身是否属实（规格边界）**：把档号的 `not_investigated` 改成 `present`（证据原文还写着「按标题对应」）、把送付状日期的冲突直接定成 1939-07-07 并删掉候选、把读数模型从「按文档推定」改成 `present`、给一个前锋要素挂上不相干的 14日夕 描线读数，都能通过。单 §5 没要求这类检查，校验器本来就只能看结构；但这意味着「未完成项被当完成」只靠人看 diff 才能发现。建议（不作本单返工）：P1-12 或发布前加一条「状态只能往完成方向走，且每次从 `not_investigated`／`conflict` 变成 `present`，必须新增一条指向页图（L2）或公开网页的证据」的比对检查，对照上一版已提交的清单。

主会话核过的点被改成 `present` 却没有值，会被 `E_VALUE_MISSING` 拦下，这一项按预期拒绝。

### 5.2 测试套件的变异检查（`P1-11_acceptance/mutants.py`）

逐一关掉校验器里 20 条检查，再跑 `check_provenance.test.js`：杀死 12，存活 8。存活的是：事实缺 `reason`、冲突择了值、非 Wikidata 来源、许可层缺失、页内位置指向他页、裁定锚文字、`not_in_repo` 缺 `location`、路径穿越。这 8 条检查在校验器里是对的（5.1 的探针都拦住了），只是没有测试会在它们被删掉时变红。其中「许可层缺失」报告列为已测，但测试是把整个 `license` 清成 `{}`，触发的是「license 必须非空」那条，真正的「某层没有任何来源记录」分支没被测到。执行方自己的变异自检（必测 8，关 sha256 比对）我复现为被杀死，属实。

### 5.3 控制点对 Wikidata 的独立抽查

只读取 `Special:EntityData/<QID>.json`，读 P625，自算大圆距离与逐轴角秒差。执行方的 22 点里抽 6 点，另加执行方没复核的主会话 4 点：

| 地名 | QID | 条目（P31） | lastrevid | 距离 | Δ纬／Δ经 | 与执行方 |
|---|---|---|---|---|---|---|
| 周家口 | Q198061 | 周口市（地级市） | 2575882283 | 12.5 m | 0.07″／0.48″ | 同 |
| 開封 | Q208471 | 開封市（地级市） | 2589437930 | 0.0 m | 0／0 | 同 |
| 崔橋 | Q11053848 | 崔桥镇（镇） | 2523419488 | 15.6 m | 0.45″／0.28″ | 同 |
| 陳州 | Q10929326 | 淮宁街道（街道） | 2526556410 | 14.7 m | 0.44″／0.22″ | 同 |
| 太康 | Q10929324 | 陽夏街道（街道） | 2526556407 | 0.0 m | 0／0 | 同 |
| 水寨集 | Q11129810 | 水寨街道（街道） | 2526572049 | 0.0 m | 0／0 | 同 |
| 常營集＊ | Q11060479 | 常营镇 | 2523420005 | 15.4 m | 0.40″／0.37″ | 执行方未核 |
| 底閣＊ | Q13693235 | 邸阁乡 | 2581027949 | 5.5 m | 0.04″／0.21″ | 执行方未核 |
| 扶溝＊ | Q10929445 | 桐丘街道 | 2526556543 | 6.8 m | 0.02″／0.26″ | 执行方未核 |
| 槐店＊ | Q11120620 | 槐店回族镇 | 2535258484 | 10.1 m | 0.16″／0.34″ | 执行方未核 |

＊主会话核过的 4 点。每个条目都只有一条 P625（rank normal），条目号与地名表 `source_url` 一致。抽查的 6 点 lastrevid 与执行方记录相同，数值逐项吻合。所以 26 点现在全部与 Wikidata 一致；这 4 点的结果目前只在本记录里，清单仍写 `not_investigated`（见 R-5）。

### 5.4 「1 角秒（约 31 m）」判据

仓库坐标多数是按整角秒取整的十进制值，所以抄录无误时，逐轴差最多 0.5″，在北纬 34° 约合纬向 15.4 m、经向 12.8 m，合起来最多约 20 m。执行方用的「大圆距离 ≤31 m」是纬向 1″ 的长度，比取整误差的上界松了约一半，而且没有从取整规则推出来。复核结果不受影响：22 点逐轴最大差正好 0.50″（南曹集经向），我抽的 10 点都 ≤0.48″，用严格判据也全部通过。建议改成「逐轴 |Δ| ≤ 0.5″＋0.01″」，按取整规则写明理由；对没有取整的点（如开封、西华等逐位相同或写到 1e-7 的），判据自然更紧。

更要紧的是判据测的是什么：它只证明地名表把 Wikidata 当时的坐标抄对了，是抄录核对，不是地名同定。配准的真实不确定性在于「这个现代条目是不是 1938 年图上那个地方、它的代表点离当年镇中心多远」，量级是百米到公里，比 31 m 大得多，跟留一最大 8.2 km 才同一量级。清单里叫 `wikidata_recheck`、面板写「对 Wikidata 原页复核 22 个」，读的人容易理解成「坐标已证实」。

### 5.5 现代行政单位与 1938 年地点不对等的风险

抽查里两点直接对到地级市条目：周家口 → 周口市（Q198061，P31 地级市）、開封 → 開封市（Q208471）。其余多为街道或镇（陳州 → 淮宁街道、太康 → 陽夏街道、扶溝 → 桐丘街道）。地名表对一部分点已写了很好的说明（太康：「現街道の代表点で、旧県署の地点ではない」；中牟：与西部新市街区别；槐店：与 1938 年县城老城镇是两地），但周家口、開封的 `ambiguity` 写的是「なし」。地级市的代表点碰巧落在旧城附近，对这次配准的影响大概不大，可是「なし」会让以后的读者以为同定没有疑问。

建议在出处里这样标（落点在地名表或清单的控制点条目，任选其一，先由 Sam 定，不作本单返工）：

- 把「坐标抄录核对」与「地名同定」分成两个字段：现有 `wikidata_recheck` 改名或加注为抄录核对；另设 `identity`，取值如 `same_settlement`（条目就是该聚落）／`successor_unit`（继承该聚落的现代街道、镇）／`containing_unit`（包含它的更大单位，如地级市）／`unresolved`，各附理由与证据。
- 记录条目的类型（P31）与「代表点的含义」，例如「地级市代表点，非 1938 年周家口镇中心」。
- 同定带来的空间误差按 AGENTS §4 单独编码，没有依据就留 `null` 写原因，不并入抄录差，也不并入留一误差。
- 面板文字改成「坐标与 Wikidata 条目一致 22 个（抄录核对，不等于地名同定）」。

### 5.6 有没有模型补造或择一

没有。送付状日期是 `conflict`、`value: null`、两个候选各带出处；档号保留原记录值并标 `not_investigated`；读数模型标「按文档推定」并写明本机记录位置；页图渲染方式、同一文件核对都是 `not_investigated`；许可两层 `not_investigated`、衍生几何维持 unknown。清单里所有坐标值都是从地名表、控制点文件、数据原样复制的（5.1 的检查和我的脚本核对都对得上），Wikidata 复核值来自条目原始数据，我抽查复现。L3 的 45 处像素坐标是从数据 `claims[].locator` 的文字拆出来的，我抽看 4 个要素都与原文一致，但校验器不核这一点（R-2）。

## 6. 返工要求（执行方，修完由验收方复验）

- **R-1** 校验器核对控制点复核记录：`qid` 必须等于 `source_url` 末段；`repo_lat/lon` 必须等于地名表该条；`diff_m` 由 `wikidata_lat/lon` 与 `repo_lat/lon` 重算，差不超过 0.1 m；`verdict` 必须与判据一致。判据按 §5.4 改成逐轴 ≤0.5″＋0.01″ 并写进 `field`。每条配一个会失败的测试。
- **R-2** 校验器核对页内位置：每个 locator 的页号与 (x, y) 必须能在 `from` 指向的那条数据 claim 的 `locator` 文字里找到（形如 `p06 (664.0,661.7)` 或 `p06 注记 (842,811)`，数值按原文的小数位比）。配测试。
- **R-3** 测试补上 §5.2 存活的 8 个变异，补完附变异运行输出（可直接用 `P1-11_acceptance/mutants.py`，应为 20/20 杀死）。「缺许可层」改成只删一层、其余层还在。
- **R-4** 文字：清单里 3 处「P1-11_REPORT.md §2.3」应为 §2.5（改后清单 sha256 会变，报告里的 sha256 跟着改）；任务单抬头「11d 按协调方……只如实标状态」已过时，改成第二轮已做；报告 §3 补一条「`js/sam/research_layer_core.js` 在单 §6 白名单外」的偏差说明；面板文字按 §5.5 末条改，避免把抄录核对读成同定。
- **R-5（可选，不阻塞）** 主会话核过的 4 点也按同一方式复核（4 次只读查询，我已核过，结果见 §5.3），状态改成 `present`，免得核得最多的 4 点在清单里反而显示为「未核」。不做的话，至少在面板上写明这 4 点由主会话核过。

不要求返工、留给后续的：状态改动的比对检查（§5.1 第 2 类，交 P1-12 或发布前）；清单生成脚本与 Wikidata 复核脚本进仓库（白名单要另开，属规格）；P1-9b 的容差比较器（§4）；地名同定字段（§5.5，先由 Sam 定落点）。

## 7. 浏览器终验（Sam 在 Mac 与 iPad 上做）

本机起 `python3 -m http.server 8765 --bind 127.0.0.1 --directory <仓库根>`，切到 `sam/p1-11-provenance-i3mtvs`，年份拨到 1938：

1. `http://127.0.0.1:8765/?research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json`
   预期：右下状态面板多一行「点选（或轻触）一个研究要素查看出处」。点任一前锋点、决口叉或 14日夕 线，面板分行列出档案与档号（带［not_investigated］）、「文件日期：冲突：1939-07-07／昭和十四年十月七日（1939-10-07）（不择一）」、页、页内位置数、读数份数与模型（注「按文档推定」）、裁定、配准（bmap-r2-dedup，poly2，留一最大 8215.54 m，26 点）、生成器 `@43a336f`、四层许可。按「关闭出处」回到提示行；拖动、缩放后所选保持。
2. 同一地址去掉 `&research_provenance=…`：面板与改动前一样，没有出处行，点要素没有反应。
3. 只留 `?research_provenance=data/sam/huanghe1938/provenance_v3.json`：面板报配置错误。

iPad 竖屏上请特别看三件事：轻触一个前锋点，是被地图的拖动手势吞掉，还是能打开出处（点的触控半径约 9 像素乘缩放系数，线约 16 像素宽）；14日夕 线旁的透明触控带会不会挡住其下上游要素的提示；面板过长时能不能在面板内滚动（最高 45vh）。有任何一项不对，告诉执行方收窄触控区或改用长按。

## 8. 这份 BLOCKED 的半成品是否先合入 main（交 Sam 定）

我的看法是可以先合，但要等 R-1～R-4 修完复验之后，并且在 ROADMAP 第 6 项上写「P1-11 云端部分已验收，档号、送付状日期、页图同一文件两环待原件」，不写 P1-11 完成。

理由：改动全是新增，研究图层不带新参数时行为不变，三份数据和上游代码零改动，`validate_atlas.js` 仍通过；P1-12 导出要原样带上这份清单，清单在 main 上比在分支上好接；分支拖久了会与 P1-9、P1-12 的改动打架。清单里的缺口都如实写着，合进去等于把「哪里还不知道」也公开记下来，这本身符合 AGENTS §4。

风险有四点。其一，仓库是公开的，清单里写了 JACAR 条款摘要和「推定为防衛研究所提供」，但没有页图、没有原文段落，按 AGENTS §7 可以公开；只是档号未核，「防卫研究所」这层推定若错了，公开记录里要再改一次。其二，原件到了之后清单会重写（sha256 变），main 上会多一次改动，代价小。其三，校验器的语义缺口（§5.1 第 2 类）合进 main 后仍在，后来者若直接把 `not_investigated` 改成 `present`，没有机器会拦，要靠评审。其四，main 上仍有一条 v3 逐字节测试长期失败，这不是本单引入的，但合入时最好在 ROADMAP 里点名它由 P1-9b 处理，免得被当成新回归。

不合的代价是等原件。D5 送付状页与 B 图 8 页还没上传，等待时间不定；如果你打算这几天就传，一起补验再合也可以。

## 9. 复验（`be4e803..6e34c87`）

复验对象是执行方返工提交 `6e34c87`（「fix(sam): P1-11 acceptance rework R-1..R-4」），改了 7 个文件：校验器、校验器测试、`research_layer_core.js` 一行面板文字及其测试一行、清单 3 处节号、报告、任务单抬头一行。`git diff --quiet be4e803 6e34c87` 对三份黄河数据、来源记录、地名表、契约、`index.html`、`validate_atlas.js`、`research_layer.js` 为真。所有检查都在 `git archive 6e34c87` 出的副本上跑，跑完核对清单与原文件逐字节相同。

**结论：通过。** 首轮评分 B 记的是 `be4e803` 交付时的状态，不改；返工本身没有新的扣分，四项都按要求做到，而且做得比要求的紧（例如 R-1 还要求证据里有该条目网址、`value` 严格八键）。判据、同定标法、是否先合入 main 三件仍等 Sam，本线程没有合入。

### 9.1 实跑

JS 五套 exit 0：`check_provenance.test.js`「48 cases passed」（26 → 48）；`research_layer_core.test.js`、`validate_research.test.js`、`georef_core.test.js`、`hydro_inventory.test.js` 照旧全过。Python 三套 exit 0，`build_huanghe1938_bmap_v3_test.py` 仍是那条在 main 上也失败的跨机器浮点断言（§4），没有新失败。

```text
check_provenance: provenance data/sam/huanghe1938/provenance_v3.json sha256=d1815e120b55f3e5174be889c22de2d12afdca7c7dde7b6e5fd1ded2a7b4a8d9 features=15 sources=2 pages=8 arms=42 arbitrations=9 gcp_sets=1 builds=1
ring L5 present=28 not_in_repo=0 not_investigated=4 no_access=0 known_absent=0 conflict=0
gaps not_investigated=24 conflict=1
PROVENANCE OK
--require-complete: exit 1, E_INCOMPLETE=25, 其他错误 0
node scripts/validate_atlas.js: exit 0（末行 110 curated regional/rival regime profiles verified）
```

清单只变了 3 处「§2.3 → §2.5」，sha256 由 `aefee331…` 变为 `d1815e12…`，报告已跟着改。

### 9.2 重放首轮探针与变异

`probe.js` 重放 33 项：结构类 24 项照旧全部拒绝；首轮放行的 8 项里，执行方可修的 4 项现在都被拦下——`diff_m`=900 而判 match、`repo_lat` 与地名表不同、`qid` 与 `source_url` 不同（三者都报 `E_RECHECK`），页内位置 x 挪 500 像素（`E_LOCATOR_TEXT`）。仍然放行的 4 项都是 §5.1 第 2 类的规格边界：把未核档号改成 `present`、把送付状日期冲突直接定成一个值、把「按文档推定」的读数模型改成 `present`、给要素挂不相干的读数臂。这几项不是本单要求，处理建议见 §5.1。

`mutants.py` 重放首轮 20 个变异：**killed 20/20**（首轮 12/20）。

### 9.3 针对新检查的补充探针（`probe2.js`）与变异（`mutants2.py`）

| 探针 | 结果 |
|---|---|
| 页内位置 y 挪 0.1 像素 | 拒绝，`E_LOCATOR_TEXT` |
| 同一 claim 原文里写着的另一个位置互换 | 通过（应当通过） |
| 如实记录的 mismatch（Wikidata 坐标挪约 40 km，`diff_m` 重算，`verdict: mismatch`） | 通过（应当通过：记录如实，结论交 §10 的停止规则） |
| 复核证据网址指向别的条目 | 拒绝，`E_RECHECK` |
| 复核记录多一个键 | 拒绝，`E_KEY_UNKNOWN` |
| `verdict` 写 mismatch 而距离只有 15 m | 拒绝，`E_RECHECK` |
| `lastrevid` 写成字符串 `"latest"` | **通过**（未查类型） |

对新加的 8 条检查做变异（关掉 qid、证据网址、仓库坐标、距离重算、判定各一条，判据从 31 m 放宽到 3100 m，locator 原文比对整条关掉，比对时忽略 y）：**killed 8/8**。执行方自报的另 8 个变异我没有逐一复现，但覆盖的是同一批检查，以上结果足以说明测试能抓住它们。

### 9.4 遗留（均不阻塞）

- `lastrevid` 未查是否为正整数；它是复核可追溯的关键（Wikidata 坐标会被改），建议顺手加一行类型检查。
- 如实记录的 mismatch 会通过，这是对的；但单 §10「3 点以上不符即停」目前只靠人读，建议校验器在汇总行里报 `recheck mismatch=N`，N≥3 时非零退出。
- 判据仍是常量 31 m（`RECHECK_MATCH_M`），代码注释写明待 Sam 定；改成逐轴 0.5″＋0.01″ 时 26 点仍全部通过（§5.3、§5.4 已核）。
- 地名同定的标法（§5.5）未动，面板文字已改成「坐标与 Wikidata 条目一致 22 个（抄录核对，不等于地名同定）」，不会再被读成同定已核。
- R-5（主会话 4 点复核进清单）执行方本轮没做，可选；我在 §5.3 核过的结果仍只在本记录里。
- 浏览器终验仍是 Sam 的，网址与要看的三件事见 §7，面板配准一行的预期文字以本节为准。

## 10. 按 Sam 裁定改后的复核（`6e34c87..e53bec1`）与合入

Sam 2026-12-28「都照建议」定了三件：控制点抄录核对判据收紧为逐轴 ≤0.5″（加 0.01″ 余量）；出处清单为每个控制点单列「同定层级」，不改坐标；云端部分复核通过后先合入 main，ROADMAP 写「云端部分已验收，原件两环待补」。执行方在 `e53bec1`（「feat(sam): P1-11 Sam rulings — per-axis 0.5" criterion, identity level, ROADMAP item 6」）实现，并顺带做了 R-5（主会话 4 点也复核进清单）。改了 8 个文件：清单、校验器及其测试、`research_layer_core.js` 加一行面板文字及其测试一行、报告、任务单抬头一行、ROADMAP（§1 裁定一行、第 6 项状态、更新记录一行）。

**结论：通过，已合入 main（SHA 见 §10.5）。** 三份黄河数据、来源记录、地名表、契约、`index.html`、`validate_atlas.js` 对 main `2c93887` 仍零改动。

### 10.1 实跑（在 `git archive e53bec1` 副本上）

JS 五套 exit 0：`check_provenance.test.js`「64 cases passed」（48 → 64），其余四套照旧。Python 三套 exit 0，`build_huanghe1938_bmap_v3_test.py` 仍是那条旧的跨机器浮点失败。`node scripts/validate_atlas.js` exit 0。

```text
check_provenance: provenance data/sam/huanghe1938/provenance_v3.json sha256=83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa features=15 sources=2 pages=8 arms=42 arbitrations=9 gcp_sets=1 builds=1
ring L5 present=58 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
gcp bmap-r2-dedup points=26 wikidata=26 checked_by_main_session=4
gaps not_investigated=20 conflict=1
PROVENANCE OK
--require-complete: exit 1, E_INCOMPLETE=21（页图渲染 8、页图同一文件 8、档号、送付状日期、来源 url、页图许可、衍生几何许可各 1）, 其他错误 0
```

L5 由 `present=28 not_investigated=4` 变为 `present=58 not_investigated=0`：26 点复核记录加 26 条同定层级加 6 条链接与事实。

### 10.2 0.500″ 边界点

南曹集经向差的精确值是 0.500004″：Wikidata 现值 114.20125（114°12′04.5″，正好半角秒），仓库值 114.20138889（取整为 114°12′05″），两者真实差恰为 0.5″，多出的 4×10⁻⁶″ 是十进制与浮点表示的噪声。判定在 0.51″ 门槛下稳妥：浮点噪声比 0.01″ 余量小三个数量级以上，而 0.01″ 在这个纬度上的经向长度约 0.26 m，真正的抄录错误（至少差一个整角秒，约 25 m）不可能藏在余量里。反过来看，余量是必要的：把门槛改成正好 0.5″ 的变异会让真实清单报错，被测试抓住（10.4）。我又把南曹集的 Wikidata 经度再挪 0.02″（到 0.52″）而仍判 match，校验器报 `E_RECHECK`。

### 10.3 同定层级是否有据

规则写在校验器里，由条目的 P31 机械推出：含 Q748149（地级市）→ `containing_unit`；只含 Q735428（镇）、Q1500350（乡）、Q986065（街道）→ `successor_unit`；其余 → `unresolved`（须配 `not_investigated`）。`same_settlement` 这一级定义了但按规则推不出来，等于目前不允许单凭 Wikidata 宣称「条目就是该聚落」，这是保守的，以后若由人核出同定，要先改规则。

我对 26 个条目重新只读取了 Wikidata 现值（`Special:EntityData`），25 个的 P31、lastrevid、P625 与清单逐项相同；南曹集（Q10908122）连续被限流没取到，清单里它的值与执行方第二轮记录一致、内部算术经校验器核对无误。分类结果是周家口、開封为 `containing_unit`（P31 为地级市、大城市），其余 24 点为 `successor_unit`，与条目类型相符。每点带 `point_meaning`（如周口市一条写明「坐标是该单位在 Wikidata 的代表点，不是经核实的 1938 年聚落中心」）、`identification_source`（沿用地名表某号）、`spatial_error_m: null` 及按 AGENTS §4 写的理由。面板加了一行「同定层级：今乡镇级单位 24、今地级市等包含单位 2（条目是哪一级现代单位；与 1938 年聚落的对应沿用地名表）」。

补充探针：把周家口改标 `successor_unit`、把它的 P31 删到只剩「大城市」而仍标 `containing_unit`、把崔橋标成 `same_settlement`，都报 `E_IDENTITY`；P31 只剩「大城市」时改标 `unresolved` 加 `not_investigated` 则通过，符合规则。

两点小意见，不阻塞。一是键名 `successor_unit` 字面上有「继承」的意思，而规则只看条目是乡镇级单位，没有核过继承关系；面板和 `field` 说明写的是「今乡镇级单位」「层级只说明条目是什么单位」，读者不会误解，但以后改键名为 `township_level_unit` 之类会更准。二是 `spatial_error_m` 填数字时不要求证据，现在全是 null 不成问题，日后填值时应要求附出处。另外圃田集条目的清单标签取了 zh-hans 变体「圃田乡」，而该条目 P31 是街道、主中文标签为「圃田街道」，层级判定不受影响。

### 10.4 重放探针与变异

首轮 `mutants.py` 20 个：killed 20/20。针对本轮新检查自写 `mutants3.py` 11 个（判据放宽到 5″、去掉余量、只判纬向、存储的逐轴差不重算两条、层级不由 P31 推、地级市类不认、unresolved 与状态不配对、null 误差不要理由、证据网址不核、整个同定检查跳过）：killed 11/11。`mutants2.py` 里除「判据 31 m 放宽」一条因常量已删而跳过外 7/7。`probe.js` 结构类 24 项照旧全部拒绝；仍放行的 4 项是 §5.1 所说的规格边界（状态由未核改已核等），不变。`lastrevid` 写成字符串仍能通过（§9.4 遗留，未改，不阻塞）。

### 10.5 合入

合入前 `git fetch` 确认 origin/main 仍是 `2c93887`。按 Sam 的裁定，先 `--no-ff` 合执行分支 `sam/p1-11-provenance-i3mtvs`（`e53bec1`），再 `--no-ff` 合本验收分支，合并结果上重跑测试与 `validate_atlas.js` 后推送，`ls-remote` 核对。合入后的 main SHA 记在本节末行的提交信息里，并在线程回报。

遗留待办（都已写入报告或 ROADMAP，不阻塞）：原件两环（JACAR 档号、送付状日期）与页图同一文件核对等 Sam 上传；页图与衍生几何许可要问所藏机关；v3 逐字节测试交 P1-9b 改容差；状态由未核改已核的比对检查交 P1-12 或发布前；`lastrevid` 类型检查；清单生成脚本与复核脚本进仓库；浏览器终验仍是 Sam 的（§7，面板配准两行以本节为准）。
