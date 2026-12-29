# P1-14 验收记录｜已验收出处清单记录（出处清单哈希）

- 验收方：频道独立验收线程，2026-12-30（Sam「开工出处清单哈希」）
- 对象：分支 `claude/project-thread-199i50` @ `bc75513`（范围 main `92a45f7`..`bc75513`，4 个提交）；任务单 `docs/sam/tasks/P1-14_accepted_provenance_record_TASK.md`，报告 `docs/sam/audit/P1-14_REPORT.md`
- 本记录与验收方变异脚本 `docs/sam/audit/P1-14_acceptance_mutants.js` 在分支 `claude/project-thread-hkgfds`（基于 `bc75513`），未合入 main，未开 PR
- **判定：B**（须返工 R-1、R-2；R-3 建议）→ **复验（§9）：A**，可合入 `c1b00cd` 与本记录，须 Sam 同意

## 1. 重跑门槛（Linux，node v22.24.0）

| 项 | 结果 |
|---|---|
| `check_publish.test.js` | exit 0，10 项 |
| `accepted_provenance.test.js` | exit 0，4 项 |
| `check_provenance.test.js` / `export_evidence.test.js` | exit 0，65 / 14 项 |
| `research_layer_core`、`validate_research`、`georef_core`、`hydro_inventory` | 均 exit 0 |
| `bmap_georef_test.py`、`build_fronts_1938_bmap_v2_test.py`、`fosizhi_zip_inventory_test.py` | OK |
| `build_huanghe1938_bmap_v3_test.py` | FAILED (failures=1)，末位 `…277017` 对 `…277018`，已知，交 P1-9b |
| `node scripts/validate_atlas.js` | exit 0 |
| `check_provenance.js --provenance …provenance_v3.json --data …huanghe1938_bmap_v3.geojson` | `PROVENANCE OK` |
| `accepted_provenance.js --check` | `ACCEPTED RECORD OK entries=1` |
| 三份 P1-12 示例包，不带 `--baseline` | 均 exit 1，`PUBLISH REFUSED errors=0 blocks=27` |
| `--baseline e9145ff`（短号） | 同上，通过比对 |
| `--baseline de094a0`（误填导出提交） | `ERROR E_BASELINE_RECORD … differs from the recorded acceptance`，`errors=1` |
| 记录内容 | `git show e9145ff:data/sam/huanghe1938/provenance_v3.json \| sha256sum` = `83805b9b…8afa`，与记录一致；`e9145ff` 在 main 的第一父链上 |

## 2. 读代码

`loadRecord` 只认 `HEAD` 版本，工作区不同即拒；结构校验、提交存在、`HEAD` 祖先、该提交里文件的 sha256、验收记录存在，任何一条不过即返回空表与错误。检查器拿到错误即记 `E_BASELINE_RECORD` 并以 recorded Stop 结束，走不到重导与比对；条目按 `manifest.provenance.path` 精确查找；显式 `--baseline` 解析后与记录的完整提交号比较，不同即停。之后读基线文件时再核一次 sha256。清理只看 `git worktree list` 里、位于本次运行的系统临时目录下、名为 `p113-head-` 加 6 位、末级为 `tree` 的工作树；`owner.pid` 是活进程（含 EPERM）的不碰；`owner.pid` 在 `git worktree add` 之前写好。git 每一步失败都走 `git()` 抛错，拒绝。

与报告一致，未见越出白名单的改动。

## 3. 场景（我自己设计并实跑）

| # | 场景 | 结果 |
|---|---|---|
| S1 | 依次让记录相关的每个 git 调用以 128 失败（`show HEAD:记录`、`cat-file -e 提交`、`merge-base --is-ancestor`、`show 提交:清单`、`cat-file -e HEAD:验收记录`、`worktree list`、`show -s --format=%cs`） | 7 种都拒绝；前 5 种报 `E_BASELINE_RECORD`，后 2 种报 `E_INTERNAL`；`--check` 前 5 种 exit 1 |
| S2 | kill -9：临时工作树一出现就杀（被 git 锁着） | 留下 1 个 locked 工作树；下次运行列出并清掉，结果仍 `errors=0 blocks=27` |
| S3 | kill -9：用包住 git 的脚本让 `worktree add` 进行中，连进程组一起杀 | 同上，清掉 |
| S4 | 遗留目录 `owner.pid` 指向不存在的进程，并手工锁成 `initializing` | 清掉（`--force --force` 生效），目录也删了 |
| S5 | A 运行中（add 后暂停 20 秒），同时跑 B | B 不碰 A 的工作树；A 正常结束，`errors=0 blocks=27` |
| S6 | `owner.pid` 写乱码 / 写 `1`（活进程）/ 同名目录下不是 `tree` 的工作树 | 乱码的清掉；`1` 的保留；`sub` 保留 |
| S7 | 系统临时目录之外建 `…/p113-head-abc123/tree`，内有用户文件 | 默认 `TMPDIR` 下保留，文件还在。注意：若某次运行把 `TMPDIR` 指到那个目录，它就会被当成遗留清掉（按设计，属极端情形） |
| S8 | **分支自移记录**：分支上把 `archive_ref` 由 not_investigated 改成 present（不给新证据），导出；再在同分支用 `--set` 把记录前移到这个提交并提交 | 记录不动时：`changes since baseline 1`，`E_FLIP_EVIDENCE`、`E_FLIP_REASON`，`errors=2`。前移后在分支上跑：`changes 0`，`errors=0`。**`--no-ff` 合入另一条主线后从主线跑：仍是 `changes 0`，`errors=0`**。被记录的提交不在主线第一父链上，`e9145ff` 在 |

S8 说明报告 §5 第 1 条与 D-2 的缓解说法只在合入之前成立：合入以后，分支里改过的记录就是 main 的记录，从 main 运行同样看不见那次改动。眼下真正挡住它的只有合入时的 diff 评审。

## 4. 变异

执行方脚本与 P1-13 两套，在 `bc75513` 的独立副本上各跑一遍：

- `P1-14_mutants.js`：19/19 抓到（与报告同）。
- `P1-13_mutants.js`（P1-13 执行方）：27/27 抓到（与报告同）。
- `P1-13_acceptance_mutants.js`（P1-13 验收方）：9/12，B1、B9、B12 存活（与报告同）。

**B1 核实**：正常情况下走不到。检查器读基线文件用的提交与路径，和 `loadRecord` 已成功读过的完全相同；`loadRecord` 读不到就先报 `E_BASELINE_RECORD` 停下（测试第 9 项「该提交里没有这份清单」）。我另把 B1 变异装上，并让第二次读基线文件时 git 失败（第一次成功）：变异版仍以 `E_BASELINE_RECORD … has sha256 e3b0c442…`（空文件哈希）拒绝；未变异版报 `E_BASELINE … does not exist`。所以 B1 被新加的哈希复核兜住，是等价变异，不是漏检。

我自己的 13 个（`P1-14_acceptance_mutants.js`）：

| # | 变异 | 结果 | 说明 |
|---|---|---|---|
| C1 | 记录工作区文件缺失当作一致 | 存活 | 测试只改不删；真实代码会拒（读不到工作区文件即拒） |
| C2 | `merge-base` 以 128 失败时当作已合入 | 存活 | 真实代码按 `!== 0` 拒（S1 已证）；测试没有在这一步注入 git 失败 |
| C3 | `note` 类型不查 | 存活 | 无害 |
| C4 | 允许 `.` 路径段 | 存活 | 无害（git 读不到即拒） |
| C5 | sha256 改为与 `HEAD` 里的清单比 | 抓到 | |
| C6 | `--set` 改为从 `HEAD` 算哈希 | 存活 | 测试的 `--set` 提交与 `HEAD` 文件相同；真实使用中写错的哈希会被下一次 `--check` 拒，方向安全 |
| C7 | `--set` 不查出处清单路径 | 抓到 | |
| C8 | 查不到条目时退用任一条目 | 抓到 | |
| C9 | 去掉检查器里的第二道哈希复核 | 存活 | 预期等价（`loadRecord` 已核）；与 B1 互为兜底 |
| C10 | 系统临时目录之外的工作树也可清 | 存活 | **防误删条件，无测试** |
| C11 | `p113-head-XXXXXX/` 下任何工作树都可清（不限 `tree`） | 存活 | **防误删条件，无测试** |
| C12 | 别的用户的进程（EPERM）当作已死 | 存活 | 需另一用户的进程才能测；多用户共用一个仓库的情形少，记为残余 |
| C13 | 目录名正则末尾不锚定 | 存活 | 影响很小（名字更长的同前缀目录也可清） |

合计 3/13 抓到。存活的 10 个里，C3、C4、C9、C13 无害或等价；C1、C2、C6 真实代码正确、只是测试没钉住；C10、C11 是清理的防误删条件没有测试，见 R-2；C12 见上。

## 5. 须返工

- **R-1（文档必改，代码建议改）**：报告 §5 第 1 条、§8 D-2 说「从 main 运行，分支上的记录不起作用」，S8 证明合入之后不成立。至少要改正这段说法，写明合入后只靠评审。我建议同时加一条便宜的机械约束：`accepted_commit` 必须在运行仓库 `HEAD` 的第一父链上（`git rev-list --first-parent HEAD` 含它），`--set` 同样要求；配一个测试（分支提交经 `--no-ff` 合入后被拒）和一个变异。效果：分支自移的记录合入后从 main 跑会被拒，能写进记录的只剩合入之后在 main 上补的那个提交，正是规程指定的做法。现有记录 `e9145ff` 满足。代价：在一个合并过 main 的分支上运行，较新的验收提交可能不在该分支第一父链上而被拒（方向安全，本来就约定从 main 运行）。要不要加由 Sam 定；不加则只改文档也可以过 R-1。
- **R-2（测试）**：给清理的两道防误删条件补测试，让 C10、C11 被抓到：临时目录之外同名的 `p113-head-XXXXXX/tree` 保留；`p113-head-XXXXXX/` 下非 `tree` 的工作树保留。

## 6. 建议（不阻塞）

- R-3：补三个小测试缺口：C1（工作区记录被删但未提交）、C2（`loadRecord` 的 `merge-base` 注入失败）、C6（`--set` 的提交与 `HEAD` 文件不同）。
- N-1：报告 §2 末段「旧导出包也按当前已验收状态比对」只在记录未越过导出提交时成立；记录前移到导出提交之后（例如 P1-9b 验收后），旧包一律 `E_BASELINE` 拒绝，须重导。方向安全，建议在规程里写一句。
- N-2：在 `mkdtemp` 之后、`worktree add` 之前被杀，或收尾时 `worktree remove` 之后、删目录之前被杀，会留下未登记的 `p113-head-*` 目录，永远不会被清（只是临时垃圾）。
- N-3：清理以「本次运行的 `TMPDIR`」为准：换了 `TMPDIR` 的运行看不到别处的遗留；两个进程号空间共用一个仓库（例如容器与宿主同时跑）时，活的运行会被当成已死而被清，那次运行报错拒绝，方向安全。
- N-4：`acceptance_record` 只查文件存在，任何已提交文件都能通过，靠评审。

## 7. 对执行方四点建议（D-1..D-4）的意见

1. D-1 显式 `--baseline` 与记录不一致直接拒绝：同意。
2. D-2 读运行仓库已提交的记录、约定从 main 运行：同意做法，但理由要改（见 R-1）：它只挡住合入前在分支上跑，合入后不挡。
3. D-3 由验收合入线程合入后在 main 补提交、`--set` 再 `--check`：同意规程；不同意「不再加机械约束」，建议只加第一父链这一条，它正好把能前移记录的人收窄到「合入后在 main 补提交的人」，不增加日常步骤。
4. D-4 无 `owner.pid` 的 P1-13 旧版临时工作树直接清：同意，旧版已不在 main，误清的后果是那次运行拒绝。

## 8. 残余风险评估

执行方写的风险（同一分支既改状态又前移记录，在该分支上跑看不到）属实，但范围更大：**`--no-ff` 合入后从 main 跑也看不到**（S8）。不加第一父链约束时，唯一防线是合入评审看出记录被改；加了以后，剩下的只有在分支上自己跑（约定从 main 跑即可）和有人直接往 main 推提交，后者本来就只能靠评审。

## 9. 复验（2026-12-30）：返工 `8ebcd7a`、第一父链约束 `15a33c7`、报告同步 `c1b00cd` → 判定 A

Sam 2026-12-30「加第一父链约束」。本分支已合入 `c1b00cd`（`42383f4`），在其上复验。

**代码**：`firstParentChain` 用 `git rev-list --first-parent HEAD`，失败返回错误；`loadRecord` 先查祖先再查第一父链，列链失败即整份记录拒绝；`--set` 同样要求，列链失败即拒，记录不变。`check_publish.js` 未改，经 `loadRecord` 得到约束。写法正确。

**门槛**：`accepted_provenance.test.js` 6 项、`check_publish.test.js` 10 项及其余回归全过；`build_huanghe1938_bmap_v3_test.py` 照旧跨机器失败（已知）；`validate_atlas.js` exit 0；`PROVENANCE OK`；`--check` 为 `ACCEPTED RECORD OK entries=1`（`e9145ff` 在 main 第一父链上）；三份示例包不带 `--baseline` 均 `PUBLISH REFUSED errors=0 blocks=27`；`--baseline e9145ff` 同；`--baseline de094a0` 仍 `errors=1`。

**S8 复现（我的脚本，真实数据）**：分支改状态并前移记录后 `--no-ff` 合入，从主线运行，现报 `E_BASELINE_RECORD … not on the first-parent chain of HEAD`，`errors=1 blocks=0`，在重导之前停下。原先是 `changes 0`、`errors=0`。

**变异**：执行方 `P1-14_mutants.js` 22/22。我的原 13 个 9/13：C1、C2、C6、C10、C11、C13 现在都抓到；存活 C3、C4、C9、C12，与 §4 判断相同（无害、等价，C12 需另一用户的进程）。为父链约束新增 F1（列链不带 `--first-parent`，任何祖先都通过）、F2（`--set` 列链失败当作在链上）：2/2 抓到（`P1-14_acceptance_mutants.js` 已加）。

**报告 §5 第 1 条**：两个剩余口子（在那个分支上自己运行看不到；直接推到 main 的提交挡不住）我都实测属实：分支上自跑 `changes 0`；在主线上直接提交改状态、再 `--set` 指向它，`changes 0`、`errors=0`。写得准确。建议补半句（不阻塞）：**用快进方式合入分支**（不是 `--no-ff`）效果等同直推，分支提交会落在第一父链上，我实测同样 `changes 0`；现行规程固定用 `--no-ff`，所以只是写明。另注：在合并过 main 的分支上运行，较新的验收提交可能不在该分支第一父链上而被拒，方向安全，约定从 main 运行即可。

**结论**：R-1（文档与第一父链约束）、R-2、R-3 均已完成，判定 **A**。可合入 `c1b00cd` 与本记录；合入须 Sam 同意。本单没改出处清单，合入后不需要动记录。
