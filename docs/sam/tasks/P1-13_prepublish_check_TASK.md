# 任务单 P1-13｜发布前检查：导出包对外之前，机械判定能不能发

- task_id：`jsm-p1-13-prepublish-check`
- 起草与执行：频道执行线程，2026-12-28（Sam「做发布前检查」）；基线 main `1828136`（P1-12 已合入）；分支 `claude/project-thread-cui0g0`。**状态：已实现，验收返工中（R-1～R-3），未入 main。**
- **Sam 裁定（2026-12-28「都照建议」）**：D-V1 结构化核实记录（核实人、日期、方法、所据原件页）不在本单加，留到出处清单改格式（0.2）时与许可机读字段（D-E3）一起加；D-V2 基线运行时必须显式给出，用最后一次验收合入出处清单的提交（现为 `e9145ff`）；D-V3 1–2 个控制点与 Wikidata 不符也不能发布，须先说明或改正。「在仓库里记一份已验收出处清单的哈希、检查自动读取作基线」记为下一单。
- 来由：P1-11 验收 §5.1／§9.4 与 P1-12 的 D-E4（Sam 2026-12-28「都照建议」）：出处清单里把「未核」改成「已核」没有机器能拦，例如只改状态、不删原来的待核理由也能通过校验；定为另开发布前检查小单，不放进导出器。顺带处理 P1-11 验收遗留的两项：Wikidata `lastrevid` 没有类型检查；P1-11 单 §8「控制点 3 点以上与 Wikidata 不符 ⇒ 停」没有自动化。
- 路线图位置：`docs/sam/ROADMAP.md` 第 6 项（P1 闭环之后、任何对外发布之前的闸门）。

## 1. 要回答的问题

一个 P1-12 导出包，现在能不能对外发布或分享？答案只有两种：`PUBLISH OK`（exit 0）或 `PUBLISH REFUSED`（exit 1，逐条列出 `ERROR` 与 `BLOCK`）。参数或输入读不了 exit 2。

- `ERROR`：包或出处清单自相矛盾、被改过、或状态改动没有依据。要修。
- `BLOCK`：包本身没毛病，但还不能发：出处有未核或冲突项、转载未获许可、控制点与 Wikidata 不符。要等。

## 2. 命令

```
node scripts/sam/check_publish.js --export <导出包目录> --baseline <git 提交>
```

`--baseline` 是出处清单上一次被验收的状态（例如验收合入 main 的那个提交）。必填：没有基线就无从判断哪些状态是新改的。基线必须是导出提交的祖先，且在基线里能找到同一路径的出处清单。

## 3. 检查项

1. **包完整**：目录里恰好四个文件（`features.geojson`、`sources.json`、`provenance.json`、`manifest.json`）；`export_schema` 为 `sam-evidence-export/0.1`；`provenance.json` 的 sha256 等于清单所记。
2. **不是 dirty 导出**：`code.dirty` 必须为 false（dirty 导出无法复现，不能发）。
3. **可复现**：在临时 worktree 里检出 `code.git_head`，用那个提交自己的导出器按清单记的状态（年份、日期、显式给出的解释方案）重导，四个文件逐字节相同。这一条同时证明清单里的代码版本、数据 revision、各输入哈希都是真的。worktree 用完即删。
4. **出处用当前校验器复核**：用本仓库现在的 `check_provenance.js`（含本单新增两条）核对包内出处清单与该提交的数据；有错即 `ERROR`。未核与冲突项各记一条 `BLOCK B_UNVERIFIED`。
5. **状态改动有依据**（与基线比对）：同一位置（来源、页、读数臂、控制点按名、缺口按环、要素按 id）的状态变了时：
   - 新状态沿用旧状态的理由原文 ⇒ `E_FLIP_REASON`（「只改状态、不删理由」就是这一条）；
   - 改成 present 的事实，`evidence` 里没有基线时没有的新证据 ⇒ `E_FLIP_EVIDENCE`；新证据若只有网址，`accessed` 早于基线提交日期也不算；
   - 冲突改成 present，取值不在基线记录的候选里 ⇒ `E_FLIP_CONFLICT`；
   - 原记为「不在仓库」并记了 sha256 的文件改成 present，实际文件 sha256 不同 ⇒ `E_FLIP_SHA`；
   - 状态都是 present，取值变了而证据原样 ⇒ `E_SILENT_CHANGE`。
   所有状态变动都以 `NOTE` 行列出，供人复核。
6. **许可**：`redistribution` 不是 cleared ⇒ 每条 `redistribution_reasons` 一条 `BLOCK B_NOT_CLEARED`。
7. **控制点**：任何已复核控制点判为 mismatch ⇒ `BLOCK B_GCP_MISMATCH`。

`check_provenance.js` 本身新增（P1-11 遗留）：`wikidata_recheck.value.lastrevid` 必须是正整数（`E_RECHECK`）；同一控制点集按逐轴 0.5″ 判据有 3 点以上不符 ⇒ `E_GCP_MISMATCH_STOP`（P1-11 单 §8 的停止规则），2 点照旧记录不报错。

## 4. 白名单

| 路径 | 改动 |
|---|---|
| `scripts/sam/check_publish.js`、`scripts/sam/check_publish.test.js` | 新建 |
| `scripts/sam/check_provenance.js`、`scripts/sam/check_provenance.test.js` | 加两条检查与对应测试 |
| `docs/sam/tasks/P1-13_prepublish_check_TASK.md`、`docs/sam/audit/P1-13_REPORT.md`、`docs/sam/audit/P1-13_mutants.js` | 新建 |
| `docs/sam/ROADMAP.md` | 第 6 项导出改已合入；本单记待验收 |

## 5. 门槛

全部测试（含 `check_publish.test.js`、`check_provenance.test.js`、`export_evidence.test.js`）；`node scripts/validate_atlas.js` exit 0；出处校验 `PROVENANCE OK`；本单变异体全部被抓到。对当前 main 的真实数据（P1-12 示例包），检查应报 `PUBLISH REFUSED`、0 个 `ERROR`，`BLOCK` 只有原件待核（`B_UNVERIFIED`，含档号与送付状日期）与转载未获许可（`B_NOT_CLEARED`）：这是预期结果，不是失败。

## 6. 范围外

不改出处清单格式（0.1），不加「核实人／核实日期」字段（见报告 D-V1）；不判断状态值在事实上是否为真；基线由运行者给出，选错基线（例如把基线设成导出提交本身）会漏掉改动，见报告 D-V2。

## 7. 待 Sam 定

见 `docs/sam/audit/P1-13_REPORT.md` §4。
