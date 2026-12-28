# P1-13 报告｜发布前检查

- 任务单：[`docs/sam/tasks/P1-13_prepublish_check_TASK.md`](../tasks/P1-13_prepublish_check_TASK.md)
- 执行：频道执行线程，2026-12-28（Sam「做发布前检查」）；基线 main `1828136`（P1-12 已合入）；分支 `claude/project-thread-cui0g0`（P1-12 合入后按同名从 main 重开）
- 提交：`6e66098`（检查器、出处校验两条、测试、变异脚本）→ 本报告、任务单、ROADMAP 与一处测试修正的提交
- 状态：待验收；未合入 main

## 1. 交付物清单

| 路径 | 内容 |
|---|---|
| `scripts/sam/check_publish.js` | 发布前检查：包完整、非 dirty、在临时 worktree 用导出时那个提交的导出器重导并逐字节比对、用当前出处校验器复核、与基线比对每个状态改动、许可与控制点阻断。输出 `ERROR`／`BLOCK`／`NOTE` 行，末行 `PUBLISH OK` 或 `PUBLISH REFUSED errors=N blocks=M` |
| `scripts/sam/check_publish.test.js` | 7 项，全部在临时克隆的仓库里跑 |
| `scripts/sam/check_provenance.js`（改） | P1-11 遗留两项：`lastrevid` 必须为正整数；同一控制点集 3 点以上不符 ⇒ `E_GCP_MISMATCH_STOP` |
| `scripts/sam/check_provenance.test.js`（改） | 加 1 项（`lastrevid` 字符串、0、小数各失败；2 点诚实不符通过、3 点停） |
| `docs/sam/audit/P1-13_mutants.js` | 19 个变异体 |
| `docs/sam/tasks/P1-13_prepublish_check_TASK.md`、本报告、`docs/sam/ROADMAP.md` | 第 6 项导出一栏改为已合入 `1828136`，发布前检查记待验收；§8 加一行 |

## 2. 验证结果（逐项）

### 2.1 真实数据：P1-12 示例包按预期拒绝

```
$ node scripts/sam/check_publish.js --export docs/sam/audit/P1-12_sample/1938-06-14 --baseline e9145ff
check_publish: export commit de094a0b3e18507b7c1cc0c823266cf9bfd62f17; baseline e9145ff = e9145ffde99852ee9a311bcf7bdf7eddee0d8c1f (2026-12-28)
check_publish: re-export at de094a0 identical (4 files)
check_publish: provenance check errors=0 unverified=21
check_publish: provenance changes since baseline 0
BLOCK B_NOT_CLEARED /redistribution_reasons dataset stage is draft
BLOCK B_NOT_CLEARED /redistribution_reasons licence layer catalog is not cleared (status present)
BLOCK B_NOT_CLEARED /redistribution_reasons licence layer page_image is not cleared (status not_investigated)
BLOCK B_NOT_CLEARED /redistribution_reasons licence layer derived_geometry is not cleared (status not_investigated)
BLOCK B_NOT_CLEARED /redistribution_reasons license_status is not cleared for 7 exported feature(s): …
BLOCK B_NOT_CLEARED /redistribution_reasons cited source not cleared or synthetic: src-jacar-d5-1939
BLOCK B_UNVERIFIED /pages/D5-p05/render provenance status not_investigated
…（D5-p05～p12 的 render 与 same_file_check 共 16 条）
BLOCK B_UNVERIFIED /sources/src-jacar-d5-1939/archive_ref provenance status not_investigated
BLOCK B_UNVERIFIED /sources/src-jacar-d5-1939/document_date provenance status conflict
BLOCK B_UNVERIFIED /sources/src-jacar-d5-1939/license/derived_geometry provenance status not_investigated
BLOCK B_UNVERIFIED /sources/src-jacar-d5-1939/license/page_image provenance status not_investigated
BLOCK B_UNVERIFIED /sources/src-jacar-d5-1939/url provenance status not_investigated
PUBLISH REFUSED errors=0 blocks=27
exit 1
```

三份示例（06-14、06-26、不带日期）结果相同：exit 1，0 个 `ERROR`，27 个 `BLOCK`，只有「原件待核」（`B_UNVERIFIED` 21 条，含 JACAR 档号与送付状日期）与「转载未获许可」（`B_NOT_CLEARED` 6 条）。这是预期结果。临时 worktree 每次用完即删（`git worktree list` 前后相同，测试第 1 项断言）。

### 2.2 测试

| 命令 | 结果 |
|---|---|
| `node scripts/sam/check_publish.test.js` | exit 0，`check_publish.test.js: 7 cases passed` |
| `node scripts/sam/check_provenance.test.js` | exit 0，`check_provenance.test.js: 65 cases passed`（64 → 65） |
| `node scripts/sam/export_evidence.test.js` | exit 0，`export_evidence.test.js: 14 cases passed` |
| `node scripts/sam/research_layer_core.test.js`、`validate_research.test.js`、`georef_core.test.js`、`hydro_inventory.test.js` | 均 exit 0，末行照旧 |
| `python3 -B scripts/sam/bmap_georef_test.py`、`build_fronts_1938_bmap_v2_test.py`、`fosizhi_zip_inventory_test.py` | 均 exit 0，`OK` |
| `python3 -B scripts/sam/build_huanghe1938_bmap_v3_test.py` | exit 1，`FAILED (failures=1)`：已知的跨机器浮点末位问题，留给 P1-9b，本单未碰 |

测试修正：`6e66098` 上的 `check_publish.test.js` 第 4 项用「根提交」当缺清单的基线，在从 worktree 克隆出的浅仓库里找不到根提交而失败；改用「夹具提交的父提交」（同样没有该清单、一定是祖先），在主工作区与 worktree 克隆里都通过。检查器本身未改。

`check_publish.test.js` 七项：1 干净、已清、全部已核的合成包 `PUBLISH OK`；2 待核档号与日期冲突只阻断、不报错；3 与基线比对：沿用旧理由、没有新证据、新证据网址早于基线、冲突取候选外的值、「未核→已知不存在」沿用旧理由、present 值变了证据没变、「不在仓库」的文件换成别的文件，各自报错，诚实的改动通过并以 `NOTE CHANGED` 列出，另核缺口重新排序不被当成改动；4 多文件、少文件、改清单、改要素、改出处、提交不存在、dirty 导出、基线不在祖先线上或基线里没有该清单，都拒绝；5 参数错误 exit 2；6 真实示例包只有两类阻断，另在真实清单上造 2 个诚实的控制点不符：各报一条 `B_GCP_MISMATCH`，且因取值变了证据没变各报一条 `E_SILENT_CHANGE`；7 用 P1-12 时期的校验器导出、`lastrevid` 写成字符串的包，重导一致，但当前校验器报 `E_RECHECK`。

### 2.3 变异自检

`node docs/sam/audit/P1-13_mutants.js`：

```
CAUGHT C1 status change keeping the old reason allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C2 flip to present without new evidence allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C3 new evidence url date not checked (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C4 conflict resolved outside the candidates allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C5 not_in_repo file replaced by another file allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C6 present value changed with the same evidence allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C7 re-export not compared (check_publish.test.js exit 1; last passing ok 3)
CAUGHT C8 provenance.json sha256 not compared (check_publish.test.js exit 1; last passing ok 3)
CAUGHT C9 dirty export allowed (check_publish.test.js exit 1; last passing ok 3)
CAUGHT C10 unverified provenance does not block (check_publish.test.js exit 1; last passing ok 1)
CAUGHT C11 uncleared licence does not block (check_publish.test.js exit 1; last passing ok 5)
CAUGHT C12 GCP mismatch does not block (check_publish.test.js exit 1; last passing ok 5)
CAUGHT C13 baseline need not be an ancestor (check_publish.test.js exit 1; last passing ok 3)
CAUGHT C14 package file set not checked (check_publish.test.js exit 1; last passing ok 3)
CAUGHT C15 current checker errors not reported (check_publish.test.js exit 1; last passing ok 6)
CAUGHT C16 gaps keyed by position, not by ring (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C17 lastrevid type not checked (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C18 three-mismatch stop not applied (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C19 stop already at two mismatches (check_provenance.test.js exit 1; last passing ok 61)
P1-13 mutants: 19/19 caught; files restored byte for byte
(exit 0)
```

### 2.4 其余门槛

| 命令 | 结果 |
|---|---|
| `node scripts/validate_atlas.js` | exit 0，`✓ Jiangshan Atlas validation (full) passed in 16990.0 ms` |
| `node scripts/sam/check_provenance.js --provenance data/sam/huanghe1938/provenance_v3.json --data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson` | exit 0，`PROVENANCE OK`（新增两条对真实数据无影响） |
| 三份示例包 `check_publish.js … --baseline e9145ff` | 均 exit 1，`PUBLISH REFUSED errors=0 blocks=27`（预期） |

数据、来源记录、契约、导出器、`index.html` 与 `validate_atlas.js` 对 main `1828136` 零改动。

## 3. 规格偏差

1. **检查对象是导出包，不是仓库里的出处清单本身**：协调方说「在发布／对外分享导出包之前跑」，所以输入是 P1-12 的包；包里的出处清单与导出提交上的文件一致由重导保证。
2. **重导而不是逐项比哈希**：用导出提交自己的导出器在临时 worktree 里重导一遍，四个文件逐字节比对。一条就覆盖清单里所有哈希、revision、要素与许可字段是否被改过。代价是每次检查要检出一个 worktree（约 1 秒），检查结束即删；`git worktree prune` 也跑一次。
3. **「核实证据」的最小必需项**：出处清单 0.1 的事实没有「核实人／核实日期」字段，加字段要改格式并动 P1-11 的校验器，本单没做。现在的规则是：由非 present 改成 present 时，必须删掉或改写旧理由，并在 `evidence` 里加一条基线时没有的新证据；新证据若是网址，`accessed` 不得早于基线提交日期（路径证据由出处校验器核文件与锚文字）。见 D-V1。
4. **P1-11 两个遗留项都纳入**，写在 `check_provenance.js` 而不是只写在发布检查里：它们是清单本身的结构规则，导出器也该在导出时就拦。`lastrevid` 现有 26 点全是整数，「3 点不符即停」现有 26 点全部一致，真实数据不受影响（`PROVENANCE OK`）。发布检查另外对 1–2 点的不符也阻断（`B_GCP_MISMATCH`），见 D-V3。
5. **校验器以本仓库当前版本复核**，不是导出时那个版本：这样旧包也要过新规则（测试第 7 项）。
6. **ROADMAP**：第 6 项里 P1-12 一句改为已合入 `1828136` 并加验收记录链接；P1-13 记待验收；§8 加一行。

**单里给出的数与实测有出入吗？** 没有。协调方预期真实数据报「原件两环待核、转载未获许可，不可发布」，实测正是如此（0 错误，阻断全属这两类）。实测补充：真实数据的未核项不止两环，还有 8 页的渲染方式与同一文件核对共 16 条、来源 url 1 条、页图与衍生几何许可 2 条，共 21 条，与 P1-11 报告的 p1 模式统计一致。

## 4. 待 Sam 定（都已按建议先做）

| # | 事项 | 建议（已照做） |
|---|---|---|
| D-V1 | 「已核」要不要附结构化的核实记录（核实人、日期、方法、所据原件页） | 现在先用「换理由＋新证据＋网址日期不早于基线」；出处清单下次升格式（0.2，与 D-E3 的许可机读字段一起）时加 `verified: {by, on, method, evidence}`，届时检查改成必须有这一块 |
| D-V2 | 基线从哪里来 | 运行者显式给出，必填；用最后一次验收合入出处清单的 main 提交（现在是 `e9145ff`），写进发布步骤里。以后如需防止选错基线，可在仓库里记一份「已验收出处清单 sha256」文件，检查改为读它 |
| D-V3 | 1–2 个控制点与 Wikidata 不符时能不能发 | 不能发（阻断），3 点以上在出处校验阶段就报错停下；1–2 点要先说明或改正再发 |

## 5. 建议区（单外，未做）

- 发布步骤可固定成两条命令：导出（P1-12）后立即跑本检查，`PUBLISH OK` 才对外。
- 原件到位、档号与日期核实后，按本检查的规则改出处清单：删去待核理由、加上指向核实记录的证据，再跑一次，应只剩许可类阻断。

P1-13 DONE
