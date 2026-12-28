# 任务单 P1-11｜P1 闭环「出处」：每个黄河要素的出处链可机械回溯，缺口如实列出（草稿，未派发）

- task_id：`jsm-p1-11-provenance`
- 起草：Sam's Agent(Opus-5.5)，2026-12-28；**状态：已派发（云端部分），未入 main**。
- **Sam 裁定（2026-12-28「都照建议」）**：D-P1 选 (a)，本单就做 §6 的点选查看（提示框在 iPad 上看不到）；D-P2 选 (a)，档号与送付状日期（§2 第 1、2 条，11e）等 Sam 把 D5 送付状所在页与 B 图 8 页一起传到 Drive 后再核，11f 同时做；D-P3 选 (a)，读数臂的模型接受「按文档推定」并注明出处，本机运行记录日后发布前再核。另两项属 P1-12：D-E1 导出先做命令行；D-E2 工作区不干净默认拒绝导出，`--allow-dirty` 放行。
- 执行：频道另开的执行线程，2026-12-28，从 `18af89e` 开分支 `sam/p1-11-provenance-i3mtvs`。本棒只做不看原图与原件的 11a、11b、11c、11g；11d 第一轮按协调方「不自行大批联网核坐标」的指示只标状态，Sam 2026-12-28「两件都做」后第二轮已做（22 点，报告 §2.7）；11e、11f 待 Sam 上传。
- **Sam 裁定（2026-12-28「都照建议」，验收 B 之后）**：① 控制点复核判据收紧为逐轴 ≤0.5″（＋0.01″ 容差），26 点按此重跑；② 出处清单为每个控制点单列「同定层级」，如实标出对到今地级市（周家口、開封）等现代单位的点，不改坐标；③ 云端部分复验通过后先合入 main，ROADMAP 第 6 项写「P1-11 云端部分已验收，原件两环（JACAR 档号、送付状日期）待补」。合入由验收线程做。
- 路线图位置：`docs/sam/ROADMAP.md` 第 6 项闭环「几何 → **出处** → 年份切换 → 解释选择 → 导出」。依据：Sam 2026-12-28 对 P1-9 草稿 D3 的裁定（闭环中不看图的「出处」「导出」先排）与当日「起草出处和导出」。
- 基线：main `2c93887`（契约 0.4.0）；数据 `data/sam/huanghe1938/huanghe1938_bmap_v3.geojson`（0.3.0，15 要素）。v4（P1-9b）出来后照本单同一格式补一份，不另立规则。
- 姊妹单：P1-12「导出」把本单产出的出处清单原样带进导出包，所以本单先于 P1-12 完成。

## 0. 本单要回答的问题

现在每个要素的 `claims` 用一行自由文字写出处（如 `p06 注记 (824,1117)`），提示框把它原样显示出来。读的人能看到「来自哪份档案哪一页」，但看不到、也无法机械核对后面那几环：哪张页图（哪个文件、哪个 sha256）、哪几家读数、谁裁定、用哪套控制点配准、控制点坐标又从哪来、各层许可是什么。本单把这条链写成机器可读的清单，用器械逐环核对它指向的仓库文件确实存在、内容未变；链上缺的环节一律写明缺口状态和原因，**不补造**。

P1 通过只要求出处链「完整地说清楚」，不要求每一环都有答案。许可仍是 unknown 也可以，但必须说明是哪一层、为什么、谁能查清。

## 1. 每个要素该带到什么程度（出处链的六环）

| 环 | 内容 | 现有材料（仓库内） | 判定 |
|---|---|---|---|
| L1 档案记录 | 档案机构、档号、文件题名、日期、链接 | `fronts_sources.json` 的 `src-jacar-d5-1939` | 档号须与原件核对；日期冲突须裁定 |
| L2 页图 | 文件内页号、页图文件路径、sha256、渲染方式 | `docs/sam/audit/bmap_georef/input_run.log` 记有 `docs/sam/files/pages/D5/p05–p12.jpg` 的 sha256 | 页图按 AGENTS §7 不进 git，记为 `not_in_repo`＋sha256 即算完整 |
| L3 页内位置 | 注记或线所在页与像素坐标，及坐标系（单页像素／拼接坐标） | `claims[].locator` 自由文字；`candidates.json`；`trace14/jobs.json` | 须能从清单机械取到页号与坐标，不再只靠解析自由文字 |
| L4 读数与裁定 | 哪几家读数（文件、sha256）、每家是哪个模型哪一轮、用的 prompt 与 schema、主会话裁定在哪份文件哪一节 | `bmap_reads/`、`trace14/`；裁定在 P0b-8 §3、P1-5 任务单 R2-3、P1-8 任务单 §1 | 文件与裁定位置必须有；模型对应与 prompt 若不在仓库，写 `not_in_repo` 及所在位置 |
| L5 拼接与配准 | 拼接方案、控制点集合（文件、sha256）、每个控制点的坐标来源（地名表条目、Wikidata 条目）、变换类型与留一误差 | `analysis.json`、`gcp_set_bmap-r2-dedup.json`、`data/sam/gazetteer/huanghe1938_gazetteer.json` | 26 个控制点逐个链到地名表条目与其 `source_url` |
| L6 生成 | 生成器脚本、输入文件 sha256、生成时的代码版本 | `scripts/sam/tools/build_*.py`；v3 测试里的命令行 | 生成时的提交号若无记录，写 `not_investigated`，可从 git log 回查后改 `present` |

许可按 AGENTS §4 与 ROADMAP §4 第 7 条分三层另记，外加控制点坐标一层：

| 层 | 现状 | 本单要做的 |
|---|---|---|
| 档案记录（目录信息） | 未记 | 查 JACAR 利用条款（公开网页，只读），写明是否可引用、可转载 |
| 原图文件（页图） | 未记 | 同上；页图本身不进仓库，这一层只决定导出包能否附图（P1-12 不附图） |
| 衍生几何（我们描的线与点） | 每要素 `license_status: unknown` | 写明它取决于原图条款，原图未清之前维持 unknown |
| 控制点坐标 | `src-wikidata` 为 cleared | 核实 26 点都来自 Wikidata（CC0）；有非 Wikidata 来源的要列出 |

## 2. 起草时已查到的差距（仓库内实查，2026-12-28；不补造，留给执行方复核）

1. **档号未核**：`src-jacar-d5-1939` 的 `edition` 写「JACAR Ref. C04121393700（按标题对应，PDF 内未见编码）」，`url: null`。档号是按题名对上的，没有在原件或 JACAR 页面上核过。
2. **送付状日期冲突**：同一来源记录写 1939-07-07（P0b-7 表 B 行同）；P0b-6 §3 写 D5「送付状一类，日期有 昭和十四年十月七日 等」。两处差三个月，需看原件定。
3. **读数臂的模型没有机读记录**：`bmap_reads/pNN_{a,b,t}.json`、`trace14/g?{t1,t2,s1}.json` 文件里都没有模型名或运行号，只能靠文件名惯例加文档文字（P0b-8 开头、P1-6／P1-8 任务单）推出。`bmap_reads` 的 prompt 不在仓库（P0b-5 记运行文件在本机 `~/codex-claude-runs/jsm/`）；Codex `*.jsonl` 原始日志按 AGENTS §7 压缩保留，但不在仓库。
4. **裁定只有文字**：主会话的裁定（难字、注记归并、分级）散在 P0b-8 §3、P1-5 任务单 R2-3、P1-8 任务单 §1 的表里，要素数据里没有指向它们的引用。
5. **控制点坐标核对率**：`gcp_set_bmap-r2-dedup.json` 的 26 点按名称都能对到地名表，`source_kind` 全为 `wikidata`；其中主会话核过的（`checked_by_main_session: true`）只有 4 点。控制点文件本身不带 Wikidata 条目号，只能经地名表按名称间接关联。
6. **生成时的代码版本**：v2、v3 文件里没有记生成器的提交号或输入 sha256；v3 测试在别的机器上重跑会有 145 个浮点值末位不同（P1-10 报告 §2.6），所以「重跑等于原文件」只在原机成立。
7. **许可三层都没有记录**：来源记录只有一个 `license_status`，契约里没有「原图文件许可」这一层的位置。

以上第 1、2 条要看原件；其余在仓库内或公开网页上就能做。

## 3. 交付物与白名单

| 路径 | 改动 |
|---|---|
| `data/sam/huanghe1938/provenance_v3.json` | 新建：出处清单（§4） |
| `scripts/sam/check_provenance.js` | 新建：fail-closed 校验器（§5） |
| `scripts/sam/check_provenance.test.js` | 新建 |
| `docs/sam/audit/P1-11_REPORT.md` | 新建：报告与差距表 |

不改：`fronts_sources.json` 与三份黄河数据（来源记录的更正另立小单，经 Sam 同意后做）、契约、`js/`、`index.html`。若 Sam 选 §8 D-P1 (a)，白名单另加 §6 的两行。

## 4. 出处清单格式（`sam-provenance/0.1`）

顶层严格键：`provenance_schema`（值 `sam-provenance/0.1`）、`dataset`（`{path, sha256, dataset_id, dataset_revision}`）、`sources`、`pages`、`arms`、`arbitrations`、`gcp_sets`、`builds`、`features`。除 `features` 外都是以 id 为键的对象，供要素条目引用，避免逐要素重复。

- **链接值**：凡是指向文件的地方都写 `{path, sha256, status}`。`status` 取值：`present`（在仓库，sha256 可核）、`not_in_repo`（按规定或现实不在仓库，须给 `location` 说明在哪里，sha256 有就写）、`not_investigated`（没查）、`no_access`（查了但无权取得）、`known_absent`（确认不存在）。后四种必须带非空 `reason`。
- **事实值**（档号、日期、模型名等）写 `{value, status, reason, evidence}`；`evidence` 指向文档路径加节号。冲突时 `status: conflict`，`value: null`，`candidates` 列出各说及出处，不择一。
- `sources.<source_id>`：`archive`、`archive_ref`、`document_date`、`url`、`license`（四层，见 §1）。
- `pages.<page_id>`（如 `D5-p06`）：`source_id`、页号、页图链接（`not_in_repo`＋sha256＋`recorded_in: input_run.log`）。
- `arms.<arm_id>`（如 `bmap_reads/p06_t`、`trace14/g2t1`）：读数文件链接、`reader`（模型与轮次，事实值）、`prompt`、`schema`。
- `arbitrations.<id>`：文档路径加节号或表行，以及它裁定了什么（一句话）。
- `gcp_sets.<gcp_set_id>`：控制点文件链接、`analysis` 链接、变换与留一误差（从文件复制数值，注明出处字段），`points[]` 每点：名称、地名表条目序号、`source_url`、`checked_by_main_session`。
- `builds.<id>`：生成器路径、输入文件链接、生成时提交号（事实值）。
- `features[]`：每个数据要素一条，严格键 `feature_id`、`claim_ids`（与数据里的 claim 一一对应）、`pages`、`locators`（`{page_id, x, y, coord_system, from}`）、`arms`、`arbitrations`、`gcp_set`、`build`。没有的环写空数组并在 `gaps` 里给原因。

清单是**派生的索引**，不是新的史料：只能引用仓库里已有的文件、文档或公开网页；不得写进任何未经文件支持的值。

## 5. 校验器 `check_provenance.js`（fail-closed，AGENTS §3）

- 参数：`--provenance <file> --data <dataset> [--require-complete]`；缺参、多参、未知参数一律非零退出；开口先报读了什么（路径、sha256、条数）。
- 检查：清单 `dataset.sha256` 与传入数据一致；数据里每个要素在清单中恰有一条，反之亦然；每个 `claim_id` 都能在数据里找到；所有 `present` 链接的文件存在且 sha256 一致；所有 id 引用能解析；非 `present` 都有 `reason`；`conflict` 都有至少两个 `candidates`。
- 输出：逐环的缺口统计（每环几处 `present`／`not_in_repo`／`not_investigated`／…），末行 `PROVENANCE OK` 或错误数。
- `--require-complete`：出现 `not_investigated` 或 `conflict` 即失败（`not_in_repo` 不算缺口）。**P1 通过不要求它通过**；它是给将来 release 用的。

## 6. （仅当 Sam 选 D-P1 (a)）界面上看得到出处
- `js/sam/research_layer.js`、`scripts/sam/research_layer_core.test.js`：点（或在触屏上轻触）一个研究要素，状态面板列出它的出处链摘要：档案与档号、页、读数家数与裁定位置、配准与误差、四层许可，缺口照写状态。URL 参数增加可选 `research_provenance=<路径>`，不带就维持现状。
- 浏览器（含 iPad 竖屏）终验由 Sam 在本机做。

## 7. 执行步骤，哪些不看原图

| 步 | 内容 | 要看 B 图原图或 D5 原件吗 | 在哪里做 |
|---|---|---|---|
| 11a | 按 §4 从仓库现有文件生成 v3 的出处清单；读数臂的模型按 D-P3 处理（选 (a) 时写推定值，`evidence` 指到文档原句，`reason` 注明「按文档推定，本机运行记录未核」） | 不看 | 云端 |
| 11b | 校验器与测试 | 不看 | 云端 |
| 11c | 查 JACAR 利用条款，写四层许可的现状与理由 | 不看（公开网页） | 云端 |
| 11d | 控制点逐点对 Wikidata 原页核坐标（26 点中尚有 22 点未核） | 不看 | 云端 |
| 11e | 核档号、裁定送付状日期（§2 第 1、2 条） | **看 D5 原件**（送付状所在页） | Sam 本机，或 Sam 把那几页传到 Drive 后在云端做 |
| 11f | 若 Sam 把 B 图 8 页传到 Drive：逐页算 sha256，与 `input_run.log` 比对，一致才把清单里的页图标成「已核同一文件」 | 只算 sha256，不读图 | 云端 |
| 11g | （D-P1 (a)）界面 | 不看 | 云端实现，Sam 本机终验 |

11e 做不了时，清单里那两项维持 `not_investigated`／`conflict`，不阻塞 11a–11d 交付，但 §9 的 P1 门槛要求它们有结论。

## 8. 待 Sam 定

| # | 事项 | 起草方建议 |
|---|---|---|
| D-P1 | 出处要不要在界面上看得到。(a) 本单就做 §6 的点选查看（提示框在 iPad 上看不到）；(b) 只做清单与校验器，界面留给 P1-S | (a)：闭环里「出处」这一步要能在演示里点到，而你会在 iPad 上看 |
| D-P2 | §2 第 1、2 条（档号、送付状日期）要看 D5 原件。(a) 把 D5 送付状所在页和 B 图 8 页一起传到 Drive，云端核；(b) 你在本机开原件看，告诉我结果 | (a)：和 9a 要的上传一次做完 |
| D-P3 | 读数臂的模型只能从文档文字推定（§2 第 3 条）。(a) 接受「按文档推定」并标明出处；(b) 要求回本机 `~/codex-claude-runs/` 的运行记录核对 | (a)，并在报告里列出本机记录所在位置，日后要发布时再核 |

## 9. 门槛（P1 通过所需）与必测项

**门槛**：
- v3 的 15 个要素在清单里各有一条，校验器 `PROVENANCE OK`；
- L1–L5 每环对每个要素都有链接或缺口说明，没有空白；
- §2 第 1、2 条有结论（核实、改正建议，或经看原件确认「无法核实」并写明原因）；
- 四层许可各有现状和理由；仍是 unknown 的，写清导出时如何标注（交 P1-12）；
- 若 D-P1 选 (a)：Sam 本机与 iPad 上能点到出处摘要。

**必测**（`node:assert`，每条都要能失败）：
1. 合法清单通过；数据 sha256 不符 ⇒ 失败；
2. 少一个要素、多一个要素、`claim_id` 指向不存在的 claim ⇒ 各自失败；
3. `present` 文件不存在、sha256 不符 ⇒ 失败；
4. 非 `present` 缺 `reason`、`conflict` 只有一个候选 ⇒ 失败；
5. id 引用悬空 ⇒ 失败；
6. 未知参数、缺参 ⇒ 非零退出；同一输入两次输出字节相同；
7. `--require-complete` 对含 `not_investigated` 的清单失败，对只含 `present`／`not_in_repo` 的合成清单通过；
8. 变异自检：去掉 sha256 比对，确认第 3 条失败；贴命令与输出，再恢复。

## 10. 推翻条件
- 11e 核出 `src-jacar-d5-1939` 的档号或日期指的不是 B 图所在的那份文件 ⇒ 先停，更正来源记录（另立小单），再继续本单。
- 任一读数文件、控制点文件的 sha256 与 `input_run.log` 或 `gcp_set` 里记的不一致 ⇒ 出处链断了，先查原因，不得改记录去凑。
- 控制点核对（11d）中有 3 点以上坐标与 Wikidata 原页不符 ⇒ 停，报主会话，配准误差需重估，可能牵动 P1-4 以后的全部几何。

## 11. 报告
`docs/sam/audit/P1-11_REPORT.md`：AGENTS 三段式；差距表逐环列出；回答「单里给出的数与你实测有出入吗」（尤其 §2 的 4/26、145 个浮点值等）。完工标记：最后一行 `P1-11 DONE` 或 `P1-11 BLOCKED`。
