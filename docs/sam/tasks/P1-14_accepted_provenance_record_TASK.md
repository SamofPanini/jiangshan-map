# 任务单 P1-14｜已验收出处清单记录：发布前检查自己读基线

- task_id：`jsm-p1-14-accepted-provenance-record`
- 起草与执行：频道执行线程，2026-12-30（Sam「开工出处清单哈希」）；基线 main `92a45f7`（P1-13 已合入）；分支 `claude/project-thread-199i50`。**状态：已实现；验收 B，返工 R-1（文档＋Sam 定的第一父链约束）、R-2、R-3（测试）已做，待复验，未入 main。**
- 来由：P1-13 报告 D-V2 与 P1-13 验收 N-1（Sam 2026-12-28「都照建议」把它定为下一单）。P1-13 的检查器要求运行者每次手填 `--baseline`（最后一次验收合入出处清单的提交，现为 `e9145ff`）；填错不报错，只会静默漏检，例如把基线填成导出提交本身，任何状态改动都看不见。
- 编号：仓库里没有 P1-14，直接用。
- 路线图位置：`docs/sam/ROADMAP.md` 第 6 项（发布前检查的补强）。

## 1. 要做的事

在仓库里放一份机读的「已验收出处清单记录」，写明每份出处清单在哪个提交被验收合入、当时文件的 sha256、验收记录在哪里。`check_publish.js` 默认从这份记录取基线，不再要求手填；`--baseline` 保留，但给了就必须与记录一致。

## 2. 记录文件

路径固定为 `data/sam/accepted_provenance.json`：

```json
{
  "schema": "sam-accepted-provenance/0.1",
  "note": "说明文字（可选）",
  "entries": [
    {
      "provenance": "data/sam/huanghe1938/provenance_v3.json",
      "sha256": "<该提交里这份文件的 sha256，64 位小写十六进制>",
      "accepted_commit": "<验收合入 main 的提交，40 位小写十六进制>",
      "acceptance_record": "docs/sam/audit/P1-11_acceptance.md"
    }
  ]
}
```

有效的条件（任何一条不满足，检查一律拒绝，错误码 `E_BASELINE_RECORD`）：

1. 检查器所在仓库的 `HEAD` 里有这份文件，能解析，顶层只有 `schema`、`note`、`entries`，`schema` 恰为上面的值，`entries` 非空。
2. 工作区里的这份文件与 `HEAD` 里的逐字节相同（未提交的改动不算数）。
3. 每条恰好四个键，类型与格式如上；路径是仓库内相对路径（不以 `/` 开头、不含 `..`、不含反斜杠）；同一份出处清单只能有一条。
4. `accepted_commit` 是本仓库里的提交，且是 `HEAD` 的祖先（不能指向未合入的分支），并且在 `HEAD` 的第一父链上（不能是从合入分支带进来的提交）；列第一父链的 git 命令失败也拒绝。**Sam 2026-12-30「加第一父链约束」**（P1-14 验收 R-1）。
5. 在 `accepted_commit` 里能读到 `provenance` 这份文件，其 sha256 等于记录值。
6. `acceptance_record` 在 `HEAD` 里存在。

检查器只读 `HEAD` 里的版本，不读导出提交里的版本：旧导出包也按当前已验收状态比对（记录前移到导出提交之后，旧包须重导）；从 main 运行时，分支上改的记录在合入之前不起作用；合入之后，指向分支提交的记录因不在第一父链上而被拒（第 4 条，验收 S8，见报告 §5 第 1 条、§10）。

## 3. 检查器的改动

- 默认：从记录里找导出包 `manifest.provenance.path` 对应的条目，用它的 `accepted_commit` 作基线。找不到条目 ⇒ `E_BASELINE_RECORD`，拒绝。
- 显式 `--baseline <rev>`：解析不了照旧 exit 2；解析后与记录的提交不同 ⇒ `E_BASELINE_RECORD`，拒绝（不改用任何一方继续比对）。
- 之后的步骤不变：基线须是导出提交的祖先（`E_BASELINE`），其余同 P1-13。
- 仍然 fail-closed：读不到、解析错、哈希对不上、git 出错，一律拒绝，不可能输出 `PUBLISH OK`。

## 4. 更新记录的工具与规程

新增 `scripts/sam/accepted_provenance.js`：

- `--check`：按 §2 全部条件校验当前仓库的记录，`ACCEPTED RECORD OK` exit 0，否则逐条 `ERROR` exit 1。
- `--set --provenance <路径> --commit <rev> --acceptance <验收记录路径>`：在工作区写入或替换该条，sha256 由工具从 `git show <提交>:<路径>` 算出，不手填。提交须是 `HEAD` 的祖先且在 `HEAD` 的第一父链上；已有条目时，新提交须是旧提交的后代（只许往前走）；验收记录文件须存在。

规程：今后凡验收合入改动了某份出处清单，由**做合入的验收线程**在合入之后立即在 main 上补一个提交：`--set` 写入合入提交、`--check` 通过、提交信息写明「accepted-provenance: <短 SHA>」。合入提交自己的 SHA 在合入前不可知，所以记录只能落在下一个提交里。

## 5. 顺带：强杀留下的临时工作树（P1-13 验收 N-2）

检查器每次运行在系统临时目录建 `p113-head-XXXXXX/`，内有 `owner.pid`（本进程号）、`tree/`（临时工作树）与 `out/`（重导结果）。启动时先看 `git worktree list`：位于系统临时目录、目录名形如 `p113-head-XXXXXX/tree` 的工作树，若 `owner.pid` 缺失（P1-13 旧版留下的）或其进程已不在，就 `git worktree remove --force` 并删目录，再 `git worktree prune`；进程还在的不碰。其他工作树一律不碰。

## 6. 白名单

| 路径 | 改动 |
|---|---|
| `data/sam/accepted_provenance.json` | 新建（一条：`provenance_v3.json` @ `e9145ff`） |
| `scripts/sam/accepted_provenance.js`、`scripts/sam/accepted_provenance.test.js` | 新建 |
| `scripts/sam/check_publish.js`、`scripts/sam/check_publish.test.js` | 读记录作基线；清理遗留工作树；测试随之改 |
| `docs/sam/tasks/P1-14_accepted_provenance_record_TASK.md`、`docs/sam/audit/P1-14_REPORT.md`、`docs/sam/audit/P1-14_mutants.js` | 新建 |
| `docs/sam/audit/P1-13_mutants.js` | 只在 P1-14 改了它所指的原文时同步 |
| `docs/sam/ROADMAP.md` | 第 6 项：导出、发布前检查已合入；P1-14 待验收；§8 一行 |

## 7. 门槛

全部测试过（`check_publish.test.js`、`accepted_provenance.test.js`、`check_provenance.test.js`、`export_evidence.test.js` 与其余回归）；`node scripts/validate_atlas.js` exit 0；出处校验 `PROVENANCE OK`；`accepted_provenance.js --check` 对真实仓库 OK；三份 P1-12 示例包不带 `--baseline` 运行：`PUBLISH REFUSED errors=0 blocks=27`（与 P1-13 用 `--baseline e9145ff` 的结果一致）；本单变异体全部抓到；P1-13 执行方变异照旧全部抓到。v3 逐字节测试跨机器失败照旧（交 P1-9b）。

## 8. 范围外

不改出处清单格式与 P1-13 的比对规则；不判断谁有权更新记录（靠评审与规程，见报告）；不动数据、导出器、出处校验器。
