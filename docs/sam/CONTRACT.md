# 研究数据契约 v0.4.0

以 `scripts/sam/research_contract.js` 为准，两者冲突时改本文件。

本契约只定义可由研究图层读取前验证的数据，不包含真实历史数据；样例中的几何均为合成测试几何，不能作为史料或河道复原。

## 顶层与区域

数据集是 GeoJSON `FeatureCollection`，严格键为 `type`、`meta`、`features`。`meta` 的严格键为 `schema_version`（读取方接受 `0.1.0`、`0.2.0`、`0.3.0` 与 `0.4.0`；写入方只写 `0.4.0`）、`dataset_id`、`dataset_revision`、`region`、`stage`（`draft` 或 `release`）、`synthetic`、`description`。区域表的唯一机读位置是 `REGIONS`；当前仅 `cn`，bbox 为 `[70, 15, 140, 56]`。不得在别处把 `cn` 当作有效区域表。

`0.1.0` 完全按 v0.1 规则校验：本版新增键仍为 `E_UNKNOWN_KEY`，`Point`／`MultiPoint` 仍为 `E_GEOM_TYPE`，`flood_front` 仍为 `E_ENUM`。`0.2.0` 启用 v0.2 对象；`breach` 和 `flood_mainstream` 在 `0.1.0`、`0.2.0` 中报 `E_ENUM`。`0.2.0` 的 `flood_extent` 几何规则不变。`0.1.0`、`0.2.0`、`0.3.0` 的校验行为在 v0.4 中不变：`observed.span`、`observed.span_basis` 在这三版里报 `E_UNKNOWN_KEY`，`W_PART_OF_DAY` 不出现。

## 机器可读枚举

下表是契约模块导出的全部枚举；测试要求每行的值集合与对应导出完全一致。

| 导出 | 值 |
|---|---|
| `SUPPORTED_SCHEMA_VERSIONS` | `0.1.0`, `0.2.0`, `0.3.0`, `0.4.0` |
| `STAGES` | `draft`, `release` |
| `INTERVALS` | `half_open` |
| `ENDPOINT_STATUSES` | `known`, `open`, `unknown` |
| `FEATURE_TYPES` | `river_course`, `river_branch`, `flood_extent`, `flood_front`, `lake`, `wetland`, `canal`, `coastline`, `breach`, `flood_mainstream` |
| `EVIDENCE_MODES` | `attested`, `reconstructed`, `schematic`, `hypothesis` |
| `REVIEW_STATES` | `proposed`, `under_review`, `accepted`, `rejected`, `superseded` |
| `LICENSE_STATUSES` | `unknown`, `restricted`, `cleared` |
| `SOURCE_KINDS` | `original_map`, `editor_reconstruction`, `modern_baseline`, `text`, `dataset` |
| `ABSENT_REASONS` | `not_located`, `unknown_extent`, `restricted` |
| `SUPPORTS` | `geometry`, `dating`, `name`, `existence` |
| `GEOMETRY_TYPES` | `Point`, `MultiPoint`, `LineString`, `MultiLineString`, `Polygon`, `MultiPolygon` |
| `DERIVATION_METHODS` | `place_anchor`, `georef_affine`, `georef_polynomial`, `digitized_modern`, `manual_sketch` |
| `OBSERVED_SPANS` | `single_day`, `some_day_within`, `throughout`, `unspecified` |

## Feature 字段表

| 位置 | 必填字段 | 规则 |
|---|---|---|
| Feature | `type`, `id`, `geometry`, `properties` | `type` 为 `Feature`；`id` 全文件唯一。geometry 可为 null。 |
| properties | `region`, `feature_type`, `waterbody_id`, `segment_id`, `interpretation_id` | region 必须与 meta 一致；feature_type 为 `river_course`、`river_branch`、`flood_extent`、`flood_front`、`lake`、`wetland`、`canal`、`coastline`、`breach`、`flood_mainstream` 之一（后两类 v0.3 起）。`flood_front` 是某一观测时刻泛滥水边已到达的位置（Point、MultiPoint、LineString、MultiLineString 或 null）；它不是泛区范围（那是 `flood_extent`），两者不得互相推导。`flood_front` 若有其他非 null geometry 类型，报 `E_GEOM_FEATURE`。 |
| properties | `valid`, `original_dating`, `evidence_mode`, `review_state` | original_dating 为 string 或 null；evidence_mode 为 `attested`、`reconstructed`、`schematic`、`hypothesis`；review_state 为 `proposed`、`under_review`、`accepted`、`rejected`、`superseded`。 |
| properties | `dating_uncertainty`, `spatial_error`, `geometry_absent_reason`, `license_status` | 两个误差对象均有数值（或 null）和 reason（或 null），但不能同时 null；缺图理由为 null 或 `not_located`、`unknown_extent`、`restricted`；许可为 `unknown`、`restricted`、`cleared`。 |
| properties | `claims`, `supersedes` | claim 有唯一 `claim_id`、`source_id`、`supports`、`locator`；supports 只能为 `geometry`、`dating`、`name`、`existence`。supersedes 的每项必须命中传入 legacy inventory 的 `legacy_id`。 |
| v0.2–v0.4 properties | `observed`, `derivation` | 两键均必填、值可为 null；规则见下。v0.4 的 `observed` 另有 `span`、`span_basis`。 |

v0.2–v0.4 geometry 支持 `Point`、`MultiPoint`、`LineString`、`MultiLineString`、`Polygon`、`MultiPolygon`；v0.1 仅支持后四种。坐标为经度在前的两项有限数，全球范围为 [-180,180] / [-90,90]，并需在区域 bbox 内。线至少两点且没有连续重复点；面环至少四点、闭合、非相邻边不得相交；Multi 类型不得有零个部件。`MultiPoint` 至少一个点且不得有完全重复的点（`E_POINT_DUP`）。

## v0.4 观测区间的读法

v0.4 继承 v0.3 的全部规则。`observed` 非 null 时为严格对象 `{date_from, date_to, part_of_day, as_written, span, span_basis}`，六键都必填。

| `span` | 含义 | 区间长度 | `span_basis` |
|---|---|---|---|
| `single_day` | 观测落在一个公历日内，区间恰为 `[d, d+1)` | 恰 1 天 | 必须 null |
| `some_day_within` | 所述状态在区间内某一天开始成立，是哪一天不知道 | ≥2 天 | 非空字符串 |
| `throughout` | 所述状态在区间内每一天都成立 | ≥2 天 | 非空字符串 |
| `unspecified` | 区间 ≥2 天，但来源不足以分辨上两种 | ≥2 天 | 字符串或 null |

`span` 越界报 `E_ENUM`；`span_basis` 既非字符串也非 null 报 `E_TYPE`；区间长度与 `span` 不符，或 `span_basis` 违反上表（「非空」指去掉首尾空白后长度大于 0）报 `E_OBSERVED`。`span_basis` 写取值的依据（原图图例、备考或注记的哪一处，带页码或坐标）；凭不出依据就用 `unspecified`。

`span` 描述日期区间怎么读，不描述位置或范围的可靠程度；它与 `evidence_mode`、`dating_uncertainty` 分开保存，不得互相推导。

v0.4 的 `part_of_day` 是非空字符串而 `as_written` 不含它时，draft 报 `W_PART_OF_DAY` 告警，release 报 `E_RELEASE`：研究图层的标签会把它接在原文后面，原图并没有这样写。

旧版（0.2.0、0.3.0）数据没有 `span`。读取方显示时按区间长度推：1 天当 `single_day`，2 天以上当 `unspecified`。写入 0.4.0 时照同一规则补键；要取 `some_day_within` 或 `throughout`，须由看过原图的步骤写出依据。

## v0.3 要素类型与几何

- `breach`：堤防决口事件的位置。几何允许 `Point`、`MultiPoint`、null；`observed` 必须非 null。
- `flood_mainstream`：某次观测（侦察）所见泛区内主流的路线。几何允许 `LineString`、`MultiLineString`、null；`observed` 必须非 null。
- `flood_extent`：几何允许 `Polygon`、`MultiPolygon`、`LineString`、`MultiLineString`、null；`observed` 可为 null。不符合类型的几何报 `E_GEOM_FEATURE`。

`flood_extent` 的线几何只表示原图画出的边界段；不得据此补成面，也不得据此判断某地是否在泛区内。

`flood_front`（水边到达的位置）、`flood_extent`（浸水范围或其边界）、`flood_mainstream`（泛区内主流路线）、`breach`（决口）是四种不同的观测，不得互相推导。

v0.3 继承 v0.2 的观测与派生规则（v0.4 在其上加区间读法，见上节）；上述两类的 `observed: null` 报 `E_OBSERVED`。

## v0.2 观测与派生

`observed` 为 null 或严格对象 `{date_from, date_to, part_of_day, as_written}`。`date_from` 和 `date_to` 是 0001–9999 年内真实存在的公历 `YYYY-MM-DD` 日期，且是半开区间 `[date_from, date_to)` 的两端；单日 d 写为 `[d, d+1)`。`part_of_day` 是 string/null，保留原图时段写法；`as_written` 是原图日期写法的 string。`date_to` 必须大于 `date_from`。`flood_front` 的 `observed` 必须非 null。观测区间整体必须落在该 feature 的 `valid` 内：若 `from_status` 为 known，`date_from` 年份不得早于 `valid.from`；若 `to_status` 为 known，`date_to` 不得晚于 `valid.to` 年 1 月 1 日。unknown 或 open 的端点只跳过该端检查，不跳过另一已知端。日期格式/日期真实性/端点顺序/上述范围关系不合格都报 `E_OBSERVED`。

`derivation` 为 null 或严格对象 `{method, gcp_set_id, note}`。`method` 是 `DERIVATION_METHODS`；`gcp_set_id` 与 `note` 均为 string/null。`georef_affine` 和 `georef_polynomial` 必须给出 string `gcp_set_id`，否则 `E_DERIVATION`。v0.2–v0.4 的非空 geometry 若 `derivation: null`，draft 报 `W_NO_DERIVATION`；release 报 `E_RELEASE`。

来源文件是严格的 JSON 数组。每个来源都有 `source_id`（唯一）、`title`、`author_or_org`、`edition`（string/null）、`url`（string/null）、`source_kind`（`original_map`、`editor_reconstruction`、`modern_baseline`、`text`、`dataset`）、`license_status`、`accessed`（string/null）、`synthetic`（boolean）。

## 时段、证据与发布

研究数据一律使用半开区间 `[from, to)`，`interval` 必为 `half_open`。旧水系本已是半开区间。旧交通线 `CORRIDOR_DATA` 使用闭区间 `[a, b]`，导入时须换算为 `[a, b+1)`；`9999` 换为 `to_status: open` 与 `to: null`。没有公元 0 年：公元前 1 年是 `-1`，下一年是 `1`。known 端点必须是非零整数；open 或 unknown 端点必须为 null。

证据方式描述材料与重建方式，不等于置信度；审核状态描述流程位置；年代不确定性仅表达年代量化误差；空间误差仅表达空间量化误差。四者分别保存，防止把不同含义压缩成一个分数。无量化依据时误差数值为 null、并以 reason 说明原因。

`draft` 中无 claim 是 `W_NO_CLAIMS` 警告，未知许可是 `W_LICENSE_UNKNOWN` 警告。`release` 要求数据集 non-synthetic、每个 feature 为 accepted 且 cleared、每个 feature 有 dating claim、非空几何另有 geometry claim，且所有被引用来源均 cleared 且 non-synthetic。

## R1-07 裁定

- Feature 的 `id` 即 `geometry_id`，不另设 `geometry_id` 字段。
- 已知不存在、未调查、无权限、未加载四态属于覆盖层（数据集级）的显示状态；单个要素的 `geometry_absent_reason` 保持 `not_located`、`unknown_extent`、`restricted` 三值。
- 派生方法已在 v0.2 落地（触发条件：P0b 出现第一条真实几何）。审核记录继续推迟，触发条件不变；触发条件＝第一个要素由 `proposed` 走到 `accepted`。

## 错误优先级

坐标不是有限数或超出 WGS84 全球范围时，报告 `E_COORD`，并跳过该坐标的区域 bbox 检查；因此该坐标不再同时报告 `E_REGION_BBOX`。

## 错误码

| 错误码 | 含义 |
|---|---|
| `E_TOP_SHAPE` | 顶层不是具备 object meta 和 array features 的 FeatureCollection。 |
| `E_SCHEMA_VERSION` | schema_version 不在读取方支持的版本集合中。 |
| `E_REQUIRED` | 缺少必填键。 |
| `E_UNKNOWN_KEY` | 出现严格模式未定义的键。 |
| `E_TYPE` | 值的 JSON 类型不符合要求。 |
| `E_ENUM` | 枚举值越界。 |
| `E_REGION` | 区域未知或 feature region 不匹配。 |
| `E_DUP_ID` | feature、claim 或 source ID 重复。 |
| `E_INTERVAL` | 半开区间或端点状态/年份规则不成立。 |
| `E_NULL_REASON` | 误差数值/reason 同空，或数值为负/非有限。 |
| `E_GEOM_ABSENT` | geometry 与缺图理由不一致。 |
| `E_GEOM_TYPE` | 几何类型未获支持。 |
| `E_GEOM_FEATURE` | 要素使用了该类型不允许的非 null geometry。 |
| `E_EMPTY` | 坐标或 Multi 部件为空。 |
| `E_COORD` | 坐标不是两个有限数或越出全球坐标范围。 |
| `E_REGION_BBOX` | 坐标越出该区域 bbox。 |
| `E_LINE` | 线点数不足或连续重复。 |
| `E_POINT_DUP` | MultiPoint 含完全重复的点。 |
| `E_RING` | 面环点数不足或没有闭合。 |
| `E_SELF_INTERSECT` | 面环的非相邻边相交。 |
| `E_SOURCE_REF` | claim 引用不存在的 source_id。 |
| `E_LEGACY_REF` | supersedes 引用不存在的 legacy_id。 |
| `E_OBSERVED` | observed 的日期、半开区间、valid 年份关系不成立，或 flood_front、breach、flood_mainstream 未给观测时刻。 |
| `E_DERIVATION` | 派生方法要求的控制点集合标识缺失。 |
| `E_RELEASE` | release 限制不满足。 |

## 以后再加

- Name：P1-N（路线图子项，原编号 P1-3）出现名称用例且读取方能定义字段时再加。
- Event / Relation：人物或事件关联被实现时再加。
- Node / AccessRule / FlowObservation / Scenario：T1 出现样本需求时逐对象加入，而非预设空 schema。
