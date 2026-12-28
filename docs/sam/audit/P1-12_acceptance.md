# P1-12 验收记录｜命令行证据导出

- 验收对象：分支 `claude/project-thread-cui0g0` @ `a6a820e`（基于 main `e9145ff`）。原定对象 `ad4c737`；`ad4c737..a6a820e` 经核只改三份文档的文字（任务单抬头一行、报告 §4 开头一行、ROADMAP §1 的 P1-12 行），代码与示例未动。
- 验收方：频道验收线程，2026-12-28。不改执行方代码；本记录与验收变异脚本 `docs/sam/audit/P1-12_acceptance_mutants.js` 在验收分支 `claude/project-thread-xmveex`。未合入 main，未对 upstream 开 PR。
- Sam 已定的裁定（按此验收）：D-E1 先做命令行（浏览器端、视口、恢复留给 P1-S）；D-E2 dirty 拒绝＋`--allow-dirty`；D-E3 许可层只认 present 且值恰为 `cleared`／`CC0`／`public_domain`，出处清单 0.2 再加机读字段；D-E4「未核→已核」拦截不进导出器，另开发布前检查单；D-E5 整份出处清单随包；D-E6 沿用分支名。

## 1. 判定

**B（小返工）。** 导出器本身的行为全部对：可见集合、显示状态、来源裁剪、dirty 拒绝、待核原样带出、转载判定、逐字节复现，我都独立复核过，没有发现错误输出。退回的只有一件：清单里路线图明文要求的几项（数据 revision、输入文件哈希）和两条转载原因没有测试守着，我写的变异体把它们改坏后 11 项测试仍全过（§4）。补测试不动导出逻辑，示例导出也不用重做。

## 2. 重跑结果（a6a820e，Node v22.24.0）

| 命令 | 结果 |
|---|---|
| `node scripts/sam/export_evidence.test.js` | exit 0，11 项全过 |
| `node docs/sam/audit/P1-12_mutants.js`（执行方的 14 个） | 14/14 抓到，导出器逐字节还原 |
| `check_provenance.test.js`／`research_layer_core.test.js`／`validate_research.test.js`／`georef_core.test.js`／`hydro_inventory.test.js` | 均 exit 0（64 项；PASS；PASS；11 组；14 项） |
| `bmap_georef_test.py`／`build_fronts_1938_bmap_v2_test.py`／`fosizhi_zip_inventory_test.py` | 均 OK |
| `build_huanghe1938_bmap_v3_test.py` | exit 1，`FAILED (failures=1)`：已知的跨机器浮点末位问题，交 P1-9b，不计入本单 |
| `node scripts/validate_atlas.js` | exit 0 |
| `check_provenance.js --provenance …provenance_v3.json --data …bmap_v3.geojson` | `PROVENANCE OK`（not_investigated 20，conflict 1） |

## 3. 独立重导与 dirty 实测

**重导。** 在另一份克隆（`/tmp/acc-clean`，路径与执行方不同、机器也不同）检出 `de094a0`，工作区干净，按清单记录的四个输入路径重导 06-14、06-26、不带日期三个状态：12 个文件 sha256 与仓库示例逐个相同（跨机器也相同，因为导出不重算坐标）。在 `a6a820e` 上重导，四个文件里只有 `manifest.json` 的 `git_head` 一行不同，与报告所说一致。另核：三份示例清单里数据、来源、旧条目清单、出处清单四个 sha256 都等于仓库里对应文件的实际哈希，`provenance.json` 等于出处清单原件；`exporter_sha256` 等于 `de094a0` 的导出器。

**dirty。** 都在真实数据上跑：
- 改一个与导出无关的已跟踪文件（README）→ 拒绝，exit 1，`--out` 未创建。
- 只在索引里改数据文件、工作区还原（`MM`）→ 拒绝。偏保守，可以接受。
- 用一份未跟踪的出处清单副本作输入 → 拒绝，记 `?? 路径`；加 `--allow-dirty` → 放行，清单 `dirty: true`，`dirty_files` 记该文件，`notice` 照常。
- 改导出器本身＋`--allow-dirty` → 放行，`exporter_sha256` 记的是改过的文件。
- `--out` 设在仓库里连导两次 → 都不算 dirty，事后工作区干净。

另核：五个代码文件之间的 `require` 关系是闭合的（只引 node 内置模块与这五个文件），清单里五个哈希足以钉住执行的代码。

## 4. 验收方变异（20 个，抓到 12 个）

脚本：`node docs/sam/audit/P1-12_acceptance_mutants.js <仓库根>`，每次改导出器一处、跑 11 项测试、逐字节还原。

抓到：A1 去掉声明、A2 改声明文字、A5 出处清单改为重新序列化、A6 丢掉冲突的两个候选、A7 清空未核清单、A8 忽略 draft、A11 丢掉校验告警、A12 丢掉空间误差、A13 丢掉时间不确定、A14 `--interpretation` 不过滤、A16 不记导出器哈希、A20 放行仓库外输入。

漏网（11 项测试仍全过）：

| # | 变异 | 判断 |
|---|---|---|
| A3 | 清单里出处清单的 sha256 写错 | **测试缺口**：随包核对就靠这个哈希 |
| A4 | 清单里数据集的 sha256 写成来源文件的哈希 | **测试缺口** |
| A17 | 清单不写 `dataset_revision` | **测试缺口**：路线图第 6 项验收原文要求「数据 revision」 |
| A18 | 清单不写旧条目清单的 sha256 | **测试缺口**（较轻） |
| A9 | 被引来源未清不写进转载原因 | 缺口：`redistribution` 仍为 not_cleared（别的原因兜住），但原因清单少一条 |
| A10 | 要素 `license_status` 未清不写进转载原因 | 同上 |
| A15 | 不核出处清单推出的仓库根 | 冗余防线：输入已限定在仓库内，可不补 |
| A19 | 引用未知来源不拒绝 | 等价变异：`validateDataset` 先报 `E_SOURCE_REF` 并拒绝，可不补 |

## 5. 原图、待核状态、白名单

- **原图。** 分支相对 `e9145ff` 的改动里没有任何图像、PDF、压缩包；`docs/sam/files/` 下没有被跟踪的文件；示例包里没有内嵌图像。出处清单只记页图的 sha256 与「页图不在仓库」，符合 AGENTS.md「本仓库是公开的……原图不进 git」。
- **待核状态。** 三份示例里档号 C04121393700 都是 `not_investigated`，送付状日期都是 `conflict` 并列出 1939-07-07 与昭和十四年十月七日两个候选、不择一；`unverified` 21 条；`redistribution` 都是 `not_cleared`，六条原因逐条写明，`notice` 为固定声明。没有把待核写成已核。按报告 §2.6 的要求我另抽了两个要素复核，只用包内文件回溯（`provenanceSummary`）：06-26 包的「25～28日」前锋（`possible`，按区间读作 `unspecified`，裁定链含 P1-10 D-a）与决口 0610（`observed`，单日），档案、页、页内位置、读数、配准、生成、许可各环都能从包里查到。
- **已提交的「未核→已核」。** 在临时分支把出处清单的档号状态改成 `present` 并提交：只改状态、删掉理由 → 出处校验报 `E_KEY_MISSING`，导出拒绝；只改状态、保留原来写着「未核」的理由与证据 → 校验通过，导出照常，清单把档号写成 `present`（未核清单降为 20 条），`redistribution` 仍为 not_cleared。按 D-E4 这属于发布前检查单的范围，不算本单问题；这个具体例子请写进那张单。
- **白名单与 AGENTS.md。** 改动的七类文件都在任务单 §2 白名单内，或作为增补记在任务单 §2 与报告 §3-8（变异脚本、任务单抬头、ROADMAP）。没有改白名单外文件，没有动数据与生成器。

## 6. 问题清单

阻塞（返工）：

- **R-1** 在 `export_evidence.test.js` 补断言：清单中数据、来源、旧条目清单、出处清单四个 sha256 等于输入文件的实际哈希；`dataset_id`、`dataset_revision`、`schema_version` 等于数据 `meta`；转载判定测试对「被引来源未清」「要素 `license_status` 未清」各有一例，且只看对应原因是否出现在 `redistribution_reasons` 里。补完后 A3、A4、A9、A10、A17、A18 应全部被抓到，可把这六个变异体并入执行方的 `P1-12_mutants.js`。导出器与示例不用改。

非阻塞：

- N-1 已提交的「未核→已核」可以通过（§5），出处校验也不查「状态 present 而理由仍写未核」。交发布前检查单（D-E4）。
- N-2 示例的 `git_head` 是 `de094a0`，不是分支末端；要逐字节复现须先检出 `de094a0`。报告已写明，合入后照此即可。
- N-3 只在索引里的改动也会被拒（`MM`），偏严，保留。`assume-unchanged`／`skip-worktree` 藏起的改动查不出，报告已列为残余风险。
- N-4 A15、A19 是冗余或等价变异，不必补。

## 7. 对四点的意见（Sam 已定，这里记验收方看法）

- **D-E3 许可固定词表。** 同意。自由文字一律不算 cleared 是正确的保守方向；现有数据里只有控制点坐标（CC0）算 cleared，与事实相符。出处清单 0.2 加机读字段后，导出改读该字段并保留词表作兼容即可。
- **D-E4 拦截另开单。** 同意。导出器只读一个提交里的状态，判断不了「这次改成已核有没有新证据」，那需要和上次验收的版本比对，放在发布前检查更合适。§5 的实测例子正是该单要拦的情形。
- **D-E5 整份出处清单随包。** 同意。包内 `provenance.json` 与清单哈希相符、逐字节等于原件，我只用包内文件就完成了两个要素的回溯；三份示例共约 800 KB（含要素文件），代价可接受。
- **D-E6 沿用分支名。** 同意，不影响合入；合入时用 `--no-ff` 并在合并信息里写明对应 P1-12 即可。

## 8. 合入理由

R-1 完成并复验后建议合入 main（`--no-ff`）：闭环「导出」一步的验收原文（代码 SHA、数据 revision、来源、许可、时间精度）在导出包里都有，且可在别的机器逐字节复现；dirty 与待核两项都是 fail-closed；示例导出明确标为 not_cleared 并附声明，公开仓库里放示例不构成转载。合入需等 Sam 同意。

## 9. 复验 R-1（2026-12-28，对象 `claude/project-thread-cui0g0` @ `58ebd63`）

**判定：通过，B 升为 A。** 建议在 Sam 同意后以 `--no-ff` 合入 main。

- **改动范围。** `a6a820e..58ebd63` 一个提交，只改三个文件：`scripts/sam/export_evidence.test.js`（+56 行，新增第 12–14 项）、`docs/sam/audit/P1-12_mutants.js`（+8 行，M15–M21）、`docs/sam/audit/P1-12_REPORT.md`（+73 行）。导出器 `scripts/sam/export_evidence.js` 与 `docs/sam/audit/P1-12_sample/` 的 diff 为空，示例导出不受影响，§3 的逐字节复现结论照旧成立。
- **新测试的内容。** 第 12 项在真实数据、演示数据、全清数据三种导出上核清单四个 sha256 等于输入文件的实际哈希，`dataset_id`、`dataset_revision`、`schema_version`、`stage`、`synthetic` 等于数据 `meta`；第 13 项各造一份「被引来源未清」「要素 `license_status` 未清」的数据，核对应原因出现在 `redistribution_reasons` 里。两项正好覆盖 R-1 所列。第 14 项是执行方另加的（见下）。
- **重跑。** `export_evidence.test.js` exit 0，14 项全过；其余回归测试、三项 Python 测试、`validate_atlas.js`、出处校验结果与 §2 相同（`build_huanghe1938_bmap_v3_test.py` 仍是已知的跨机器浮点失败，交 P1-9b）。
- **变异。** 执行方脚本 21/21 抓到（含并入的 A3、A4、A9、A10、A17、A18 与 M21）。验收方脚本 `P1-12_acceptance_mutants.js` 19/20：A3、A4、A9、A10、A15、A17、A18 均已抓到；只有 A19 存活。跑完后导出器逐字节还原，工作区干净。
- **A19 不补测试，可以接受。** 导出前先跑 `validateDataset`，它用的是同一份来源文件；`claims[].source_id` 若不是字符串会报类型错误，若是字符串但不在来源文件里会报 `E_SOURCE_REF`（`research_contract.js` 第 191、202 行），任一错误都使导出在 `assemble` 之前停下。所以 A19 改掉的那条判断在现有调用路径上走不到，存活是等价变异，不是测试缺口。保留这条判断作冗余防线即可。
- **更正 §4 与 §6 N-4。** 我当初把 A15 判为「冗余防线，可不补」，判断错了：执行方第 14 项给出了能走到的情形（出处清单的 `dataset.path` 写短、其余链接都不指向仓库文件时，校验器把仓库根算成 `…/data`），原测试抓不到，现在第 14 项抓到。N-4 只对 A19 成立。
- **仍然成立的非阻塞项。** N-1（已提交的「未核→已核」只要保留原理由就能通过，交发布前检查单）、N-2、N-3 不变。

合入理由同 §8，R-1 已经完成。合入要等 Sam 同意。
