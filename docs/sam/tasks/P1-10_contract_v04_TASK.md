# 任务单 P1-10｜契约 v0.4：观测区间分「单日／其间某日／持续／未定」，研究图层按此显示

- task_id：`jsm-p1-10-contract04`
- 起草：Sam's Agent(Opus-5.5)，2026-12-28；执行：见 §9（本单由起草线程在分支上直接实现，理由写在 §9）
- 路线图位置：`docs/sam/ROADMAP.md` 第 6 项（黄河 P1）；§6 第 3 条（多日区间语义）
- 依据：Sam 2026-12-28 对 P1-9 草稿 D1 的裁定「先出 v0.4 小单，P1-9b 按 0.4.0 产数据」；R3 审核 5c（`docs/sam/audit/R3_REVIEW.md`）；P1-7 报告末节。
- **Sam 裁定（2026-12-28，均按起草方建议）**：D-a 旧数据（0.2.0／0.3.0）的多日区间没有 `span`，显示时一律按 `unspecified`；D-b 取 `some_day_within`／`throughout` 时 `span_basis` 必填。见 §8。
- 验收：本机主会话已归档，改由本频道另开的验收线程做代码与测试核对；浏览器终验由 Sam 按 `docs/sam/audit/P1-10_REPORT.md` §2.7 在本机开。
- 基线：`500e484`（契约 0.3.0）。P1-9 草稿 `461581c` 已并入本分支。

## 0. 开工前必读与禁止事项

1. 仓库根 `AGENTS.md`。
2. `docs/sam/CONTRACT.md` 与 `scripts/sam/research_contract.js`（机读正典，本单要改它）。
3. `js/sam/research_layer_core.js`、`js/sam/research_layer.js`、`scripts/sam/research_layer_core.test.js`、`scripts/sam/validate_research.test.js`。
4. 背景（只读）：`docs/sam/tasks/P1-7_contract_v03_TASK.md`（照它的兼容方式加 v0.4）、`docs/sam/tasks/P1-9_bmap_extents_all_dates_TASK.md` §4、`data/sam/huanghe1938/` 三份数据。
5. 禁止：读 `js/app.js`；commit 以外的 git 写操作；装依赖；联网。不改 `index.html`、`js/app.js`、`data/sam/**`、`scripts/sam/tools/**`。

## 1. 为什么改

0.3.0 的 `observed` 只有半开区间 `[date_from, date_to)`。单日没有问题；多日区间有两种读法，数据上分不出来：

- 「其间某一天」：例如前锋注记「25～28日」，可能是水边在 25–28 日中某一天到达那里。
- 「这几天里一直如此」：例如某一范围在 25–28 日每天都成立。

现行显示一律「自 `date_from` 起累积显示」，等于把第一种读法当成「25 日已确定到达」。R3 5c 指出了这个风险，当时推迟。P1-9 会第一次把多日区间用到范围线上（图例「六月二十五日－二十八日」），所以要先定。

本单只给数据一套能把读法写明的词表和校验规则，**不替任何一条真实数据判定它属于哪种读法**。哪条数据取哪个值，由产数据的任务（P1-9a/9b）凭原图决定，并写出依据。

## 2. 契约 v0.4.0（照此实现）

### 2.1 版本兼容
- `SUPPORTED_SCHEMA_VERSIONS` 加 `0.4.0`；写入方常量 `SCHEMA_VERSION` 改为 `'0.4.0'`。
- `0.1.0`、`0.2.0`、`0.3.0` 文件的校验行为**一个字节都不变**：本单新增的键在这三版里出现 ⇒ `E_UNKNOWN_KEY`；本单新增的告警不出现。
- 0.4.0 继承 0.3.0 的全部规则，只加下面几条。

### 2.2 `observed` 新增两键（仅 0.4.0）

`observed` 非 null 时为严格对象 `{date_from, date_to, part_of_day, as_written, span, span_basis}`，六键都必填（缺 ⇒ `E_REQUIRED`）。`observed: null` 的规则不变。

新枚举 `OBSERVED_SPANS`。各值含义原样写进 CONTRACT.md：

| 值 | 含义 | 区间长度 | `span_basis` |
|---|---|---|---|
| `single_day` | 观测落在一个公历日内，区间恰为 `[d, d+1)` | 恰 1 天 | 必须 null |
| `some_day_within` | 所述状态在区间内某一天开始成立，是哪一天不知道 | ≥2 天 | 非空字符串 |
| `throughout` | 所述状态在区间内每一天都成立 | ≥2 天 | 非空字符串 |
| `unspecified` | 区间 ≥2 天，但来源不足以分辨上两种 | ≥2 天 | 字符串或 null |

- `span` 不在枚举内 ⇒ `E_ENUM`；`span_basis` 既非字符串也非 null ⇒ `E_TYPE`。
- 区间长度与 `span` 不符，或 `span_basis` 违反上表 ⇒ `E_OBSERVED`。「非空」指去掉首尾空白后长度 >0。
- `span_basis` 写的是**为什么取这个值**：原图图例、备考或注记的哪一处，用自己的话概括，带页码或坐标。不写「更像」「推测」之类没有出处的判断；凭不出依据就用 `unspecified`。
- 原样写进 CONTRACT.md：「`span` 描述日期区间怎么读，不描述位置或范围的可靠程度；它与 `evidence_mode`、`dating_uncertainty` 分开保存，不得互相推导。」

### 2.3 新告警 `W_PART_OF_DAY`（仅 0.4.0）
- 条件：`part_of_day` 是非空字符串，且 `as_written` 里不含它。研究图层的标签在这种情况下会把它接在原文后面，原图上并没有这样写。
- `draft` ⇒ `W_PART_OF_DAY` 告警；`release` ⇒ `E_RELEASE`。
- 已知实例：v2、v3 的 `front-0625-0628`，`part_of_day: "06.28"`（v2 生成器把段号 `0625-0628` 当成「日-时刻」切出来的，见 §4.2）。

### 2.4 不在本单范围
- 审核记录仍推迟（触发条件不变）。
- 不加「跨日的时段」写法（如「25日 12.00～28日」）：仓库里还没有这种数据，出现时再定。

## 3. 研究图层

### 3.1 纯函数（`research_layer_core.js`）
- `effectiveSpan(observed)`：有合法 `span` 就用它；没有（0.2.0、0.3.0 数据）时按长度推：1 天 ⇒ `single_day`，≥2 天 ⇒ `unspecified`。区间不合法 ⇒ null。
- `observedStateOn(feature, isoDate)` 返回四值之一：
  - `unfiltered`：没给 `isoDate`，或要素不是 `flood_front`／`flood_extent`／`flood_mainstream`／`breach`，或 `observed` 为 null；
  - `before`：`isoDate < date_from`；
  - `possible`：`span` 为 `some_day_within` 或 `unspecified`，且 `date_from ≤ isoDate < 末日`（末日＝`date_to` 前一天）；
  - `observed`：其余情况。`single_day`、`throughout` 自 `date_from` 起即为 `observed`；`some_day_within`、`unspecified` 到末日才是。
- `isObservedVisibleOn(feature, isoDate)` 改为 `observedStateOn(...) !== 'before'`。P1-7 的全部用例结果不变：可见与否只看 `date_from`，变的只是「可能」与「确定」怎么画。别名 `isFrontVisibleOn` 保留。

### 3.2 显示（`research_layer.js`）
- `possible` 的要素（点、×、线、面）及其日期标签加类 `sam-observed-possible`，样式为降低不透明度（约 0.45），不改颜色、线宽、虚线。这样「已在范围内但日期未定」的东西看得见，又不会和确定的读成一样。
- 横幅：现有两行保留；给了 `research_date` 时，在日期那行后加「四类中日期未定 N 个」（N＝四类里 `possible` 的数目；为 0 时不加）。（2026-12-28 实现时由「其中日期未定」改：那一行前面的「可见 N 个」只数前锋，「其中」会被读成前锋里的数目。）
- 提示框（`<title>`）：现在只在 `schema_version === '0.2.0'` 时显示 `observed` 与 `derivation`，0.3.0 数据看不到。改为 0.2.0 及以后都显示；0.4.0 再加 `span=…; span_basis=…`。
- 样式仍由脚本注入的 `<style>` 提供，不动上游样式。

## 4. 迁移

### 4.1 现有文件不改
`fronts_place_anchor_v1`（0.2.0）、`fronts_bmap_georef_v2`（0.2.0）、`huanghe1938_bmap_v3`（0.3.0）原样保留，读取方照常接受，校验输出逐字不变。显示上的唯一变化：其中的多日区间按 §3.1 推成 `unspecified`，在区间头几天画成 `possible`（见 §8 D-a）。

仓库里现有的多日区间只有两条：v1 `hh1938-front-0625`、v2/v3 `front-0625-0628`，都是「25～28日」。

### 4.2 写入 0.4.0 时的换算规则（P1-9b 及以后照此）
1. 1 天的区间 ⇒ `span: single_day`、`span_basis: null`。
2. ≥2 天的区间 ⇒ 默认 `span: unspecified`、`span_basis: null`。要取 `some_day_within` 或 `throughout`，须由看过原图的读数步骤（P1-9a）写出依据，填进 `span_basis`；9b 不看图，不得自行升级。
3. `part_of_day` 不在 `as_written` 里的 ⇒ 回原读数核。已知的 `front-0625-0628` 应为 `null`（v2 生成器第 131 行：`len(key)==9` 时把 `0625-0628` 切成 `06.28`，原意是给 `0618-1500` 这类带时刻的段号用）。v2、v3 文件本身不改，在 v4 里改正。
4. 换算规则在本单用测试固定（§6 第 8 条），P1-9b 的生成器另写，不 import JS。

### 4.3 对 P1-9 草稿的连带修改
P1-9 §3.3 第 1 条写「前锋、决口从 v3 原样带入，测试断言去掉 `id`、`interpretation_id` 后逐字段相同」，与 §4 末条「前锋那条『25～28日』在 v4 里一起改」相互矛盾。本单在 P1-9 草稿里改为：去掉 `id`、`interpretation_id`、`observed.span`、`observed.span_basis` 后与 v3 逐字段相同，唯一例外是 `front-0625-0628` 的 `part_of_day` 由 `"06.28"` 改为 `null`。

## 5. 白名单

| 路径 | 允许的改动 |
|---|---|
| `scripts/sam/research_contract.js` | 按 §2 |
| `scripts/sam/validate_research.js` | 只为 §2 所需的最小修改（预计不用改） |
| `scripts/sam/validate_research.test.js`、`scripts/sam/research_layer_core.test.js` | 增加测试；文档同步检查的枚举名单加 `OBSERVED_SPANS` |
| `js/sam/research_layer_core.js`、`js/sam/research_layer.js` | 按 §3 |
| `docs/sam/CONTRACT.md` | 按 §2 同步（版本、兼容、枚举表、§2.2 原样句、告警） |
| `scripts/sam/fixtures/research_demo/demo_v04.geojson` | 新建（§7）；不改现有 demo |
| `docs/sam/tasks/P1-9_bmap_extents_all_dates_TASK.md` | 只按 §4.3 改 |
| `docs/sam/audit/P1-10_REPORT.md` | 新建 |
| `docs/sam/ROADMAP.md` | 同一棒的另一件事（第 6 项状态、P1-2／P1-3 改号、暂缓项拆分、记裁定），协调方的交接里点名要求；2026-12-28 验收后补记入本表 |
| `docs/sam/RELIGION_LAYER_PLAN.md` | 只改第 35 行旧号 P1-3 → P1-N；2026-12-28 Sam 同意「五处都修再合入」后补记 |

## 6. 测试（`node:assert`；每条都要能失败）
1. **旧版不变**：现有测试原样通过；四份 demo（`demo_synthetic`、`demo_fronts_v02`、`demo_v03`、`fixtures/contract/valid_draft`）和 `data/sam/huanghe1938/` 三份数据的 `validate_research.js` 输出，与改动前逐字相同（报告贴 diff）。
2. 0.3.0 的 `observed` 出现 `span` 或 `span_basis` ⇒ 只报 `E_UNKNOWN_KEY`。
3. 0.4.0：缺 `span` ⇒ `E_REQUIRED`；缺 `span_basis` ⇒ `E_REQUIRED`。
4. 0.4.0：`span: "daily"` ⇒ `E_ENUM`；`span_basis: 3` ⇒ `E_TYPE`。
5. 长度与 `span`：1 天＋`some_day_within` ⇒ `E_OBSERVED`；4 天＋`single_day` ⇒ `E_OBSERVED`；1 天＋`single_day` 通过；4 天的三种多日值各配合法依据通过。
6. 依据：`throughout`＋null ⇒ `E_OBSERVED`；`some_day_within`＋`"  "` ⇒ `E_OBSERVED`；`single_day`＋`"x"` ⇒ `E_OBSERVED`；`unspecified`＋null、`unspecified`＋`"x"` 都通过。
7. `W_PART_OF_DAY`：0.4.0 draft 出现告警、release 报 `E_RELEASE`；0.3.0 同样内容不告警。
8. 迁移：把 v3 复制一份，改成 0.4.0，按 §4.2 第 1、2 条补键 ⇒ 0 错误，且恰好一个 `W_PART_OF_DAY`，落在 `front-0625-0628`；再按第 3 条改 `part_of_day` ⇒ 0 告警。
9. `observedStateOn`：对 `single_day`、`throughout`、`some_day_within`、`unspecified`、无 `span` 的 4 天区间、无 `span` 的 1 天区间，分别取 06-24、06-25、06-27、06-28、06-29 逐一断言；`observed: null` 与 `river_course` 为 `unfiltered`；不给日期为 `unfiltered`。P1-7 的 `isObservedVisibleOn` 用例结果不变。
10. 胶水（DOM 桩）：`demo_v04` 带 `research_date=1938-06-26`：`some_day_within` 与 `unspecified` 的要素及标签带 `sam-observed-possible`，`throughout`、`single_day` 的不带；横幅有「四类中日期未定 2 个」；注入的 CSS 有 `.sam-observed-possible` 规则；0.3.0 与 0.4.0 数据的提示框都含 `observed [`，0.4.0 的含 `span=`。
11. 文档同步：CONTRACT.md 枚举表有 `OBSERVED_SPANS` 行且与导出一致；`SUPPORTED_SCHEMA_VERSIONS` 含 `0.4.0`；错误码表不变。
12. 变异自检两处，贴命令与失败输出，再逐字节恢复：(a) 去掉「1 天 ⇔ `single_day`」的检查，第 5 条须失败；(b) 让 `some_day_within` 自 `date_from` 起即为 `observed`，第 9 条须失败。

## 7. 演示数据 `demo_v04.geojson`
- `schema_version: 0.4.0`、`stage: draft`、`synthetic: true`，来源用现有合成来源 `demo_sources.json`。
- 至少：`single_day` 前锋点 1、`some_day_within` 前锋点 1（4 天）、`throughout` 范围线 1（`MultiLineString`，4 天）、`unspecified` 范围线 1（4 天）、`single_day` 决口 1。
- 坐标一眼人造（规则网格，小数全 0 或 5），在华北平原范围内，不取真实地名坐标；`span_basis` 写明是合成；`description` 写 "synthetic demo for v0.4 observed span mechanics, not historical"。
- 必须通过 `validate_research.js`：0 错误；告警只许有合成来源许可为 unknown 带来的 `W_LICENSE_UNKNOWN`（与 `demo_v03` 相同），不得有其他告警（附输出）。（2026-12-28 验收后由「0 告警」改为如实写法。）

## 8. 待 Sam 定（2026-12-28 已裁：D-a、D-b 均按建议）

| # | 事项 | 起草方建议 |
|---|---|---|
| D-a | 旧数据（0.2.0／0.3.0）的多日区间没有 `span`，显示时按 `unspecified` 处理（区间头几天画淡）。这会改变 v1、v2、v3 里「25～28日」前锋在 6 月 25–27 日的样子；不这样做，就只能让旧文件继续把它当作 25 日已确定 | 照 §3.1 按 `unspecified`：这是 R3 5c 指出的那种误读，旧文件也该避免 |
| D-b | `some_day_within`／`throughout` 必须带 `span_basis`（§2.2）。代价是 P1-9a 读数时要多写一句依据；好处是「更像持续」这类没有出处的判断进不了数据 | 照 §2.2 必填 |

**裁定（Sam，2026-12-28「都照建议」）**：D-a 采纳，旧数据多日区间一律按 `unspecified` 显示，§3.1 的实现不变；D-b 采纳，§2.2 的 `span_basis` 必填规则不变。

另：P1-9 草稿 §4 说图例「六月二十五日－二十八日」「更像持续」、前锋「更像其间某日」。这两句都是起草方的推测，本单不采用。× 号带也可能是「这几天里逐步淹到的地方」，那条外缘读作 `some_day_within` 也说得通。到底取哪个值，留给 9a 看图时按 §4.2 第 2 条定。

## 9. 执行方式与报告

本单由起草线程直接在分支上实现，不派 Codex。验收改由本频道另开的验收线程做，浏览器终验由 Sam 本机做（原定的本机主会话已归档）。理由：
- 改动面小（一个对象加两键、一个告警、一个纯函数、一个样式类），每条规则都有能失败的测试和两处变异自检兜底；
- Codex 只能在 Sam 本机派，而本机这几天要跑 9a 读图；v0.4 只要排在 9b 之前完成即可，在云端做掉能让两条线并行；
- 失去的是「起草者与执行者分开」这层独立核对。补救：任务单与实现分两次提交，验收仍由主会话做（含浏览器终验），不合格就退回，分支不合入 main。

报告 `docs/sam/audit/P1-10_REPORT.md`，按 AGENTS 三段式（交付物／验证结果／规格偏差），另答「单里给出的数与你实测有出入吗」。浏览器显示在云端验不了，写明「待主会话浏览器终验」，列建议 URL 与预期现象。

**完工标记**：最后一行写 `P1-10 DONE` 或 `P1-10 BLOCKED`。
