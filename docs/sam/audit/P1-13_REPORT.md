# P1-13 报告｜发布前检查

- 任务单：[`docs/sam/tasks/P1-13_prepublish_check_TASK.md`](../tasks/P1-13_prepublish_check_TASK.md)
- 执行：频道执行线程，2026-12-28（Sam「做发布前检查」）；基线 main `1828136`（P1-12 已合入）；分支 `claude/project-thread-cui0g0`（P1-12 合入后按同名从 main 重开）
- 提交：`6e66098`（检查器、出处校验两条、测试、变异脚本）→ `2140952`（本报告、任务单、ROADMAP 与一处测试修正）→ `2b65cd6`（返工 R-1、R-2，见 §6）→ `ed554a8`（返工 R-3，见 §7）→ `1fcabe5`（R-3 测试修正）→ `23c082b`（返工 R-4，见 §8）→ 本节记录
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

**Sam 2026-12-28「都照建议」：下表三项全部按建议定案**，已记入任务单抬头，现行实现无需改动。验收方关于 D-V2 的补充（基线靠人写明容易选错，例如误填成导出提交本身就看不见任何改动）记为下一单：在仓库里记一份已验收出处清单的哈希，检查改为自动读取基线。

| # | 事项 | 建议（已照做） |
|---|---|---|
| D-V1 | 「已核」要不要附结构化的核实记录（核实人、日期、方法、所据原件页） | 现在先用「换理由＋新证据＋网址日期不早于基线」；出处清单下次升格式（0.2，与 D-E3 的许可机读字段一起）时加 `verified: {by, on, method, evidence}`，届时检查改成必须有这一块 |
| D-V2 | 基线从哪里来 | 运行者显式给出，必填；用最后一次验收合入出处清单的 main 提交（现在是 `e9145ff`），写进发布步骤里。以后如需防止选错基线，可在仓库里记一份「已验收出处清单 sha256」文件，检查改为读它 |
| D-V3 | 1–2 个控制点与 Wikidata 不符时能不能发 | 不能发（阻断），3 点以上在出处校验阶段就报错停下；1–2 点要先说明或改正再发 |

## 5. 建议区（单外，未做）

- 发布步骤可固定成两条命令：导出（P1-12）后立即跑本检查，`PUBLISH OK` 才对外。
- 原件到位、档号与日期核实后，按本检查的规则改出处清单：删去待核理由、加上指向核实记录的证据，再跑一次，应只剩许可类阻断。

## 6. 返工 R-1、R-2（验收 B，2026-12-28；验收记录在分支 `claude/project-thread-xmveex` `8a9531c` 的 `docs/sam/audit/P1-13_acceptance.md`）

验收方找到三种绕过「改成已核必须附新证据」的写法（场景 s4、s5、s6），都报 0 错误。修在 `2b65cd6`，只改 `check_publish.js` 的比对规则与其测试、变异脚本；导出器、出处校验器、数据未动。

**R-1：新证据必须是基线之后才有的。** 由非 present 改成 present 时，`evidence` 里比基线多出来的条目，至少要有一条满足：
- 路径证据：该路径在基线里不存在，或其锚文字在基线版本的该文件里找不到（`git show <基线>:<路径>`）。指向旧文件里原有句子的路径不算（s4）。
- 网址证据：`accessed` 不早于基线提交日期（原规则）。
- 命令证据：单独不算（s6）；与一条合格的路径或网址同列时可以保留。
- 基线里该事实 `candidates[].evidence` 已有的条目一律算旧证据（s5）。

**R-2：理由比对规范化。** 比较前去掉首尾空白、把连续空白压成一个空格，所以「只在原理由末尾加空格」或改了内部空白，照样报 `E_FLIP_REASON`（s2）。

测试（`check_publish.test.js` 仍为 7 项，第 3 项加 7 个变体，第 1 项加一次带 `--interpretation` 的导出以补上验收方 B4 的缺口）：

```
ok 1 clean, cleared, verified package: PUBLISH OK (also exported with --interpretation); re-export identical; worktree removed
ok 2 pending archive reference and date conflict block publication without errors
ok 3 status changes: kept reason (also with changed whitespace), no new evidence, stale url, old anchor in an old file, reused candidate evidence, command alone, outside conflict value, sideways move with old reason, silent value change, different file all fail; honest flips pass and are listed
ok 4 extra or missing file, edited manifest, edited features, edited provenance, unknown commit, dirty export, baseline off-line or without the manifest are refused
ok 5 missing, unknown or duplicate arguments, a non-commit baseline and an unreadable package exit 2
ok 6 real v3 sample: refused with only B_UNVERIFIED (archive_ref, document_date, …) and B_NOT_CLEARED; GCP mismatches block, unexplained value changes are errors
ok 7 provenance accepted by the export-time checker is re-checked with the current one (string lastrevid is an error)
check_publish.test.js: 7 cases passed
```

验收方场景脚本（`scen.sh` 改为克隆本仓库、检出 `2b65cd6`，其余不变）在真实数据上重跑：

| 场景 | 结果 |
|---|---|
| s1 只改状态，理由与证据原样 | `E_FLIP_REASON` + `E_FLIP_EVIDENCE` |
| s2 理由末尾加空格 | `E_FLIP_REASON` + `E_FLIP_EVIDENCE`（返工前只有后者） |
| s4 路径证据指向基线已有文件里的旧句子 | `E_FLIP_EVIDENCE`（返工前 0 错误） |
| s5 冲突取第一候选、挪用该候选的旧证据 | `E_FLIP_EVIDENCE`（返工前 0 错误） |
| s6 只加 `echo ok` 命令证据 | `E_FLIP_EVIDENCE`（返工前 0 错误） |

各场景另有 26 条与此无关的 `BLOCK`（转载与其余待核项），与验收记录一致。s7（编造的当天网址）离线无法判断真假，按验收意见留给 D-V1 的 0.2 `verified` 块。

变异：执行方脚本加 C20–C23（候选证据不当旧证据、路径不核基线锚文字、命令单独算数、理由不规范化）共 23 个；验收方 12 个：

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
CAUGHT C20 candidate evidence not treated as old (check_publish.test.js exit 1; last passing ok 0)
CAUGHT C21 path evidence counts without the baseline anchor check (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C22 command evidence counts on its own (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C23 reasons compared without normalising whitespace (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C17 lastrevid type not checked (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C18 three-mismatch stop not applied (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C19 stop already at two mismatches (check_provenance.test.js exit 1; last passing ok 61)
P1-13 mutants: 23/23 caught; files restored byte for byte
(exit 0)

# 验收方 node docs/sam/audit/P1-13_acceptance_mutants.js <仓库根>（取自 8a9531c）
CAUGHT B1 baseline missing manifest ignored (check_publish.test.js after ok 3)
CAUGHT B2 baseline date replaced by epoch (check_publish.test.js after ok 2)
CAUGHT B3 git_head existence not checked (check_publish.test.js after ok 3)
CAUGHT B4 --interpretation not passed on re-export (check_publish.test.js after ok 0)
CAUGHT B5 worktree not removed (check_publish.test.js after ok 0)
CAUGHT B6 lastrevid 0 accepted (check_provenance.test.js after ok 61)
CAUGHT B7 stop only at 4 mismatches (check_provenance.test.js after ok 61)
CAUGHT B8 present->present with same evidence only checked when status changes (check_publish.test.js after ok 2)
SURVIVED B9 NEW nodes not noted, removed nodes not noted
CAUGHT B10 flips away from present unchecked for reason (check_publish.test.js after ok 2)
CAUGHT B11 unverified blocks only for not_investigated (check_publish.test.js after ok 1)
SURVIVED B12 redistribution reasons empty -> no block
10/12; restored=true
(exit 0)
```

验收方 12 个里 B4 返工前漏网，现已抓到（第 1 项加了带 `--interpretation` 的导出）；B9、B12 仍存活，与验收方判断相同：B9 只影响 `NOTE` 行，B12 走不到（包必须先逐字节等于导出器输出，而导出器在 not_cleared 时一定写原因）。

非阻塞项：N-2 已写进发布步骤（下）；N-1（基线选晚了会看不到改动）与 B9（新增、删除节点只出 `NOTE`）未改，前者等 D-V2 的「已验收出处清单」记录文件，后者不影响判定。

**发布步骤（补 N-2）**：导出 → `check_publish.js --export <包> --baseline <最后验收合入出处清单的提交>` → 只有 `PUBLISH OK` 才对外。检查中途被强行中断时，系统临时目录里可能留下一个工作树，用 `git worktree prune` 清掉。

## 7. 返工 R-3（复验仍 B，2026-12-28；记录在 `claude/project-thread-xmveex` `744238d` §9）

修在 `ed554a8`，只改 `check_publish.js` 的新证据判定、其测试与变异脚本。

- **证据路径不得是出处清单本身**（s11）：在清单里改写理由、再用清单自己当路径证据、锚文字就是新理由，不算新证据。
- **网址取用日期不得晚于导出提交日期**（s13）：`accessed` 必须落在「基线提交日期 ≤ accessed ≤ 导出提交日期」之间（导出提交日期取 `git show -s --format=%cs <git_head>`）。
- **锚文字在基线整棵树里搜**（验收方建议的低成本收紧，s8）：`git grep -F -q -e <锚文字> <基线> --`，在基线的任何文件里出现过就算旧证据；新建文件抄旧内容因此被拦。原来「只看基线里同一文件」那一步被这条覆盖，已删去。锚文字含换行时，`git grep` 会按行拆成几个模式、任一行命中即算旧，只会更严。

这条收紧有一个副作用：锚文字太普通（例如在别的文档里也出现过的短语）也会被当成旧证据。写核实记录时锚文字要取有区别的句子。测试里的锚文字因此加了随机串，因为测试文件本身就在基线树里。

测试（`check_publish.test.js` 第 3 项再加 3 个变体，「诚实的网址」改用基线日期）：7 项全过；`check_provenance.test.js` 65 项、`export_evidence.test.js` 14 项照旧全过。

验收方场景（`scen.sh` 只改仓库路径，`BASE_SHA=ed554a8`）在真实数据上：

| 场景 | 错误数 | 说明 |
|---|---|---|
| s1 只改状态 | 2（`E_FLIP_REASON`、`E_FLIP_EVIDENCE`） | 拦下 |
| s2 理由末尾加空格 | 2 | 拦下 |
| s3 网址早于基线 | 1 | 拦下 |
| s4 旧文件旧句子 | 1 | 拦下 |
| s5 挪用候选证据 | 1 | 拦下 |
| s6 只有命令证据 | 1 | 拦下 |
| s7 编造网址、当天日期 | 0 | 残余风险（离线无法辨真伪），留给 D-V1 的 0.2 `verified` 块 |
| s8 新建文件抄旧内容 | 1 | 拦下（本轮新拦） |
| s9 旧句子加一个「。」 | 0 | 残余风险，见下 |
| s10 命令证据配早于基线的网址 | 1 | 拦下 |
| s11 出处清单自证 | 1 | 拦下（本轮新拦） |
| s12 `accessed` 非日期 | 导出器拒绝 | 出处校验器先拦 |
| s13 网址日期 2099-12-31 | 1 | 拦下（本轮新拦） |

**残余风险（写明，不在本单处理）**：s9：对旧文件做最小改动（加一个标点、换一个字）即可造出新锚文字，机械检查认作新文字；这类改动会在基线到导出提交的 diff 和 `NOTE CHANGED` 行里留下痕迹，复核人应看 diff 而不只看结论；s7 编造网址并填当天日期，离线无法辨别。两者最终靠 D-V1 的结构化核实记录（`verified` 块要求指向基线之后提交的核实记录文件）与人工复核 `NOTE CHANGED` 行来挡。

变异：执行方脚本加 C24（出处清单可自证）、C25（网址可晚于导出提交），C21 改为「去掉整树搜索」，共 25 个；验收方 12 个：

首轮复跑 C24 漏网：s11 测试的锚文字恰好也写在测试文件里，被整树搜索先拦下，自证规则没被单独测到。`1fcabe5` 把该变体的理由与锚文字改成带随机串，再全量复跑：

```
CAUGHT C1 status change keeping the old reason allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C2 flip to present without new evidence allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C3 new evidence url date not checked against the baseline (check_publish.test.js exit 1; last passing ok 2)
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
CAUGHT C20 candidate evidence not treated as old (check_publish.test.js exit 1; last passing ok 0)
CAUGHT C21 path evidence counts without the baseline-tree anchor search (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C22 command evidence counts on its own (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C23 reasons compared without normalising whitespace (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C24 the provenance manifest may be its own evidence (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C25 url accessed after the export commit allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C17 lastrevid type not checked (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C18 three-mismatch stop not applied (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C19 stop already at two mismatches (check_provenance.test.js exit 1; last passing ok 61)
P1-13 mutants: 25/25 caught; files restored byte for byte
(exit 0)

# 验收方 node docs/sam/audit/P1-13_acceptance_mutants.js <仓库根>（取自 8a9531c，在 ed554a8 上跑）
CAUGHT B1 baseline missing manifest ignored (check_publish.test.js after ok 3)
CAUGHT B2 baseline date replaced by epoch (check_publish.test.js after ok 2)
CAUGHT B3 git_head existence not checked (check_publish.test.js after ok 3)
CAUGHT B4 --interpretation not passed on re-export (check_publish.test.js after ok 0)
CAUGHT B5 worktree not removed (check_publish.test.js after ok 0)
CAUGHT B6 lastrevid 0 accepted (check_provenance.test.js after ok 61)
CAUGHT B7 stop only at 4 mismatches (check_provenance.test.js after ok 61)
CAUGHT B8 present->present with same evidence only checked when status changes (check_publish.test.js after ok 2)
SURVIVED B9 NEW nodes not noted, removed nodes not noted
CAUGHT B10 flips away from present unchecked for reason (check_publish.test.js after ok 2)
CAUGHT B11 unverified blocks only for not_investigated (check_publish.test.js after ok 1)
SURVIVED B12 redistribution reasons empty -> no block
10/12; restored=true
(exit 0)
```

验收方 B9、B12 存活，判断同 §6。

## 8. 返工 R-4：失败即拒绝（第二次复验仍 B，2026-12-29；记录在 `claude/project-thread-xmveex` `bf97359` §10）

验收方发现检查器出错即放行：`git show --format=%cs` 失败、`git worktree` 失败、检查器不在 git 工作树里，三种情况对本该拒绝的 06-14 示例包都输出 `PUBLISH OK`、exit 0。原因是这些路径抛出的 `Stop(1)` 前没有记错误，`catch` 吞掉后结算时错误与阻断都为空。这个问题从第一版（`2140952`）就在，是我的遗漏。

修法（`23c082b`）：
- 中途停止一律记 `ERROR E_INTERNAL`（附原消息）并判拒绝；已经先写了错误行再停的五处（包不完整、清单读不了、格式不对、提交不存在、基线不是祖先）标为已记录，不重复。非预期的异常（程序缺陷）也按 `E_INTERNAL` 处理，不再让进程崩出去。
- 结论改为只有走完全部检查（许可检查之后才置 `completed`）且无错误、无阻断才是 `PUBLISH OK`。`completed` 是 `E_INTERNAL` 之后的第二道保险，单独去掉它不会改变任何结果，所以没有单独的变异体；C27 把两处一起改回旧行为，必须被抓到。
- 其余 git 调用本来就按「失败即拒绝」写：提交不存在、基线不是提交、基线不是祖先、基线里没有清单，失败时各报 `E_GIT_HEAD`、exit 2、`E_BASELINE`。

验收方 `failopen.sh` 在主工作区重跑：

```
normal: PUBLISH REFUSED errors=0 blocks=27
git '--format=%cs' fails: PUBLISH REFUSED errors=1 blocks=0
git 'worktree' fails: PUBLISH REFUSED errors=1 blocks=0
git 'grep' fails: PUBLISH REFUSED errors=0 blocks=27
outside a git tree: PUBLISH REFUSED errors=1 blocks=0
```

（示例包没有状态改动，走不到 `git grep`；`git grep` 失败的情形由测试第 8 项用一个有诚实改动、正常时 `PUBLISH OK` 的包来测。）

测试第 8 项：本来 `PUBLISH OK` 的干净包，在 `git show --format=%cs` 或 `git worktree` 失败时拒绝并报 `E_INTERNAL`，且不留工作树；本来 `PUBLISH OK` 的诚实改动包，在 `git grep` 失败时拒绝；把检查器与出处校验器拷到仓库外运行时拒绝。`check_publish.test.js` 8 项全过；`check_provenance.test.js` 65 项、`export_evidence.test.js` 14 项照旧全过。

变异：执行方加 C26（早停不记 `E_INTERNAL`）、C27（两处一起改回旧行为），共 27 个；验收方 12 个：

```
CAUGHT C1 status change keeping the old reason allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C2 flip to present without new evidence allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C3 new evidence url date not checked against the baseline (check_publish.test.js exit 1; last passing ok 2)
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
CAUGHT C20 candidate evidence not treated as old (check_publish.test.js exit 1; last passing ok 0)
CAUGHT C21 path evidence counts without the baseline-tree anchor search (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C22 command evidence counts on its own (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C23 reasons compared without normalising whitespace (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C24 the provenance manifest may be its own evidence (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C25 url accessed after the export commit allowed (check_publish.test.js exit 1; last passing ok 2)
CAUGHT C26 an early stop is not recorded as E_INTERNAL (check_publish.test.js exit 1; last passing ok 7)
CAUGHT C27 fail open: early stop neither recorded nor blocking OK (check_publish.test.js exit 1; last passing ok 7)
CAUGHT C17 lastrevid type not checked (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C18 three-mismatch stop not applied (check_provenance.test.js exit 1; last passing ok 61)
CAUGHT C19 stop already at two mismatches (check_provenance.test.js exit 1; last passing ok 61)
P1-13 mutants: 27/27 caught; files restored byte for byte
(exit 0)

# 验收方 P1-13_acceptance_mutants.js（取自 8a9531c，在 23c082b 上跑）
CAUGHT B1 baseline missing manifest ignored (check_publish.test.js after ok 3)
CAUGHT B2 baseline date replaced by epoch (check_publish.test.js after ok 2)
CAUGHT B3 git_head existence not checked (check_publish.test.js after ok 3)
CAUGHT B4 --interpretation not passed on re-export (check_publish.test.js after ok 0)
CAUGHT B5 worktree not removed (check_publish.test.js after ok 0)
CAUGHT B6 lastrevid 0 accepted (check_provenance.test.js after ok 61)
CAUGHT B7 stop only at 4 mismatches (check_provenance.test.js after ok 61)
CAUGHT B8 present->present with same evidence only checked when status changes (check_publish.test.js after ok 2)
SURVIVED B9 NEW nodes not noted, removed nodes not noted
CAUGHT B10 flips away from present unchecked for reason (check_publish.test.js after ok 2)
CAUGHT B11 unverified blocks only for not_investigated (check_publish.test.js after ok 1)
SURVIVED B12 redistribution reasons empty -> no block
10/12; restored=true
(exit 0)
```

P1-13 DONE
