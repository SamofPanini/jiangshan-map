# 任务单 P1-12｜P1 闭环「导出」：把某一状态下看到的研究要素连同出处、许可、时间精度一起导出（草稿，未派发）

- task_id：`jsm-p1-12-evidence-export`
- 起草：Sam's Agent(Opus-5.5)，2026-12-28；**状态：已派发，待验收，未入 main**。
- **Sam 裁定（2026-12-28「都照建议」）**：D-E1 选命令行，浏览器按钮、视域与恢复留给 P1-S；D-E2 工作区不干净默认拒绝导出，给 `--allow-dirty` 才放行，并在清单里记 `dirty: true` 与变动文件列表。
- 执行：频道另开的执行线程，2026-12-28（Sam「开工 P1-12」），从 main `e9145ff`（P1-11 云端部分已合入）开分支 `claude/project-thread-cui0g0`（本会话环境指定的分支名，未用 `sam/p1-12-export-…`）。执行中对 §2 白名单、§4 清单键的增补见报告「规格偏差」。
- **Sam 裁定（2026-12-28「都照建议」，执行之后）**：D-E3 许可层只在状态为 present 且值恰为 `cleared`、`CC0`、`public_domain` 时算 cleared，其余一律不算；出处清单格式下次升级（0.2）时给每层加机读字段，导出改读该字段。D-E4「未核→已核」的拦截不放进导出器，另开发布前检查小单。D-E5 导出包随附整份出处清单（逐字节副本）。D-E6 照用分支 `claude/project-thread-cui0g0`，不改名。
- 路线图位置：`docs/sam/ROADMAP.md` 第 6 项闭环最后一步「导出」，验收原文：「导出含代码 SHA、数据 revision、来源、许可、时间精度」。依据：Sam 2026-12-28 对 P1-9 草稿 D3 的裁定与当日「起草出处和导出」。
- 前置：P1-11（出处清单与校验器）。本单把出处清单原样带进导出包，所以排在 P1-11 之后；接口（§4 的 `provenance` 段）可以先按 P1-11 §4 的格式写。
- 基线：main `2c93887`（契约 0.4.0）。

## 0. 先划清：第 6 项的「导出」与 P1-S「证据包导出」

ROADMAP 里有两处都叫导出：第 6 项闭环的最后一步，以及 P1-S「研究场景保存/恢复与证据包导出」（写着依赖 6，验收是「年份、视域、图层、解释版本、数据 revision 一起导出，不只是截图」）。两者不划清，要么做两遍，要么互相等。

| 部分 | 归属 | 理由 |
|---|---|---|
| 给定「年份＋研究日期＋解释方案＋数据集」时，导出此刻可见的研究要素（几何与全部属性），加一份清单：代码版本、数据集 id／revision／sha256、契约版本、引用到的来源、四层许可、每个要素的时间精度（`valid`、`observed` 含 `span`、`dating_uncertainty`）、空间误差、证据方式、审核状态、显示状态（`possible`／`observed`）、被替代的旧条目 | **第 6 项（本单）**，P1 通过的必要条件 | 第 6 项验收列的五样（代码 SHA、数据 revision、来源、许可、时间精度）都在这里；没有它，演示里看到的东西无法被引用、复核或复现 |
| 出处链（P1-11 清单）原样随包 | 本单 | 「来源」不只是来源名，要能回溯到页图与读数 |
| 浏览器里的「导出」按钮 | P1-S | 静态页面拿不到 git 提交号，只能写资源哈希或留空；P1 先用命令行把这五样做对 |
| 视域（镜头位置与缩放）、图层开关、面板状态 | P1-S | 属于「回到同一画面」的工作流，不影响导出内容的史料可靠性 |
| 从导出包恢复场景（读回包、还原 URL 与镜头） | P1-S | 同上 |
| 截图、图片、压缩打包、多数据集或多解释并排比较 | P1-S | 同上；截图另有第三方原图许可问题 |

一句话：**本单导出「看到了什么、凭什么、能不能转载」；P1-S 导出「在哪里、怎么看到的」并能还原。** ROADMAP 中 P1-S 一行同步加上这句（见本单提交里的 ROADMAP 修改）。

## 1. 开工前必读与禁止事项
1. 仓库根 `AGENTS.md`（§3 器械纪律、§4 许可分层、§7 第三方文献）。
2. `docs/sam/CONTRACT.md`、`scripts/sam/research_contract.js`；`js/sam/research_layer_core.js`（`computeVisible`、`observedStateOn`、`computeSuppressed`）。
3. `docs/sam/tasks/P1-11_provenance_TASK.md` §4–5。
4. 禁止：读 `js/app.js`；装依赖（只用 Node 内置模块）；联网；commit；改数据文件、契约、研究图层。

## 2. 白名单

| 路径 | 改动 |
|---|---|
| `scripts/sam/export_evidence.js` | 新建：导出器 |
| `scripts/sam/export_evidence.test.js` | 新建 |
| `docs/sam/audit/P1-12_REPORT.md` | 新建 |
| `docs/sam/audit/P1-12_sample/` | 新建：用 v3 实数据跑出的一份示例导出（§6） |
| `docs/sam/audit/P1-12_mutants.js` | 执行时增补：变异自检脚本（§7 第 10 条与另加变异体） |
| `docs/sam/tasks/P1-12_evidence_export_TASK.md`、`docs/sam/ROADMAP.md` | 执行时增补（协调方指示）：记裁定与执行状态；第 6 项「导出」改待验收 |

## 3. 命令行

```
node scripts/sam/export_evidence.js --data <dataset> --sources <sources> --legacy-inventory <inventory> \
  --provenance <provenance> --year <整数年> [--date YYYY-MM-DD] [--interpretation <id>] --out <新目录> [--allow-dirty]
```

- fail-closed（AGENTS §3）：缺参、重复参、未知参数非零退出；开口先报读了什么（路径、sha256、条数）；`--out` 已存在即停，不覆盖。
- 数据集用 `validateDataset` 校验，有错误即停（告警照抄进清单）。
- 出处清单用 P1-11 的校验逻辑核对，未 `PROVENANCE OK` 即停；清单的 `dataset.sha256` 与传入数据不符即停。
- 可见集合**必须调用** `research_layer_core.js` 的 `computeVisible(dataset, year, date)` 与 `observedStateOn`，不得另写一份过滤逻辑；这样导出的就是界面上看到的。
- 解释方案：可见要素若有不止一个 `interpretation_id` 而未给 `--interpretation` ⇒ 停；给了就只导出该方案。现在只有一个方案，这一条是为「解释选择」那一步预留的。
- 代码版本：`git rev-parse HEAD` 与 `git status --porcelain`（`child_process`，内置模块）。取不到 git 信息 ⇒ 停，不回退成空值。工作区不干净 ⇒ 停；给了 `--allow-dirty` 才继续，并在清单里写 `dirty: true` 和变动文件列表。

## 4. 导出包内容（`--out` 目录下三个文件）

1. `features.geojson`：可见要素，**原样复制**（几何与属性一字不改），`meta` 也原样复制。必须能用 `validate_research.js` 以原来源文件通过。
2. `sources.json`：只含导出要素的 claims 引用到的来源，原样复制。
3. `manifest.json`，严格键：
   - `export_schema`：`sam-evidence-export/0.1`
   - `code`：`{git_head, dirty, dirty_files, exporter_sha256, contract_sha256, layer_core_sha256}`
   - `state`：`{year, date, interpretation_id}`（`date` 未给为 null）
   - `dataset`：`{path, sha256, dataset_id, dataset_revision, schema_version, stage, synthetic, validation_warnings}`
   - `provenance`：`{path, sha256, gap_summary}`（`gap_summary` 照 P1-11 校验器的逐环统计）
   - `features[]`：每个导出要素一条 `{id, feature_type, segment_id, interpretation_id, display_state, valid, observed, dating_uncertainty, spatial_error, evidence_mode, review_state, license_status}`，值从数据原样取，`display_state` 来自 `observedStateOn`
   - `superseded_legacy_ids`：`computeSuppressed` 的结果
   - `license`：四层（档案记录、原图文件、衍生几何、控制点坐标）各自现状，取自出处清单；`redistribution`：任何一层不是 cleared、或数据集为 draft、或 synthetic 为 true ⇒ `not_cleared`，否则 `cleared`
   - `notice`：`redistribution` 为 `not_cleared` 时固定写「研究草稿，许可未清，不得转载或公开」，否则 null
- 不写导出时间：同一状态、同一提交号导出两次必须字节相同；时间由 `git_head` 对应的提交给出。要记导出日期的，写在使用方自己的引用里。
- 不附任何页图、裁图或截图（第三方原图，AGENTS §7）。

## 5. 哪些步骤不看原图
全部不看 B 图原图，也不需要浏览器，云端可以做完。唯一的外部前置是 P1-11 的出处清单；清单里 11e（档号、日期）还没结论时，导出照样能跑，只是 `gap_summary` 会显示缺口，`redistribution` 维持 `not_cleared`。

## 6. 示例导出
用 v3 实数据与 P1-11 的清单，导出三个状态放进 `docs/sam/audit/P1-12_sample/`：`year=1938 date=1938-06-14`、`year=1938 date=1938-06-26`、`year=1938` 不带日期。每个状态一个子目录。这些只是我们自己数据的子集与清单，不含第三方图像，可以进仓库。

## 7. 必测项（`node:assert`，每条都要能失败）
1. **与界面一致**：对 v3 实数据，`year` 取 1937、1938、1939，`date` 取 null、06-09、06-10、06-13、06-14、06-25、06-26、06-28、07-08、07-09，导出的要素 id 集合与 `computeVisible` 的结果逐一相同；1937、1939 为空集。
2. `display_state`：用 `demo_v04` 在 06-26 导出，`some_day_within`、`unspecified` 两个要素为 `possible`，其余为 `observed`；不带日期全为 `unfiltered`。
3. 导出的 `features.geojson` 用 `validate_research.js` 以原来源文件跑，0 错误；要素属性与原数据逐字段相同。
4. `sources.json` 恰为被引用来源的集合，不多不少。
5. 数据集校验有错误 ⇒ 停；出处清单 sha256 不符 ⇒ 停；`--out` 已存在 ⇒ 停；未知参数、缺参 ⇒ 非零退出。
6. 工作区有未提交改动且未给 `--allow-dirty` ⇒ 停；给了 ⇒ `dirty: true` 且列出文件（测试在临时 git 仓库里做，不碰真实仓库）。
7. 两个 `interpretation_id` 的合成数据：不给 `--interpretation` ⇒ 停；给了 ⇒ 只出该方案。
8. `redistribution`：全 cleared、release、非 synthetic 的合成数据为 `cleared`，`notice` 为 null；任一层 unknown ⇒ `not_cleared` 且 `notice` 为固定句。
9. 同一输入导出两次，三个文件逐字节相同。
10. 变异自检：把可见集合改成自写的「`date_from <= date`」过滤（不调用核心函数），确认第 1 或第 2 条失败；贴命令与输出，再恢复。

## 8. 门槛（P1 通过所需）
- 第 7 节全部测试通过，`node scripts/validate_atlas.js` 仍 exit 0；
- `P1-12_sample/` 三个状态的导出在仓库里，`manifest.json` 里代码版本、数据 revision、来源、四层许可、每要素时间精度齐全；
- 示例导出的 `redistribution` 为 `not_cleared`（现状如此），`notice` 正确出现；
- 一个不知道背景的人，只看 `manifest.json` 与出处清单，能找出某个要素来自哪份档案哪一页、谁读的、怎么配准的、能不能转载（主会话或验收线程按此抽查两个要素）。

## 9. 推翻条件
- 任何测试状态下导出集合与 `computeVisible` 不一致 ⇒ 停：导出的东西不是看到的东西，先查原因。
- 在 Sam 的本机上取不到可靠的 git 提交号（例如从非 git 副本运行） ⇒ 停，不改成写资源哈希或空值，回来重定方案。
- P1-11 的出处清单格式在执行中有改动 ⇒ 本单 §4 的 `provenance` 段同步改，不另起格式。

## 10. 待 Sam 定

| # | 事项 | 起草方建议 |
|---|---|---|
| D-E1 | P1 的导出用命令行（本单）还是浏览器按钮 | 命令行：能拿到真实提交号、能测、云端能做完；按钮放 P1-S，到时调用同一导出逻辑 |
| D-E2 | 工作区有未提交改动时 | 默认拒绝，`--allow-dirty` 才放行并记下变动文件：否则清单里的提交号说不清导出的是哪份代码 |

## 11. 报告
`docs/sam/audit/P1-12_REPORT.md`：AGENTS 三段式；贴全部测试与 `validate_atlas.js` 的实跑输出；示例导出的 `manifest.json` 摘要；回答「单里给出的数与你实测有出入吗」。完工标记：最后一行 `P1-12 DONE` 或 `P1-12 BLOCKED`。
