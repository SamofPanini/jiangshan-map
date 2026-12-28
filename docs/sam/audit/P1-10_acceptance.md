# P1-10 验收记录｜契约 v0.4：观测区间的读法

验收方是本频道另开的验收线程（Claude，云端，Linux，Node v22.24.0，Python 3.13.18），2026-12-28。验收对象是分支 `sam/p1-v04-contract-8fkia9` 的最新提交 `9d58bbb`（其上为执行提交 `602e9d4`、任务单 `721882f`、P1-9 草稿 `461581c`），基线 main `500e484`。本记录只放在验收方自己的分支 `sam/p1-10-acceptance-kxritu`，执行方分支没有改动，main 没有合入。云端没有能打开本地静态服务的浏览器，浏览器终验留给 Sam，见 §6。

## 1. 结论

评分 A（代码与测试），通过；文字有五处小返工，都不阻塞合入，见 §5。契约规则、研究图层的四态显示、旧版兼容和三份黄河数据的字节不变都经独立复核成立。扣分都在文字层：执行方三处（ROADMAP 改号的引用没改全、P1-9 草稿留了一处「18.30」和两句过时的待办、报告把浮点差异说成「一个坐标」），规格方一处（任务单 §7 要求 demo「0 告警」，但它指定的合成来源本身许可就是 unknown，这个数做不到）；另有任务单白名单漏列了同一棒要改的 ROADMAP，也算规格方。

## 2. 实跑结果（9d58bbb）

JS 四套测试全部 exit 0：`validate_research.test.js` 三行 PASS（含「P1-10 v0.3 compatibility + v0.4 span keys, enum, length rule, basis rule, W_PART_OF_DAY + v3 migration rule」），`research_layer_core.test.js` 四行 PASS（含「P1-10 observedStateOn table + legacy spans + possible classes, labels, panel count, CSS order, tooltips」），`hydro_inventory.test.js`「14 required cases passed」，`georef_core.test.js`「11 required assertions groups passed」。

Python 四套里三套 exit 0（`build_fronts_1938_bmap_v2_test.py` 9 项、`bmap_georef_test.py` 6 项、`fosizhi_zip_inventory_test.py` 5 项，后者只有 ResourceWarning）。`build_huanghe1938_bmap_v3_test.py` 的 `test_repeat_and_g6_t2_ignored` 失败，其余三项通过：

```text
AssertionError: b'{\n[927 chars]277017\n          ]\n        ]\n      },\n    [82284 chars]n}\n' != b'{\n[927 chars]277018\n          ]\n        ]\n      },\n    [82292 chars]n}\n'
Ran 4 tests in 0.397s
FAILED (failures=1)
```

上游回归 `node scripts/validate_atlas.js`：

```text
✓ Jiangshan Atlas validation (full) passed in 19475.8 ms:
  - 18 dynasties, 189 snapshots (187 phase-linked), 2430 timeline years swept
  - 21829 historical polygons (3,683,211 vertices) verified lossless & collision-free
  ...
exit 0
```

## 3. 独立复核

**浮点失败是既有问题。** 在 `500e484` 的独立 worktree 上跑同一测试，失败输出逐字相同，所以它与本单无关。我另把 v3 生成器在本机重跑一遍，与仓库里的 v3 逐值比较：非浮点内容全部相同，浮点有 145 个值在末一两位不同，最大绝对差 1.4×10⁻¹⁴ 度（约一纳米量级）。执行报告 §2.6 写「有一个坐标末位不同」，实际是 145 个；结论（平台浮点差、与本单无关）不变，但对 P1-9b 的提醒应更强：逐字节比较在跨机器时会大面积失败，宜改成容差比较或只在 Sam 本机跑。

**白名单与数据。** `git diff --name-status 500e484..9d58bbb` 只有 11 个文件，全在任务单白名单内，另加 ROADMAP（不在白名单，执行报告 §1 已申明是同一棒的另一件事）。`data/`、`index.html`、`js/app.js`、`scripts/validate_atlas.js`、`scripts/sam/tools/` 的 diff 为空。`data/sam/huanghe1938/` 四个文件（v1、v2、v3、`fronts_sources.json`）在两端的 git blob 相同，字节未变。

**旧版校验输出不变。** 我用 `500e484` 的同一批输入（三份 demo、三份黄河数据、`fixtures/contract/` 下 22 份数据集，共 28 份），分别用基线和分支的校验器跑 `validate_research.js`，163 行输出只有一行不同，即 `invalid_e_schema_version` 的报错文字多列出 `0.4.0`，错误码不变；其余逐字相同。这与执行报告 §2.2 一致。

**自写探针**（`docs/sam/audit/P1-10_acceptance/probe.js`，`node probe.js <仓库根>`）27/27 通过。它覆盖了执行方测试里没有的边界：0.2.0 带新键报 `E_UNKNOWN_KEY`；`span: null` 报 `E_ENUM`；`span_basis` 为对象或 0 报 `E_TYPE`；`throughout` 缺 `span_basis` 时只报 `E_REQUIRED`、不连带别的错；依据为制表符和换行时报 `E_OBSERVED`；`unspecified` 配空字符串通过（符合「字符串或 null」）；恰 2 天的 `some_day_within` 通过、2 天的 `single_day` 被拒；跨月 06-30→07-01 计为 1 天；闰年 1940-02-28→03-01 计为 2 天；日期倒置时只报日期错、不崩；`part_of_day` 为空串或出现在原文里都不告警，0.3.0 不出新告警。状态机方面，`some_day_within` 与无 `span` 的 4 天区间在 06-24…06-29、07-05 读作「前、可能、可能、可能、确定、确定、确定」，`throughout` 自首日起即确定，2 天区间只有首日是「可能」，跨月区间的末日判定正确，`effectiveSpan` 对倒置区间返回 null。真实 v3 在 1938-06-26 可见 12 个要素，其中「可能」只有 `front-0625-0628` 一个（MultiPoint 两点，与报告 §2.7 第 3 条「两点变淡」一致）。

**变异检查**（`docs/sam/audit/P1-10_acceptance/mutate.sh <仓库根>`）。我没有重复执行方的两处变异，另做了 14 处，每处只改一个位置、跑对应测试、再恢复并核 sha：去掉 `trim`、允许 `single_day` 带依据、release 只告警不报错、0.4 不继承 0.3 规则、0.3 接受新键、0.3 也出 `W_PART_OF_DAY`、`unspecified` 也要求依据、末日仍算「可能」、旧多日区间推成 `throughout`、`throughout` 也画淡、标签不加淡化类、CSS 漏掉标签规则、提示框只对 0.2.0 显示、横幅计数恒为 0。14 处全部被执行方现有测试抓到（exit 1），例如「blank basis is not a basis」「release part_of_day outside as_written must fail」「some_day_within to 1938-06-29」「labels follow their features」。恢复后 `research_contract.js` sha 前缀 `4e3ab34f0bfe6640`、`research_layer_core.js` `04c552efcba1921d`，与执行报告所记一致；工作树干净。

**代码读核。** `validateSpan` 在键缺失时只交给 `required()` 报错，不叠加；长度判定只在区间本身合法时做，避免连锁报错；`dayCount` 与 `shiftIsoDate` 都走 UTC，不受时区和夏令时影响。`observedStateOn` 的「可能」窗口是 `date_from ≤ 日 < date_to−1`，与任务单 §3.1 一致；`isObservedVisibleOn` 只看 `date_from`，P1-7 的可见性结果不变。提示框改为 `schema_version !== '0.1.0'` 才显示 `observed`，这依赖读取方已拒绝不支持的版本号；现行加载路径会先校验，所以成立。新代码没有中国专用的常量，符合 AGENTS §5。

**改号引用。** ROADMAP 内部和 CONTRACT 的 Name 一条都已改成 P1-S／P1-N，但 `docs/sam/RELIGION_LAYER_PLAN.md` 第 35 行（R1 行）仍写「与 P1-3（地名候选）共享『身份候选』设计」。ROADMAP 变更记录说「引用同改」，这一处没改到。其余 `P1-2` 的出现都指配准工具任务单，是对的。

## 4. 未解决的张力（不扣分，供 Sam 判断）

`throughout` 的含义是「区间内每一天都成立」，但研究图层沿用 v0.3 的累积显示，过了 `date_to` 仍画成确定。对前锋这没有问题（水边到过就是到过），对 `flood_extent` 则把「25–28 日都在范围内」延伸成了「此后也在」。这不是本单的规格，本单也明说不改累积规则；但 P1-9b 第一次产出多日范围线之后，这一点会在图上显出来，值得在闭环的「解释选择」里一并定。

`span_basis` 对 `unspecified` 允许空字符串，校验器分不出「写了空串」与「刻意不写」。按规格这合法；若要更严，可在 0.4.x 里把 `unspecified` 的空串也归为 null。

## 5. 返工要求（文字层，均不阻塞）

R-1（执行）`docs/sam/RELIGION_LAYER_PLAN.md` 第 35 行「P1-3（地名候选）」改为「P1-N（地名候选）」；ROADMAP 变更记录的「引用同改」才成立。该文件不在任何白名单内，需要 Sam 或主会话授权一句。

R-2（执行）P1-9 草稿 §3.3 第 4 条的例子「如 18日／18日 15.00／18.30」仍留着「18.30」，与 §1.1 的修订矛盾，删掉即可。同稿 §5 的「第 6 项状态仍是 ⬜」「编号重复……待改号」两句已被本单解决，宜标成已处理或删去。

R-3（执行）CONTRACT.md 两处版本措辞没跟上：第 39 行「后两类仅 v0.3」应为「v0.3 起」；第 82 行「v0.2/v0.3 的非空 geometry 若 `derivation: null`」应为「v0.2–v0.4」。行为本身正确（0.4 继承），只是文字。

R-4（执行）执行报告 §2.6 的「一个坐标末位不同」改为「145 个浮点值末位不同，最大差 1.4e-14 度」，并把对 P1-9b 的提醒写成「逐字节断言跨机器必然失败」。

R-5（执行）ROADMAP §6 第 3 条的标题仍是「契约 v0.3 待议」，Sam 已裁，宜改成「已裁（P1-10，待验收合入）」之类，免得下次读的人以为还没定。

## 6. 浏览器终验（Sam 本机）

开本地服务后（ROADMAP §2 的命令），在研究演示 URL 后加日期参数，年份拨到 1938：

第一个看 `http://localhost:8765/?research=scripts/sam/fixtures/research_demo/demo_v04.geojson&research_sources=scripts/sam/fixtures/research_demo/demo_sources.json&research_date=1938-06-26`。预期五个合成要素都在，东经 115.0、北纬 34.5 的前锋点和北纬 35.0 的那条横线连同各自标签明显变淡，其余三处深浅正常，横幅有「四类中日期未定 2 个」。把日期改成 `1938-06-28`，五处都恢复正常、横幅没有「日期未定」；改成 `1938-06-24`，只剩决口的 × 号。

第二个看真实数据 `http://localhost:8765/?research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-26`。预期「25～28日」前锋两点变淡，标签仍显示「25～28日 06.28」（v3 旧错，v4 改），鼠标悬停时提示框里能看到 `observed [1938-06-25, 1938-06-29) half-open`。关掉研究图层或去掉 `research_date`，应与改动前相同。

这两项看过无误，P1-10 即可合入 main；合入前请一并处理 §5 的文字返工，或明确让它们随下一棒处理。

## 7. 返工复核（8729ea5）与合入

Sam 2026-12-28 定为「五处都修再合入」，并同意改 RELIGION_LAYER_PLAN。执行方在 `8729ea5` 提交返工。`git diff 9d58bbb..8729ea5` 只涉及 6 个 `.md` 文件，没有任何代码或数据改动。五处都已到位：RELIGION_LAYER_PLAN 第 35 行改为「P1-N（地名候选，路线图原编号 P1-3）」；P1-9 草稿 §3.3 第 4 条去掉「18.30」，§5 两条过时待办划掉并注明已改；CONTRACT 第 39 行改为「v0.3 起」，第 82 行改为「v0.2–v0.4」；报告 §2.6 改为 145 个浮点值、最大差 1.4e-14 度，并写明跨机器逐字节断言必然失败；ROADMAP §6 第 3 条标题改为「已裁」。执行方另把 ROADMAP、RELIGION_LAYER_PLAN 补进任务单白名单，把 §7 的「0 告警」改成如实写法，并修了报告里一处指向不存在小节的引用；这三处都是文字，与验收意见一致。

在 `8729ea5` 上重跑：JS 四套 exit 0；Python 四套里三套 exit 0，`build_huanghe1938_bmap_v3_test.py` 仍是那条既有的浮点失败；`node scripts/validate_atlas.js` passed，exit 0；独立探针 27/27；14 处变异全部被抓，恢复后 sha 前缀与 §3 相同。复核通过，评分仍为 A。

合入方式：按仓库惯例（main 上已有 `--no-ff` 合入执行分支的先例，验收件放 `docs/sam/audit/` 并随交付进 main），先把执行分支 `8729ea5` 用 `--no-ff` 合入 main，再把本验收分支用 `--no-ff` 合入，两次合入互不冲突（本分支只新增 `docs/sam/audit/P1-10_acceptance*`）。浏览器终验仍由 Sam 按 §6 做，不阻断合入；若终验发现问题，另开返工单。ROADMAP 第 6 项与 §6 第 3 条里的「待验收」「待合入」字样留给下一棒更新，本次合入不改执行方文件。
