# P1-12 报告｜P1 闭环「导出」：命令行证据导出

- 任务单：[`docs/sam/tasks/P1-12_evidence_export_TASK.md`](../tasks/P1-12_evidence_export_TASK.md)（抬头已记 Sam 2026-12-28 对 D-E1、D-E2 的裁定）
- 执行：频道执行线程，2026-12-28；基线 main `e9145ff`（P1-11 云端部分已合入）；分支 `claude/project-thread-cui0g0`
- 提交：`de094a0`（导出器、测试、变异脚本、任务单抬头）→ `7717ea2`（示例导出，在 `de094a0` 的干净工作区生成）→ 本报告与 ROADMAP 的提交
- 状态：待验收；未合入 main

## 1. 交付物清单

| 路径 | 内容 |
|---|---|
| `scripts/sam/export_evidence.js` | 导出器。可见集合直接调用 `computeVisible`，`display_state` 调用 `observedStateOn`，被替代旧条目调用 `computeSuppressed`（都来自 `js/sam/research_layer_core.js`，不另写过滤）；数据集用 `validateDataset`、出处清单用 `check_provenance.js` 的 `validate` 核对，任一有错即停 |
| `scripts/sam/export_evidence.test.js` | 11 项必测（单 §7 的 1–9 加两项），全部在临时克隆的仓库里跑，不写真实工作区 |
| `docs/sam/audit/P1-12_mutants.js` | 变异自检：14 个变异体，各自必须让测试失败；每个变异体之后逐字节还原导出器 |
| `docs/sam/audit/P1-12_sample/` | v3 实数据三个状态的导出：`1938-06-14/`、`1938-06-26/`、`1938-nodate/`，每个目录 4 个文件 |
| `docs/sam/audit/P1-12_REPORT.md` | 本报告 |
| `docs/sam/tasks/P1-12_evidence_export_TASK.md`、`docs/sam/ROADMAP.md` | 记裁定与执行状态；第 6 项导出一栏改为待验收，§1 加一行，§8 加一行 |

命令行：

```
node scripts/sam/export_evidence.js --data <dataset> --sources <sources> --legacy-inventory <inventory> \
  --provenance <provenance> --year <整数年> [--date YYYY-MM-DD] [--interpretation <id>] --out <新目录> [--allow-dirty]
```

导出包四个文件：`features.geojson`（可见要素与 `meta`，原样）、`sources.json`（只含被引用的来源，原样）、`provenance.json`（出处清单逐字节复制）、`manifest.json`。

`manifest.json` 的键：`export_schema`、`code`（`git_head`、`dirty`、`dirty_files`、导出器／契约／图层核心／旧条目指纹／出处校验器五个文件的 sha256）、`state`（`year`、`date`、`interpretation_id`、`interpretation_source`）、`dataset`（路径、sha256、id、revision、契约版本、stage、synthetic、校验告警原文）、`sources_file`、`legacy_inventory`、`provenance`（路径、sha256、校验结论、逐环 `gap_summary`、`unverified` 未核清单、被引来源的档案／档号／文件日期／url 四项原状）、`features[]`（每要素的时间精度、空间误差、证据方式、审核状态、许可、显示状态）、`superseded_legacy_ids`、`license`（四层各自现状与判定）、`redistribution`、`redistribution_reasons`、`notice`。不写导出时间。

## 2. 验证结果（逐项）

除注明外，测试在 `7717ea2` 的检出（`git worktree`，路径 `/tmp/wt-de094a0`）上跑；导出器测试与变异在主工作区跑。

### 2.1 本单测试

```
$ node scripts/sam/export_evidence.test.js
ok 1 exported ids equal computeVisible for 30 year/date states (9 non-empty; 1937, 1939 empty)
ok 2 display_state: some_day_within and unspecified possible on 06-26, the rest observed; no date gives unfiltered
ok 3 features.geojson validates with the original and the exported sources file (0 errors) and equals the data per feature; manifest time fields equal the data
ok 4 sources.json holds exactly the 2 cited sources of 3
ok 5 refuses invalid dataset, provenance sha256 mismatch, existing --out, input outside the repository; 7 argument errors exit 2
ok 6 dirty tree refused, --allow-dirty records dirty: true and the files (tracked edit and untracked inputs); clean run records HEAD; no git refused
ok 7 two interpretation_id values: refused without --interpretation, exports only the chosen one, unknown id refused
ok 8 redistribution cleared with notice null only when all cleared; a not_investigated layer, free-text licence, draft or synthetic give not_cleared with the fixed notice
ok 9 two exports of the same state are byte-identical (4 files); provenance.json is the manifest byte for byte
ok 10 real export keeps archive_ref not_investigated and document_date conflict (two candidates), lists them as unverified, redistribution not_cleared
ok 11 superseded_legacy_ids: listed (sorted) when the superseding feature is exported, empty when it is not visible
export_evidence.test.js: 11 cases passed
```

对照单 §7：1 与界面一致（3 年 × 10 个日期含不带日期，共 30 个状态）；2 `display_state`；3 用原来源文件与导出的 `sources.json` 各跑一次 `validate_research.js`，均 0 错误，属性与几何逐要素 `deepEqual`；4 来源恰为引用集合；5 数据集有错、出处清单 sha256 不符、`--out` 已存在、未知参数、缺参、重复参、坏年份、坏日期、缺值都停（参数类 exit 2，其余 exit 1），另加「输入在仓库外」；6 dirty 拒绝与 `--allow-dirty`（临时仓库里改已跟踪文件，另测未跟踪的输入文件），另加「不在 git 工作树里」；7 两个解释方案；8 `redistribution`，另加「许可为自由文字」与「draft／synthetic」；9 两次导出四个文件逐字节相同。第 10 项本单另加：真实数据里待核的档号与送付状日期原样带出。第 11 项是变异首轮漏网后补的（见 2.3）。

### 2.2 示例导出与同环境逐字节重导

示例导出在 `de094a0`、工作区干净时生成（三条命令都输出 `git HEAD de094a0… dirty_files=0`，`EXPORT OK features=7／12／15 redistribution=not_cleared dirty=false`）。之后在另一个检出目录（`git worktree add --detach /tmp/wt-de094a0 de094a0`，绝对路径与主工作区不同）重导同样三个状态，12 个文件 sha256 与仓库里的示例逐个相同：

```
fa90c00028966d8ceb205e2e0b2eecae821c3a94091bdc0ee87882836bd3c8cf  1938-06-14/features.geojson
9f1046af3e1ad0fb10772fb8ef04d9137f7c7ff0099741803a605f1e8636343f  1938-06-14/manifest.json
83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa  1938-06-14/provenance.json
ebdd7f2be8908dc024a64ba50b5552c232a29138a480d6807e32aeac5eb0a4e9  1938-06-14/sources.json
865ec6eb99479c811e28a87beeec6af8d6c090ef3288dc80547ed74b29da9cde  1938-06-26/features.geojson
15466234731770f366c268a0d3c5f2c8a298e9281f2f31b31ac5bfb121de463b  1938-06-26/manifest.json
83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa  1938-06-26/provenance.json
ebdd7f2be8908dc024a64ba50b5552c232a29138a480d6807e32aeac5eb0a4e9  1938-06-26/sources.json
3a76b592c2a53601928321f37e03756b089b9b2ded21676bb9fed71273f9ec97  1938-nodate/features.geojson
c32a203c63441df63c04d16969002711df4a734abc8b6b0fd7aa514d4685ad28  1938-nodate/manifest.json
83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa  1938-nodate/provenance.json
ebdd7f2be8908dc024a64ba50b5552c232a29138a480d6807e32aeac5eb0a4e9  1938-nodate/sources.json
diff → ALL 12 FILES IDENTICAL
```

旁证：不带日期的导出含全部 15 个要素，其 `features.geojson` 的 sha256 与原数据文件 `3a76b592…` 相同，说明「原样复制」连排版都没变。

注意：示例的 `git_head` 是 `de094a0`，不是分支最新提交。要逐字节复现，请先检出 `de094a0`；在后来的提交上重导只有 `manifest.json` 的 `git_head` 不同。逐字节比对只在同一环境内做；v3 生成器的跨机器浮点差（P1-10 报告 §2.6，留给 P1-9b）与本单无关，本单不重算任何坐标。

示例 `manifest.json` 摘要（`1938-06-14`）：`git_head` `de094a0b3e18507b7c1cc0c823266cf9bfd62f17`、`dirty` false；数据 `sam-huanghe1938-bmap-v3` `r1-2026-11-10`（0.3.0，draft，非合成，17 条 `W_LICENSE_UNKNOWN` 原样记入）；可见 7 个要素（前锋 0612、0613、0614，「14日夕」范围线两条，决口 0610、0611），都是 `observed`、`single_day`；被引来源 `src-jacar-d5-1939`、`src-wikidata`；四层许可：目录 present 但为自由文字 ⇒ not_cleared，页图 not_investigated，衍生几何 not_investigated（unknown），控制点坐标 CC0 ⇒ cleared；`redistribution` `not_cleared`，`notice`「研究草稿，许可未清，不得转载或公开」；`provenance.source_facts` 里档号 `C04121393700` 为 `not_investigated`，文件日期为 `conflict`，两候选 1939-07-07／昭和十四年十月七日均列出、不择一；`unverified` 共 21 条。`1938-06-26` 为 12 个要素，其中「25～28日」前锋（旧数据无 span，按四天区间读作 `unspecified`）为 `possible`，其余 `observed`；不带日期的 15 个要素全为 `unfiltered`。

### 2.3 变异自检

`node docs/sam/audit/P1-12_mutants.js`（主工作区；脚本临时改写 `scripts/sam/export_evidence.js`，每个变异体之后逐字节还原，结束时再核一次）。首轮 13/14：M14（`superseded_legacy_ids` 改成恒空）存活，因为没有测试数据有 `supersedes`。补测试第 11 项后单独复跑 M14：exit 1，在第 11 项失败。全量复跑结果：

```
CAUGHT M1 own date filter instead of computeVisible (task §7-10) (exit 1; last passing case ok 0; node:assert:150)
CAUGHT M2 display_state not from observedStateOn (exit 1; last passing case ok 1; node:assert:150)
CAUGHT M3 dirty tree not refused (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M4 untracked inputs not counted as dirty (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M5 several interpretations not refused (exit 1; last passing case ok 6; node:assert:150)
CAUGHT M6 any present licence layer counts as cleared (exit 1; last passing case ok 7; node:assert:150)
CAUGHT M7 provenance errors ignored (exit 1; last passing case ok 4; node:assert:150)
CAUGHT M8 dataset validation errors ignored (exit 1; last passing case ok 4; node:assert:150)
CAUGHT M9 existing --out not refused (exit 1; last passing case ok 4; node:assert:883)
CAUGHT M10 sources.json not limited to cited sources (exit 1; last passing case ok 3; node:assert:150)
CAUGHT M11 export time written into the manifest (exit 1; last passing case ok 8; node:internal/assert/utils:77)
CAUGHT M12 unverified provenance shown as present (exit 1; last passing case ok 9; node:assert:150)
CAUGHT M13 --allow-dirty export not marked dirty (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M14 suppressed legacy ids not from computeSuppressed (exit 1; last passing case ok 10; node:assert:150)
P1-12 mutants: 14/14 caught; exporter restored byte for byte
(exit 0)
```

M1 即单 §7 第 10 条：把可见集合换成自写的「`date_from <= date`」过滤、不调用核心函数，第 1 项立即失败（1937 年也导出了要素）。

### 2.4 其余测试、上游回归、出处校验

| 命令 | 结果 |
|---|---|
| `node scripts/sam/check_provenance.test.js` | exit 0，`64 cases passed` |
| `node scripts/sam/research_layer_core.test.js` | exit 0，末行 `PASS research-layer regressions: …` |
| `node scripts/sam/validate_research.test.js` | exit 0 |
| `node scripts/sam/georef_core.test.js` | exit 0，`11 required assertions groups passed` |
| `node scripts/sam/hydro_inventory.test.js` | exit 0，`14 required cases passed` |
| `python3 -B scripts/sam/bmap_georef_test.py`、`build_fronts_1938_bmap_v2_test.py`、`fosizhi_zip_inventory_test.py` | 均 exit 0，`OK` |
| `python3 -B scripts/sam/build_huanghe1938_bmap_v3_test.py` | exit 1，`FAILED (failures=1)`：`test_repeat_and_g6_t2_ignored` 逐字节比对差在浮点末位（`…277017` 对 `…277018`）。已知的跨机器问题，留给 P1-9b，与本单无关（本单未改数据与生成器） |
| `node scripts/validate_atlas.js` | exit 0，`✓ Jiangshan Atlas validation (full) passed in 13874.4 ms` |
| `node scripts/sam/check_provenance.js --provenance data/sam/huanghe1938/provenance_v3.json --data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson` | exit 0，`PROVENANCE OK` |
| 三份示例 `features.geojson` 用原来源文件跑 `validate_research.js` | 均 exit 0、0 错误；告警 9／14／17 条，全是 `W_LICENSE_UNKNOWN`，与导出要素数对应 |

### 2.5 dirty 拒绝与 `--allow-dirty`（真实数据实跑）

在 `de094a0` 的检出里给 `js/sam/research_layer_core.js` 末尾加一行注释：

```
export_evidence: git HEAD de094a0b3e18507b7c1cc0c823266cf9bfd62f17 dirty_files=1
export_evidence: work tree is dirty (1 file(s)); commit first or pass --allow-dirty
DIRTY  M js/sam/research_layer_core.js
EXPORT REFUSED          （exit 1，--out 目录未创建）

加 --allow-dirty：EXPORT OK features=7 redistribution=not_cleared dirty=true
manifest.code = {"git_head":"de094a0…","dirty":true,"dirty_files":[" M js/sam/research_layer_core.js"],"layer_core_sha256":"59d347f8…"}
```

`layer_core_sha256` 记的是改过的文件，和干净导出的 `f11c34b7…` 不同，所以 dirty 导出也能看出用的是哪份代码。之后已还原。开发中导出器本身尚未提交时，也被识别为 `?? scripts/sam/export_evidence.js` 而拒绝。

### 2.6 抽查：只看导出包能否回溯（单 §8 第 4 条）

以 `1938-06-14/` 包为例，`manifest.json` 给出要素 id，`provenance.json` 按 id 查到出处链（下面是 `research_layer_core.js` 的 `provenanceSummary` 对包内清单的输出，点选查看用的也是它）：

- `hh1938-v3-front-0612`：档案 JACAR，档号 C04121393700［not_investigated］，文件日期冲突不择一；页 D5-p06（页图不在仓库，sha256 `9a685e85…` 已记，位置写明为 Sam 本机 `docs/sam/files/pages/D5/`）；页内 2 处像素位置；读数 3 份（模型按文档推定）；裁定 P0b-8 §3、P1-5 §2/§3/§8 R2-1～R2-3；配准 `bmap-r2-dedup` poly2、留一最大 8215.54 m、控制点 26 个；生成 `build_huanghe1938_bmap_v3.py @43a336f`；许可四层如上，不能转载。
- `hh1938-v3-extent-0614-hypothesis`：同一档案；页 D5-p06、D5-p08；页内 3 处；读数 9 份；裁定 P0b-8 §3、P1-5 §2、P1-8 §1.2；其余同上。

请验收线程照此另抽两个要素复核。

## 3. 规格偏差

1. **导出包是四个文件，不是三个**：多了 `provenance.json`，为出处清单的逐字节副本。理由：单 §0 要求「出处链原样随包」，§8 要求只看清单与出处清单就能回溯；随包后不必回到仓库，sha256 也可直接核对。代价是示例三份各 183 KB（见 D-E5）。
2. **`manifest.json` 增补的键**：`state.interpretation_source`；`sources_file`、`legacy_inventory`（单里没有记这两个输入的路径与 sha256）；`code` 多记 `legacy_fingerprint_sha256`、`provenance_checker_sha256`；`provenance` 多 `check`、`unverified`、`source_facts`（协调方要求待核的档号、日期原样标出）；每要素多 `observed_effective_span`（v3 是 0.3.0 数据，没有 `span` 字段，记下界面实际按什么读）；`redistribution_reasons`。单里列的键一个没少。
3. **四层许可怎样算「cleared」**：单里写「任何一层不是 cleared」，但出处清单 0.1 的许可值是自由文字，没有 cleared 枚举。现做法：该层状态为 present，且值恰为 `cleared`、`CC0`、`public_domain` 之一，才算 cleared；其他一律 not_cleared。此外数据集 draft、synthetic、导出要素 `license_status` 非 cleared、被引来源非 cleared 或合成，也都使 `redistribution` 为 not_cleared，原因逐条写进 `redistribution_reasons`。见 D-E3。
4. **dirty 的定义**：已跟踪文件在索引或工作区有改动；另外五个代码文件和四个输入文件必须已被 git 跟踪，未跟踪的记为 `?? 路径`。与本次导出无关的未跟踪文件（例如先前导出的目录）不算 dirty，否则在仓库里连续生成示例会互相挡住。用 `git update-index --assume-unchanged`／`--skip-worktree` 刻意藏起的改动查不出来，记作残余风险。
5. **git 从哪里读**：仓库根取导出器所在的 git 工作树；四个输入必须在这个仓库里，否则停（否则 `git_head` 说明不了数据版本）。
6. **退出码**：参数与读文件类错误 exit 2，其余拒绝（校验失败、dirty、解释方案、`--out` 已存在等）exit 1。单里只要求非零。
7. **空导出允许**：1937、1939 导出得到空集合，正常写包（单 §7 第 1 条要求它们为空集）。`--date` 的年份不要求与 `--year` 一致，与浏览器的两个参数相同。
8. **白名单增补**：`docs/sam/audit/P1-12_mutants.js`（变异脚本）；任务单抬头与 ROADMAP 按协调方指示改。已在任务单 §2 记明。
9. **分支名**：用了本会话环境指定的 `claude/project-thread-cui0g0`，没有按协调方建议起 `sam/p1-12-export-…`。见 D-E6。

**单里给出的数与实测有出入吗？** 有一处：单的基线写 main `2c93887`，实际开工时 main 已是 `e9145ff`（P1-11 合入后），按后者执行。其余单里的数都对得上：30 个状态里 1937、1939 为空；demo_v04 在 06-26 正好是 some_day_within 与 unspecified 两个 `possible`；示例 `redistribution` 为 `not_cleared`。另记一条实测现象（不是偏差）：06-14 的导出里 0612、0613 两条前锋仍为 `observed`，即界面上旧日前锋过了日期继续实线显示；这是 P1-10 验收里已提给「解释选择」的问题，导出如实照搬界面。

## 4. 待 Sam 定（都已按建议先做）

**Sam 2026-12-28「都照建议」：下表四项全部按建议定案**，已记入任务单抬头，现行实现无需改动。

| # | 事项 | 建议（已照做） |
|---|---|---|
| D-E3 | 许可层怎样算 cleared | 先用固定词表（`cleared`、`CC0`、`public_domain`），其余一律不算；下次改出处清单格式（0.2）时给每层加一个机读字段，例如 `redistribution: cleared｜not_cleared｜unknown`，导出改读该字段 |
| D-E4 | P1-11 留下的「出处状态从未核改成已核没有机制拦截」 | 不放进导出器。导出器只如实列出未核项（`unverified`、`source_facts`），没提交的改动会因 dirty 被拒；对已提交的改动，另开一张「发布前检查」小单：与上次验收的出处清单比对，凡由未核变为 present 的项，必须附上同一次提交里新加入的证据，否则拒绝发布 |
| D-E5 | 导出包是否随附整份出处清单 | 随附（逐字节副本），包可以独立核对；示例三份共约 550 KB，可接受 |
| D-E6 | 分支名 | 照用 `claude/project-thread-cui0g0`，验收线程直接从这个分支验收与合入，不必改名 |

## 5. 建议区（单外，未做）

- 浏览器端导出（P1-S）调用同一 `assemble` 逻辑时，`git_head` 拿不到，建议届时写资源 sha256 并在清单里标明「非 git 版本」，不要填空值冒充。
- v4（P1-9b）数据出来后，示例导出要重做一份；导出器不用改。

## 6. 返工 R-1（验收 B，2026-12-28；验收记录在分支 `claude/project-thread-xmveex` `d7fdc30` 的 `docs/sam/audit/P1-12_acceptance.md`）

只补测试，导出器与示例未改（`scripts/sam/export_evidence.js` 与 `docs/sam/audit/P1-12_sample/` 与 `de094a0`／`7717ea2` 逐字节相同）。`export_evidence.test.js` 增至 14 项：

- 第 12 项：清单里数据、来源、旧条目清单、出处清单四个路径与 sha256 等于实际文件；`dataset_id`、`dataset_revision`、`schema_version`、`stage`、`synthetic` 等于数据 `meta`。真实数据、demo_v04、合成 release 三份各核一次。
- 第 13 项：两份合成 draft 数据，一份被引来源 `license_status` 为 unknown，一份某要素为 restricted，分别检查 `redistribution_reasons` 里写出了对应那一条原因。
- 第 14 项（另加）：出处清单的 `dataset.path` 只写到 `syn/rooted.geojson`、其余链接都不指向仓库文件时，校验器把根目录算成 `…/data`，导出器拒绝。原来的测试抓不到这条（验收方 A15）。

```
$ node scripts/sam/export_evidence.test.js
…（1–11 同前）
ok 12 manifest sha256 of dataset, sources, legacy inventory and provenance equal the files; dataset id, revision, schema version, stage, synthetic equal meta (real, demo, release)
ok 13 redistribution_reasons names an uncleared cited source and an uncleared feature licence
ok 14 a provenance manifest whose dataset.path resolves to a sub-directory root is refused
export_evidence.test.js: 14 cases passed
```

验收方变异脚本（取自 `d7fdc30`，`node docs/sam/audit/P1-12_acceptance_mutants.js <仓库根>`）：

```
CAUGHT A1 notice dropped (after ok 7)
CAUGHT A2 notice text changed (after ok 7)
CAUGHT A3 manifest provenance sha256 wrong (after ok 11)
CAUGHT A4 manifest dataset sha256 wrong (after ok 11)
CAUGHT A5 provenance.json re-serialized not byte copy (after ok 8)
CAUGHT A6 conflict candidates dropped (after ok 9)
CAUGHT A7 unverified list emptied (after ok 9)
CAUGHT A8 draft stage ignored for redistribution (after ok 7)
CAUGHT A9 cited source licence ignored (after ok 12)
CAUGHT A10 feature license_status ignored (after ok 12)
CAUGHT A11 validation warnings dropped (after ok 9)
CAUGHT A12 spatial_error dropped from manifest features (after ok 2)
CAUGHT A13 dating_uncertainty dropped (after ok 2)
CAUGHT A14 --interpretation filter not applied (after ok 6)
CAUGHT A15 provenance path not tied to repo root (after ok 13)
CAUGHT A16 code sha of exporter not recorded (after ok 9)
CAUGHT A17 dataset revision missing (after ok 11)
CAUGHT A18 legacy inventory sha missing (after ok 11)
SURVIVED A19 claim source unknown not refused
CAUGHT A20 input outside repo allowed (after ok 4)
19/20; restored=true
```

A19（被引来源不在来源文件里时不拒绝）存活，属于到不了的分支：`validateDataset` 对未知 `source_id` 先报 `E_SOURCE_REF`（`research_contract.js` 第 202 行），导出器在那一步就停，走不到这条防御判断。保留这条判断，不为它造测试。

执行方变异脚本已并入 A3、A4、A9、A10、A17、A18（M15–M20），另加 M21（=A15）：

```
CAUGHT M1 own date filter instead of computeVisible (task §7-10) (exit 1; last passing case ok 0; node:assert:150)
CAUGHT M2 display_state not from observedStateOn (exit 1; last passing case ok 1; node:assert:150)
CAUGHT M3 dirty tree not refused (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M4 untracked inputs not counted as dirty (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M5 several interpretations not refused (exit 1; last passing case ok 6; node:assert:150)
CAUGHT M6 any present licence layer counts as cleared (exit 1; last passing case ok 7; node:assert:150)
CAUGHT M7 provenance errors ignored (exit 1; last passing case ok 4; node:assert:150)
CAUGHT M8 dataset validation errors ignored (exit 1; last passing case ok 4; node:assert:150)
CAUGHT M9 existing --out not refused (exit 1; last passing case ok 4; node:assert:883)
CAUGHT M10 sources.json not limited to cited sources (exit 1; last passing case ok 3; node:assert:150)
CAUGHT M11 export time written into the manifest (exit 1; last passing case ok 8; node:internal/assert/utils:77)
CAUGHT M12 unverified provenance shown as present (exit 1; last passing case ok 9; node:assert:150)
CAUGHT M13 --allow-dirty export not marked dirty (exit 1; last passing case ok 5; node:assert:150)
CAUGHT M14 suppressed legacy ids not from computeSuppressed (exit 1; last passing case ok 10; node:assert:150)
CAUGHT M15 (A3) manifest provenance sha256 wrong (exit 1; last passing case ok 11; node:assert:150)
CAUGHT M16 (A4) manifest dataset sha256 wrong (exit 1; last passing case ok 11; node:assert:150)
CAUGHT M17 (A9) cited source licence ignored (exit 1; last passing case ok 12; node:internal/assert/utils:77)
CAUGHT M18 (A10) feature license_status ignored (exit 1; last passing case ok 12; node:internal/assert/utils:77)
CAUGHT M19 (A17) dataset revision missing (exit 1; last passing case ok 11; node:assert:150)
CAUGHT M20 (A18) legacy inventory sha256 missing (exit 1; last passing case ok 11; node:assert:150)
CAUGHT M21 provenance root not tied to the repository (exit 1; last passing case ok 13; node:assert:150)
P1-12 mutants: 21/21 caught; exporter restored byte for byte
(exit 0)
```

P1-12 DONE
