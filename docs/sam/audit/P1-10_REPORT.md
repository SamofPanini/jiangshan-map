# P1-10 执行报告｜契约 v0.4：观测区间的读法

- 执行：起草线程（Claude，云端），2026-12-28；不是 Codex。理由见任务单 §9。
- 分支：`sam/p1-v04-contract-8fkia9`；基线 `500e484`，已快进并入 P1-9 草稿 `461581c`；任务单单独提交于 `721882f`。
- Sam 2026-12-28 裁定：任务单 §8 D-a、D-b 均按建议（实现无需改动）。验收：本频道验收线程核代码与测试；浏览器终验 Sam 本机按 §2.7 做。
- 环境：Linux，Node v22.24.0，Python 3.13.18。**不是 Sam 的 Mac**，浏览器显示未验。

## 1. 交付物

| 文件 | 改动 |
|---|---|
| `scripts/sam/research_contract.js` | `SCHEMA_VERSION` 0.4.0；读取方加 0.4.0；新枚举 `OBSERVED_SPANS`；0.4.0 的 `observed` 加 `span`、`span_basis` 两个必填键；长度与 `span` 一致性、`span_basis` 规则（`E_OBSERVED`）；`W_PART_OF_DAY`（release 为 `E_RELEASE`） |
| `docs/sam/CONTRACT.md` | 版本、兼容、枚举表、新节「v0.4 观测区间的读法」（任务单 §2.2 原样句）；Name 一条的路线图编号改 P1-N |
| `js/sam/research_layer_core.js` | 新 `effectiveSpan`、`observedStateOn`；`isObservedVisibleOn` 改为调用后者 |
| `js/sam/research_layer.js` | `possible` 加类 `sam-observed-possible`（不透明度 0.45，点、×、线、面、标签）；横幅加「四类中日期未定 N 个」；提示框对 0.2.0 以后都显示 `observed`／`derivation`，0.4.0 另显示 `span`／`span_basis` |
| `scripts/sam/validate_research.test.js` | P1-10 契约用例、v3 迁移用例；文档同步检查加 `OBSERVED_SPANS` |
| `scripts/sam/research_layer_core.test.js` | `observedStateOn` 状态表、胶水 DOM 桩用例 |
| `scripts/sam/fixtures/research_demo/demo_v04.geojson` | 新建，5 个合成要素 |
| `docs/sam/tasks/P1-9_bmap_extents_all_dates_TASK.md` | 按任务单 §4.3 改；另去掉「18.30」（见 §4） |
| `docs/sam/ROADMAP.md` | 三处修正及裁定记录（同一棒的另一件事；任务单白名单于 2026-12-28 验收后补记） |
| `docs/sam/RELIGION_LAYER_PLAN.md` | 第 35 行旧号 P1-3 → P1-N（验收 R-1；Sam 2026-12-28 同意，白名单同时补记） |

`scripts/sam/validate_research.js` 未改。

## 2. 验证结果

### 2.1 测试（§6 第 2–11 条）
```text
$ node scripts/sam/validate_research.test.js
PASS P1-7 version enums + v0.2 extent Point + v0.3 geometry and observed negative/positive cases
PASS P1-10 v0.3 compatibility + v0.4 span keys, enum, length rule, basis rule, W_PART_OF_DAY + v3 migration rule
PASS valid + 25 error codes + v0.1 compatibility + v0.2 observed/derivation/point validation + CLI fail-closed + determinism + direct API + browser export + documentation parity
exit 0
$ node scripts/sam/research_layer_core.test.js
PASS P1-7 r2 non-scaling strokes + breach screen size at CTM 1 and 13 + invalid CTM
PASS P1-7 date filters + labels + aliases + rendered marks, styles, counts
PASS P1-10 observedStateOn table + legacy spans + possible classes, labels, panel count, CSS order, tooltips
PASS research-layer regressions: R2-01/R2-02/R2-03/R2-04/R2-05/R2-06/R2-07/R2-09 + intervals + real HYDRO_DATA
exit 0
```
`hydro_inventory.test.js`、`georef_core.test.js`、`build_fronts_1938_bmap_v2_test.py`、`bmap_georef_test.py`、`fosizhi_zip_inventory_test.py` 均 exit 0。

迁移用例（§6 第 8 条）的实测：v3 里带 `observed` 的 15 个要素中，多日区间恰 1 个；补键后 0.4.0 校验 0 错误，`W_PART_OF_DAY` 恰 1 个，落在 `segment_id: front-0625-0628`，值 `"06.28"`；改成 null 后 0 个。

### 2.2 旧版输出不变（§6 第 1 条）
对四份 demo、三份真实数据和 20 个 `invalid_e_*` 样例，改动前后各跑一次 `validate_research.js`（脚本 `/tmp/p110/baseline.sh`，不进 git），对照：
```text
$ diff before.txt after.txt
142c142
< ERROR E_SCHEMA_VERSION /meta/schema_version must be one of: 0.1.0, 0.2.0, 0.3.0
---
> ERROR E_SCHEMA_VERSION /meta/schema_version must be one of: 0.1.0, 0.2.0, 0.3.0, 0.4.0
```
唯一差异是 `invalid_e_schema_version.geojson` 的报错文字列出了新版本；错误码不变。四份 demo 与三份真实数据的输出逐字相同。

### 2.3 变异自检（§6 第 12 条）
每次改一处、跑测试、逐字节恢复（`cmp` 一致后才继续）：
```text
$ (去掉 4 天＋single_day 的检查) node scripts/sam/validate_research.test.js
exit 1
AssertionError [ERR_ASSERTION]: four days cannot be single_day
restored byte-identical: 4e3ab34f0bfe6640
$ (去掉 1 天＋多日值的检查) node scripts/sam/validate_research.test.js
exit 1
AssertionError [ERR_ASSERTION]: one day cannot be some_day_within
restored byte-identical: 4e3ab34f0bfe6640
$ (让 some_day_within 自 date_from 起即为 observed) node scripts/sam/research_layer_core.test.js
exit 1
AssertionError [ERR_ASSERTION]: some_day_within to 1938-06-29
restored byte-identical: 04c552efcba1921d
```

### 2.4 演示数据
```text
$ node scripts/sam/validate_research.js --data scripts/sam/fixtures/research_demo/demo_v04.geojson --sources scripts/sam/fixtures/research_demo/demo_sources.json --legacy-inventory docs/sam/audit/hydro_inventory.json
READ data=…/demo_v04.geojson sha256=5859e8d5019f66dd27c57d1ac950bd80f7d110152323279c7b60c7861b2d3a26 features=5 … legacy_count=323 stage=draft synthetic=true
WARNING W_LICENSE_UNKNOWN /features/0/properties/license_status draft feature license is unknown
（/features/1–4 与 /sources/0 同样各一条）
exit 0
```

### 2.5 上游回归
```text
$ node scripts/validate_atlas.js
✓ Jiangshan Atlas validation (full) passed in 21539.6 ms:
  - 18 dynasties, 189 snapshots (187 phase-linked), 2430 timeline years swept
  - 21829 historical polygons (3,683,211 vertices) verified lossless & collision-free
  - 35 modern provinces (314 rings)
  - 1760 ancient settlements & 485 historical milestones
  - 7 journeys (74 bilingual stops), 351 era spans, 694 landmark events & 186 gazetteer landmarks verified across 40 E2E CUJs
  - 110 curated regional/rival regime profiles verified
exit 0
```

### 2.6 改动前就失败的一条
`scripts/sam/build_huanghe1938_bmap_v3_test.py` 的 `test_repeat_and_g6_t2_ignored` 在本机失败，**在本单任何改动之前就已失败**：同一输入重跑两次字节相同，但与仓库里的 v3 文件比，有 145 个浮点值末位不同，最大差 1.4e-14 度，非浮点内容全部相同（2026-12-28 复算；验收线程在 `500e484` 上独立复现同样的失败）。原因是 Python 版本或平台的浮点差异（本机 3.13.18）。本单不碰生成器，没有修。对 P1-9b 的含义：「输出与仓库文件逐字节相同」的断言跨机器必然失败；要么只在生成数据的那台机器上跑，要么改成容差比较。

### 2.7 待主会话浏览器终验
1. `?research=scripts/sam/fixtures/research_demo/demo_v04.geojson&research_sources=scripts/sam/fixtures/research_demo/demo_sources.json&research_date=1938-06-26`，年份拨到 1938：5 个要素都在；(115.0, 34.5) 的前锋点和纬度 35.0 的那条线连同各自标签明显变淡，其余三处正常；横幅有「四类中日期未定 2 个」。
2. 同上改 `research_date=1938-06-28`：五处都正常深浅，横幅没有「日期未定」。`1938-06-24`：只剩决口 ×。
3. 实数据 `?research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_date=1938-06-26`：「25～28日」前锋两点变淡（旧数据按 `unspecified`，即 §8 D-a），标签仍显示「25～28日 06.28」（v3 的旧错，v4 改正）；悬停提示框现在能看到 `observed […) half-open`。
4. 关掉研究图层、或去掉 `research_date`，与改动前相同。

## 3. 规格偏差
1. 任务单 §7 原写 `demo_v04` 「0 错误 0 告警」。实测有 6 条 `W_LICENSE_UNKNOWN`：合成来源 `demo_sources.json` 的许可本来就是 unknown，`demo_v03` 也一样。没有为凑数去改来源文件；没有其他告警。任务单 §7 已按实情改写（验收返工）。
2. 任务单 §3.2 原写横幅加「其中日期未定 N 个」。实现时发现前面那句「可见 N 个」只数前锋，「其中」会被读成前锋里的数目，而 N 是四类合计。改为「四类中日期未定 N 个」，任务单同步改了这一句并注明。
3. 无其他偏差。

**单里给出的数与你实测有出入吗？** 有两处，都在 P1-9 草稿里，已按实测改：
- 「18日」写法列了「18.30」、候选数写 5。P1-5 R2-3 ③ 已裁定 p07 (440, 453)「18.30」是档案页码戳「9890」，不是日期；`candidates.json` 里这条两家读数是 `18.30`／`18[.?]□0`。改为 4 处，合计约 21 处。
- 任务单 §4.1 说仓库里多日区间只有两条（v1 `hh1938-front-0625`、v2/v3 `front-0625-0628`）：实测一致。

## 4. 建议（单外，未做）
- v2 生成器第 131 行的段号切法会把任何「MMDD-MMDD」形式的段号切成假时刻。v2、v3 文件按规定不改，v4 生成器另写时注意；`W_PART_OF_DAY` 会在 0.4.0 数据里把这类错报出来。
- ROADMAP 第 6 项的闭环含「导出」，而 P1-S「研究场景保存与证据包导出」又写「依赖 6」。按 Sam 12-28 的 D3（闭环里「导出」先排），两者范围要先划清，否则会做两遍或互相等。

P1-10 DONE
