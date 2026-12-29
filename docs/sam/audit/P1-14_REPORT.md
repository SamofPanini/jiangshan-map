# P1-14 报告｜已验收出处清单记录：发布前检查自己读基线

- 任务单：[`docs/sam/tasks/P1-14_accepted_provenance_record_TASK.md`](../tasks/P1-14_accepted_provenance_record_TASK.md)
- 执行：频道执行线程，2026-12-30（Sam「开工出处清单哈希」）；基线 main `92a45f7`（P1-13 已合入）；分支 `claude/project-thread-199i50`
- 提交：`6691531`（记录、工具、检查器改动、任务单）→ `dd7f290`（测试、变异脚本）→ `997070b`（被锁遗留工作树用 `--force --force`、W5、本报告、ROADMAP）→ `8ebcd7a`（验收返工 R-1 文档、R-2、R-3 测试，§9）→ `15a33c7`（第一父链约束，§10）→ 本报告与任务单同步
- 状态：待验收；未合入 main，未对 upstream 开 PR

## 1. 交付物清单

| 路径 | 内容 |
|---|---|
| `data/sam/accepted_provenance.json` | 已验收出处清单记录，一条：`data/sam/huanghe1938/provenance_v3.json`，验收合入提交 `e9145ff`（P1-11 云端部分），文件 sha256 `83805b9b…8afa`，验收记录 `docs/sam/audit/P1-11_acceptance.md`。由工具写入，不手填 |
| `scripts/sam/accepted_provenance.js` | `--check` 校验记录；`--set` 在验收合入之后写入或前移一条（sha256 由工具从 git 算）。`loadRecord` 供检查器调用 |
| `scripts/sam/accepted_provenance.test.js` | 4 项 |
| `scripts/sam/check_publish.js`（改） | 基线默认从记录取；`--baseline` 变为可选，给了必须与记录一致；启动时清理强杀留下的临时工作树 |
| `scripts/sam/check_publish.test.js`（改） | 8 → 10 项；原有各项改为从记录取基线 |
| `docs/sam/audit/P1-14_mutants.js` | 18 个变异体 |
| 任务单、本报告、`docs/sam/ROADMAP.md` | 第 6 项：发布前检查改为已合入 `92a45f7`（导出一栏 P1-13 时已改为 `1828136`，未再动）；P1-14 记待验收；§8 一行 |

数据、出处清单、导出器、出处校验器、契约、`index.html`、`validate_atlas.js` 对 main `92a45f7` 零改动。

## 2. 记录的格式与规则

```json
{
  "schema": "sam-accepted-provenance/0.1",
  "note": "…",
  "entries": [
    { "provenance": "data/sam/huanghe1938/provenance_v3.json",
      "sha256": "83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa",
      "accepted_commit": "e9145ffde99852ee9a311bcf7bdf7eddee0d8c1f",
      "acceptance_record": "docs/sam/audit/P1-11_acceptance.md" }
  ]
}
```

检查器与 `--check` 用同一个函数（`loadRecord`）判定记录能不能用，下面任何一条不满足都拒绝（`E_BASELINE_RECORD`），不会退回去用别的基线：

1. 只认 `HEAD` 里提交了的版本；工作区里有未提交的改动也拒绝。
2. 顶层只有 `schema`、`note`、`entries`；每条恰好四个键；`accepted_commit` 必须是 40 位完整提交号，`sha256` 64 位小写；路径必须在仓库内；同一份出处清单不能有两条。
3. `accepted_commit` 是本仓库的提交，且是 `HEAD` 的祖先（指向未合入分支的提交不算），并且在 `HEAD` 的第一父链上（§10：从合入分支带进来的提交不算，只认 main 自己的提交，例如验收合入提交）；列第一父链的 git 命令失败也拒绝。
4. 在 `accepted_commit` 里读得到那份出处清单，sha256 与记录相同。这就是「防止记录与实际文件不符」的校验：记录说的哈希必须是那个提交里真实文件的哈希。检查器读基线文件时再核一次（双保险）。
5. `acceptance_record` 在 `HEAD` 里存在。

检查器拿导出包 `manifest.provenance.path` 去记录里找条目，找不到即拒绝。之后的流程与 P1-13 相同（基线须是导出提交的祖先，等等）。

**为什么读检查器所在仓库的 `HEAD`，不读导出提交里的记录**：旧导出包也要按当前已验收的状态比对（三份 P1-12 示例包导出于 `de094a0`，那时还没有记录，现在照样能查；但这只在记录里的验收提交不晚于导出提交时成立，记录一旦前移到导出提交之后，旧包一律 `E_BASELINE` 拒绝，须从新提交重导，方向安全）。分支上对记录的改动，在**合入 main 之前**从 main 运行不起作用；**合入之后**它就是 main 的记录；第一父链约束（§10）让指向分支提交的记录在合入后被拒（验收 S8，见 §5 第 1 条）。

## 3. 验证结果

### 3.1 真实数据：三份示例包不带 `--baseline`，结果与 P1-13 手填 `e9145ff` 时相同

```
$ node scripts/sam/accepted_provenance.js --check
entry data/sam/huanghe1938/provenance_v3.json @ e9145ff sha256=83805b9b2588… (docs/sam/audit/P1-11_acceptance.md)
ACCEPTED RECORD OK entries=1

$ node scripts/sam/check_publish.js --export docs/sam/audit/P1-12_sample/1938-06-14
check_publish: export commit de094a0b3e18507b7c1cc0c823266cf9bfd62f17; baseline e9145ffde99852ee9a311bcf7bdf7eddee0d8c1f (2026-12-28) from data/sam/accepted_provenance.json; accepted provenance sha256=83805b9b…; acceptance record docs/sam/audit/P1-11_acceptance.md
check_publish: re-export at de094a0 identical (4 files)
check_publish: provenance check errors=0 unverified=21
check_publish: provenance changes since baseline 0
…（27 条 BLOCK，与 P1-13 报告 §2.1 相同）
PUBLISH REFUSED errors=0 blocks=27
```

06-14、06-26、不带日期三份均 exit 1，`errors=0 blocks=27`。带 `--baseline e9145ff` 结果相同；带 `--baseline de094a0`（即 P1-13 验收说的「误填成导出提交」）现在报 `ERROR E_BASELINE_RECORD … differs from the recorded acceptance e9145ff…`，`errors=1`，不再静默放过。

### 3.2 测试

| 命令 | 结果 |
|---|---|
| `node scripts/sam/check_publish.test.js` | exit 0，`check_publish.test.js: 10 cases passed`（8 → 10） |
| `node scripts/sam/accepted_provenance.test.js` | exit 0，`accepted_provenance.test.js: 4 cases passed`（新） |
| `node scripts/sam/check_provenance.test.js` | exit 0，65 项照旧 |
| `node scripts/sam/export_evidence.test.js` | exit 0，14 项照旧 |
| `research_layer_core.test.js`、`validate_research.test.js`、`georef_core.test.js`、`hydro_inventory.test.js` | 均 exit 0，末行照旧 |
| `python3 -B scripts/sam/bmap_georef_test.py`、`build_fronts_1938_bmap_v2_test.py`、`fosizhi_zip_inventory_test.py` | 均 exit 0，`OK` |
| `python3 -B scripts/sam/build_huanghe1938_bmap_v3_test.py` | exit 1，`FAILED (failures=1)`：已知的跨机器浮点末位问题（`…277017` 对 `…277018`），交 P1-9b，本单未碰 |
| `node scripts/validate_atlas.js` | exit 0，`✓ Jiangshan Atlas validation (full) passed` |
| 出处校验 `check_provenance.js --provenance …provenance_v3.json --data …bmap_v3.geojson` | `PROVENANCE OK` |
| `node scripts/sam/accepted_provenance.js --check` | `ACCEPTED RECORD OK entries=1` |

`check_publish.test.js` 的改动：原 1–8 项全部改为从记录取基线（每个测试场景在基线提交之后用 `--set` 写记录并提交，模拟验收线程的做法）；第 1 项另验显式 `--baseline` 等于记录时通过；第 4 项原「基线不在祖先线上」改为「记录里的验收晚于导出提交」，原「基线里没有清单」并入第 9 项；第 5 项去掉「缺 `--baseline`」（现在可省）。新增：

- 第 9 项，记录的每种缺陷都拒绝，且在重导之前停下：文件被删、不是 JSON、schema 不对、多出顶层键、`entries` 为空、条目多键、7 位短提交号、sha256 大写、路径带 `..`、同一清单两条、哈希与该提交里的文件不符、该提交里没有这份清单、提交不存在、提交在未合入的旁支上（文件内容相同也拒绝）、验收记录文件不存在、没有这份清单的条目、工作区有未提交改动、显式 `--baseline` 与记录不同。
- 第 10 项，遗留工作树：进程已不在（且被锁成 `initializing`）与没有 `owner.pid` 的两个被清掉并在输出里列出；`owner.pid` 是活进程的、以及不是本工具建的工作树保留；用一个包住 git 的小脚本确认运行时在 `git worktree add` 之前已写好 `owner.pid`。

`accepted_provenance.test.js` 四项：真实记录有效（`e9145ff`、哈希等于该提交里的文件）；`--set` 新增条目、用完整提交号与 git 算出的哈希、保留其他条目并按路径排序、提交之前 `--check` 不过；`--set` 前移通过，往回走、指向未合入提交、文件不存在、验收记录不存在、提交号或路径不合法、现有记录损坏都拒绝且记录不变；`--check` 拒绝哈希过期的记录，参数错误 exit 2，仓库外 exit 1。

### 3.3 变异

`node docs/sam/audit/P1-14_mutants.js`（每个变异先跑 `accepted_provenance.test.js` 再跑 `check_publish.test.js`，任一失败即算抓到）：

```
CAUGHT A1 uncommitted record edits count (accepted_provenance.test.js exit 1; last passing ok 1)
CAUGHT A2 record sha256 not compared with the file at the commit (accepted_provenance.test.js exit 1; last passing ok 3)
CAUGHT A3 accepted commit need not be merged into HEAD (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A4 acceptance record existence not checked (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A5 duplicate entries allowed (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A6 schema not checked (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A7 abbreviated commit ids allowed (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A8 extra entry keys allowed (check_publish.test.js exit 1; last passing ok 8)
CAUGHT A9 paths outside the repository allowed (accepted_provenance.test.js exit 1; last passing ok 2)
CAUGHT A10 --set moves an entry backwards (accepted_provenance.test.js exit 1; last passing ok 2)
CAUGHT A11 --set records an unmerged commit (accepted_provenance.test.js exit 1; last passing ok 2)
CAUGHT P1 explicit --baseline other than the record allowed (check_publish.test.js exit 1; last passing ok 8)
CAUGHT P2 no entry falls back to the explicit baseline or the export commit (check_publish.test.js exit 1; last passing ok 8)
CAUGHT P3 record errors ignored (check_publish.test.js exit 1; last passing ok 8)
CAUGHT W1 stale worktrees not removed (check_publish.test.js exit 1; last passing ok 9)
CAUGHT W2 worktrees of live runs removed (check_publish.test.js exit 1; last passing ok 9)
CAUGHT W3 worktrees not made by this tool removed (check_publish.test.js exit 1; last passing ok 9)
CAUGHT W5 locked leftovers not removable (single --force) (check_publish.test.js exit 1; last passing ok 9)
CAUGHT W4 owner.pid not written (check_publish.test.js exit 1; last passing ok 9)
```

共 19 个，全部抓到，文件逐字节复原。A、P 组 14 个在 `dd7f290` 上跑；W5 与 `--force --force` 的修正一起加（§4），W 组 5 个在修正后重跑。

P1-13 的两套变异在 `dd7f290` 上复跑（检查改动后原有规则没有变弱）：

- 执行方 `node docs/sam/audit/P1-13_mutants.js`：**27/27 抓到**，与 P1-13 合入时相同。
- 验收方 `node docs/sam/audit/P1-13_acceptance_mutants.js <仓库根>`：**9/12**。B9、B12 存活，与 P1-13 验收时的判断相同（只影响 `NOTE` 行／走不到）。**B1（基线里没有出处清单时不报错）新存活**：这一情形现在由记录校验更早拒绝（`E_BASELINE_RECORD … cannot be read at …`，第 9 项「该提交里没有这份清单」），原来的 `E_BASELINE` 一行成了走不到的双保险，见 §5 第 3 条。

## 4. 强杀留下的临时工作树（P1-13 验收 N-2）

做了，改动很小。每次运行的临时目录改为 `<系统临时目录>/p113-head-XXXXXX/`，里面先写 `owner.pid`（本进程号），再建 `tree/`（临时工作树）和 `out/`（重导结果；原来是另一个 `p113-out-` 目录，合并进来后清一个目录即可）。启动时读 `git worktree list --porcelain`，只看位于系统临时目录、名字恰为 `p113-head-` 加 6 位字母数字、末级为 `tree` 的工作树：`owner.pid` 缺失（P1-13 旧版留下的）或其进程已不在，就 `git worktree remove --force`、删目录、`git worktree prune`，并在输出里列出；进程还在的不碰，其他工作树不碰。前缀沿用 `p113-head-` 是为了把 P1-13 旧版留下的也清掉。

实测（真实示例包，从主工作区运行）：

```
$ node scripts/sam/check_publish.js --export docs/sam/audit/P1-12_sample/1938-06-14 &   # 一出现临时工作树就 kill -9
killed exit=137
$ git worktree list
/home/user/jiangshan-map     dd7f290 [claude/project-thread-199i50]
/tmp/p113-head-3mjxtB/tree   de094a0 (detached HEAD) locked
$ node scripts/sam/check_publish.js --export docs/sam/audit/P1-12_sample/1938-06-14
check_publish: removed 1 temporary worktree(s) left by interrupted runs: /tmp/p113-head-3mjxtB/tree
…
PUBLISH REFUSED errors=0 blocks=27
$ git worktree list
/home/user/jiangshan-map     dd7f290 [claude/project-thread-199i50]
```

实测中发现：在 `git worktree add` 进行中被杀的工作树会被 git 锁成 `initializing`，单个 `--force` 删不掉（`fatal: cannot remove a locked working tree`），那样下一次检查会一直报 `E_INTERNAL`。所以清理用 `--force --force`；测试第 10 项把遗留工作树锁成 `initializing` 再测，变异 W5（改回单个 `--force`）被抓到。

清理本身走 git，git 出错照旧按 `E_INTERNAL` 拒绝（测试第 8 项的 `worktree` 失败用例覆盖到这一步）。

## 5. 残余风险（写明，不在本单处理）

1. **记录的可信度：第一父链约束之后剩下的口子。** 验收 S8：分支里同时把状态改成已核、又用 `--set` 把记录前移到自己的提交，`--no-ff` 合入后从 main 运行原本看不到这次改动（`changes 0`、`errors=0`）。Sam 2026-12-30 定「加第一父链约束」（§10）：记录里的验收提交必须在 `HEAD` 的第一父链上，`--set` 同样要求，于是这种记录合入后从 main 运行即被拒（测试第 9 项复现 S8）。剩下的：在那个分支上自己运行仍看不到（约定从 main 运行）；有人直接往 main 推一个改状态的提交并把记录指向它，第一父链约束挡不住，只能靠评审，本项目所有改动都经验收合入，不直接推 main。用快进方式（不是 `--no-ff`）合入分支，效果等同直推 main：分支提交会落在第一父链上，同样看不到改动（验收复验实测），所以规程固定用 `--no-ff`。另：浅克隆若把第一父链截在验收提交之前，记录会被拒，方向安全，补全历史即可。
2. **验收合入后忘了更新记录**：检查照旧用旧基线比对，看到的改动只会更多，方向安全；但新证据的「基线之后」判定会以较早的基线为准，略宽。规程见 §6。
3. P1-13 验收方变异 B1（基线里没有出处清单）现在走不到：记录校验在更早一步要求 `accepted_commit` 里读得到该文件，同一情形先报 `E_BASELINE_RECORD`。原检查保留作双保险。

## 6. 规程：谁、何时更新记录

凡验收合入改动了某份出处清单（例如 P1-9b、原件核实后改状态），由**做合入的验收线程**在合入后立即在 main 上补一个提交：

```
node scripts/sam/accepted_provenance.js --set --provenance <出处清单路径> --commit <合入提交> --acceptance <验收记录路径>
git add data/sam/accepted_provenance.json && git commit -m "accepted-provenance: <短 SHA>"
node scripts/sam/accepted_provenance.js --check    # 须 ACCEPTED RECORD OK
```

没改出处清单的合入（例如本单）不需要动记录。记录前移之后，早于新验收提交导出的包会被 `E_BASELINE` 拒绝，须从新提交重导。发布步骤简化为：导出 → `check_publish.js --export <包>`（不再填基线）→ 只有 `PUBLISH OK` 才对外。

## 7. 规格偏差

1. 任务说「记录缺失、损坏、哈希对不上、读不到一律拒绝」，另加了三条同样拒绝：工作区有未提交改动、`accepted_commit` 不是 `HEAD` 的祖先、验收记录文件不存在。
2. `--baseline` 与记录不一致时直接拒绝并停下，不用任何一方继续比对（见 D-1）。
3. ROADMAP 第 6 项导出一栏在 P1-13 时已改为已合入 `1828136`，本单只改发布前检查一栏。

## 8. 待 Sam 定（都已按建议先做）

| # | 事项 | 建议（已照做） |
|---|---|---|
| D-1 | 显式 `--baseline` 与记录不一致时怎么办 | 拒绝（`E_BASELINE_RECORD`），不继续比对。另一做法是警告后照记录比对，但那样填错的参数会被悄悄忽略，与本单「不靠人填」的目的相反 |
| D-2 | 检查器读哪一份记录 | 读检查器所在仓库 `HEAD` 里提交了的那份，并约定从 main 运行；不读导出提交里的那份。理由（返工 R-1 改正）：旧包能按当前已验收状态查；分支上改的记录在合入前不起作用。合入之后不再挡，见 §5 第 1 条 |
| D-3 | 谁更新记录 | 做验收合入的线程，合入后立即在 main 补一个提交，用 `--set`，再 `--check`（§6）。原建议不再加机械约束；验收方建议加「验收提交必须在 main 第一父链上」，**Sam 2026-12-30 定：加**，已实现（§10） |
| D-4 | P1-13 旧版留下的、没有 `owner.pid` 的临时工作树 | 当作遗留直接清掉。只有在旧版检查器正好同时运行时才会误清，而误清的后果是那次运行报 `E_INTERNAL` 拒绝，方向安全 |

## 9. 返工 R-1～R-3（验收 B，2026-12-30；记录在分支 `claude/project-thread-hkgfds` 的 `docs/sam/audit/P1-14_acceptance.md`）

只改文档与测试，`accepted_provenance.js`、`check_publish.js` 未动（验收方变异按原文定位，照样可用）。

**R-1（文档）**：验收 S8 实测，分支里同时把状态改成已核、又用 `--set` 把记录前移到自己的提交，`--no-ff` 合入后从 main 运行同样 `changes 0`、`errors=0`。原报告 §2 末段、§5 第 1 条、§8 D-2 与任务单 §2「从 main 运行时分支上改的记录不起作用」只在合入之前成立，已改正，写明合入之后只靠合入评审。验收方建议的机械约束（`accepted_commit` 必须在运行仓库 `HEAD` 的第一父链上，`--set` 同样要求）当时在请 Sam 定，本节提交未实现；Sam 定了加，见 §10。验收 N-1（记录前移后旧包须重导）一并写进 §2 与 §6 规程。

**R-2（测试）**：`check_publish.test.js` 第 10 项新增三个无主的遗留工作树，都必须保留：系统临时目录之外的 `…/p113-head-XXXXXX/tree`（验收 C10）；临时目录里 `p113-head-XXXXXX/sub`（不是 `tree`，验收 C11）；名字多一位的 `p113-head-XXXXXXX/tree`（验收 C13，顺带）。

**R-3（测试）**：`accepted_provenance.test.js` 新增第 5 项：HEAD 上已有更新而未验收的清单时，`--set --commit <旧提交>` 记的是该提交里文件的哈希，不是 HEAD 的（C6）；工作区记录被删而未提交时 `--check` 拒绝（C1）；`git merge-base` 以 128 失败时 `--check` 拒绝而不是当作已合入（C2）。

结果：`accepted_provenance.test.js` 4 → 5 项、`check_publish.test.js` 10 项，全过。验收方变异在本次提交上重跑 C1、C2、C6、C10、C11、C13：6 个全部抓到；C12（别的用户的进程当作已死）照旧存活，需要另一个用户的进程才能测，按验收意见记为残余。未改的门槛（其余回归、validate_atlas、出处校验、示例包 `errors=0 blocks=27`）不受影响：只动了测试与文档。

## 10. 第一父链约束（Sam 2026-12-30「加第一父链约束」；提交 `15a33c7`）

`accepted_provenance.js` 新增 `firstParentChain`：`git rev-list --first-parent HEAD`。`loadRecord` 要求每条 `accepted_commit` 在这条链上（先查是 `HEAD` 的祖先，再查在第一父链上），`--set` 同样要求；`rev-list` 失败即拒绝（`--check` 与 `--set` 都报 `git rev-list --first-parent HEAD failed`），检查器因此报 `E_BASELINE_RECORD`。`check_publish.js` 未改，它经 `loadRecord` 得到这条约束。

现有记录 `e9145ff` 在 main 第一父链上：`--check` 为 `ACCEPTED RECORD OK entries=1`；三份 P1-12 示例包不带 `--baseline` 仍是 exit 1、`PUBLISH REFUSED errors=0 blocks=27`。

测试：
- `check_publish.test.js` 第 9 项复现验收 S8：分支上把 `archive_ref` 改成 present、沿用旧理由、不给新证据，用 `--set` 把记录前移到这个分支提交；主线另有一个提交后 `--no-ff` 合入，在主线导出并运行，现报 `ERROR E_BASELINE_RECORD … accepted_commit <分支提交> is not on the first-parent chain of HEAD`，在重导之前停下。
- `accepted_provenance.test.js` 新增第 6 项：合入分支上的提交被 `--set` 拒绝、记录不变；合入提交本身可以记，`--check` 通过；手改记录指向分支提交并提交后，`--check` 拒绝；`git rev-list` 失败时 `--check` 与 `--set` 都拒绝。

结果：`accepted_provenance.test.js` 6 项、`check_publish.test.js` 10 项，全过。

变异（在 `15a33c7` 上全部重跑）：
- 本单 `P1-14_mutants.js`：**22/22**，新增 A12（记录不查第一父链）、A13（`--set` 不查第一父链）、A14（`rev-list` 失败当作在链上）都抓到。
- 验收方 `P1-14_acceptance_mutants.js`：**9/13**。C1、C2、C6、C10、C11 现在都抓到，C13 也抓到；存活的 C3、C4、C9、C12 与验收记录的判断相同（无害、等价，或需要另一个用户的进程才能测）。

剩下的口子见 §5 第 1 条：在分支上自己运行仍看不到（约定从 main 运行），直接推到 main 的提交只能靠评审。
