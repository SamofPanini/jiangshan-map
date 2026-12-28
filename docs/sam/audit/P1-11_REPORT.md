# P1-11｜P1 闭环「出处」：v3 出处清单、fail-closed 校验器、点选查看（云端部分）

- 执行：频道执行线程（Sam's Agent，Opus-5.5），2026-12-28；任务单 `docs/sam/tasks/P1-11_provenance_TASK.md`，从 `18af89e` 开分支 `sam/p1-11-provenance-i3mtvs`，未合入 main。
- Sam 裁定（2026-12-28「都照建议」，已记入任务单抬头）：D-P1 (a) 本单做点选查看；D-P2 (a) 档号与送付状日期等上传后核；D-P3 (a) 读数臂模型「按文档推定」。
- 本棒做了 11a（清单）、11b（校验器与测试）、11c（许可现状，读 JACAR 公开条款）、11g（界面），以及第二轮的 11d（Sam 2026-12-28「两件都做」后补做，§2.7）。11e、11f 待 Sam 把 D5 送付状页与 B 图 8 页传到 Drive。

## 1｜交付物清单

| 路径 | 内容 |
|---|---|
| `data/sam/huanghe1938/provenance_v3.json` | 新建。`sam-provenance/0.1` 清单：v3 的 15 个要素各一条；2 个来源、8 张页图、42 个读数臂（B 图读数 24、14日夕 描线 18）、9 处裁定、1 套控制点（26 点逐点链到地名表）、1 次生成。sha256 见 §2.9（第四轮：逐轴判据、26 点复核、同定层级；第三轮 `d1815e12…`，第二轮 `aefee331…`，第一轮 `09beb70a…`） |
| `scripts/sam/check_provenance.js` | 新建。fail-closed 校验器（§2.1） |
| `scripts/sam/check_provenance.test.js` | 新建。单 §9 必测 1–7 加反例；验收返工后共 48 项（§2.8） |
| `js/sam/research_layer_core.js` | 改（单 §6 白名单外，见 §3 第 6 条）。`parseResearchParams` 接可选 `research_provenance`；新增 `checkProvenanceManifest`、`provenanceFactText`、`provenanceSummary` |
| `js/sam/research_layer.js` | 改。带 `research_provenance` 时：取清单、核对它属于已加载的数据、给每个画出的要素加点击（点要素加透明圆、线要素加 16 px 透明描边作触控区）、状态面板显示所选要素的出处链与「关闭出处」按钮、URL 状态保留参数。不带该参数时行为与改动前相同 |
| `scripts/sam/research_layer_core.test.js` | 改。增 P1-11 一组断言（§2.2） |
| `docs/sam/tasks/P1-11_provenance_TASK.md` | 改抬头三行：状态、Sam 五项裁定、本棒执行范围（协调方点名要求记裁定） |
| `docs/sam/audit/P1-11_REPORT.md` | 本报告 |

清单由一次性生成脚本从仓库现有文件取值写成，脚本放在仓库外（白名单不含它）；两次生成逐字节相同。清单里每个事实值都带 `evidence`：仓库文件路径加一段必须在该文件里原样出现的文字（校验器逐条核），或公开网页地址加取用日，或 git 命令及其结论。

### 1.1 清单的形状（单 §4 之外补的约定）

- 链接 `{path, sha256, status}`，`present` 时校验器重算 sha256；`not_in_repo` 须有 `location` 与 `reason`。事实 `{value, status, reason, evidence}`；`conflict` 时 `value: null` 且 `candidates` 至少两条，各带出处。
- 「记了一个值但没核过」写 `not_investigated` 并保留该值（如档号 `C04121393700`），面板显示为「C04121393700 ［not_investigated］」。读数模型按 D-P3 写推定值，状态 `not_in_repo`（权威记录是本机运行文件，不在仓库），`reason` 注明「按文档推定，本机运行记录未核」。
- 许可四层挂在各自来源下：JACAR 来源记 `catalog`、`page_image`、`derived_geometry`，Wikidata 来源记 `gcp_coordinates`；每层带 `export_label`，交 P1-12 原样用作导出标注。校验器要求四层都有且各只记一次。
- 页图的 sha256 与 `input_run.log` 的 INPUT 行、B 图读数文件的 sha256 与同一日志逐条比对（单 §10 第 2 条的机械化）。控制点逐点比对：名称（直接相同，或在 `bmap_georef.py` 的 `ALIASES` 里有映射）、地名表序号与 `name_on_map`、`source_kind`、`source_url`、`checked_by_main_session`、经纬度与控制点文件完全相等；有非 Wikidata 来源即报错。验收返工后又加两组（§2.8）：控制点复核记录要与地名表、条目号和自身算术一致；每个页内位置要能在所引 claim 的 locator 原文里按原数值找到。
- 裁定条目指向文档并给一段锚文字，校验器核文字仍在文档里。

## 2｜验证结果（逐项）

### 2.1 校验器实跑

```
$ node scripts/sam/check_provenance.js --provenance data/sam/huanghe1938/provenance_v3.json --data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson
check_provenance: provenance data/sam/huanghe1938/provenance_v3.json sha256=09beb70a40091b0728a57c3d643877d55a3105afbb030fbb18bed473728eb5d7 features=15 sources=2 pages=8 arms=42 arbitrations=9 gcp_sets=1 builds=1
check_provenance: data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson sha256=3a76b592c2a53601928321f37e03756b089b9b2ded21676bb9fed71273f9ec97 features=15 dataset_id=sam-huanghe1938-bmap-v3 revision=r1-2026-11-10
check_provenance: mode p1 (not_investigated/conflict reported, not failed)
ring L1 present=5 not_in_repo=0 not_investigated=2 no_access=0 known_absent=2 conflict=1
ring L2 present=8 not_in_repo=8 not_investigated=16 no_access=0 known_absent=0 conflict=0
ring L3 present=45 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L4 present=111 not_in_repo=90 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L5 present=6 not_in_repo=0 not_investigated=26 no_access=0 known_absent=0 conflict=0
ring L6 present=28 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring license present=2 not_in_repo=0 not_investigated=2 no_access=0 known_absent=0 conflict=0
gcp bmap-r2-dedup points=26 wikidata=26 checked_by_main_session=4
gaps not_investigated=46 conflict=1
PROVENANCE OK
exit=0
```

`--require-complete` 对同一清单 exit 1、47 条 `E_INCOMPLETE`：控制点 Wikidata 复核 26、页图渲染方式 8、页图同一文件核对 8、档号 1、送付状日期 1（conflict）、来源 url 1、页图许可 1、衍生几何许可 1。这是预期结果，P1 通过不要求它过。（以上是第一轮 412c42a 的输出；最新一轮的输出见 §2.10。）

每个要素 L1–L6 都有链接，`gaps` 全空；L3 共 45 处页内位置，全部取自数据 `claims[].locator`，页号与页像素坐标已拆成机读字段。

### 2.2 测试

| 命令 | 结果 |
|---|---|
| `node scripts/sam/check_provenance.test.js` | exit 0，`check_provenance.test.js: 26 cases passed` |
| `node scripts/sam/research_layer_core.test.js` | exit 0，新增行 `PASS P1-11 provenance params, manifest/dataset match, summary text, click/tap selection, hit targets, close, URL state, bad manifest, off by default`，原有各行照旧 PASS |
| `node scripts/sam/validate_research.test.js` | exit 0 |
| `node scripts/sam/georef_core.test.js` | exit 0，`11 required assertions groups passed` |
| `node scripts/sam/hydro_inventory.test.js` | exit 0，`14 required cases passed` |
| `python3 -B scripts/sam/bmap_georef_test.py` | exit 0，`OK`（6 项） |
| `python3 -B scripts/sam/build_fronts_1938_bmap_v2_test.py` | exit 0，`OK`（9 项） |
| `python3 -B scripts/sam/fosizhi_zip_inventory_test.py` | exit 0，`OK`（5 项） |
| `python3 -B scripts/sam/build_huanghe1938_bmap_v3_test.py` | exit 1，`FAILED (failures=1)`：`test_repeat_and_g6_t2_ignored` 逐字节比对，差在浮点末位（`…277017` 对 `…277018`）。改动前（`git stash` 后）同样失败，属 P1-10 报告 §2.6 记过的跨机器问题，按协调方指示不作数，改以容差比对，见 §2.4 |
| `node scripts/sam/validate_research.js --data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson --sources data/sam/huanghe1938/fronts_sources.json --legacy-inventory docs/sam/audit/hydro_inventory.json` | exit 0，0 错误，17 条 `W_LICENSE_UNKNOWN`（与 P1-8 报告相同；数据未改） |
| `node scripts/validate_atlas.js` | exit 0，`✓ Jiangshan Atlas validation (full) passed in 17030.7 ms:`，末行 `  - 110 curated regional/rival regime profiles verified` |

必测项对照（单 §9）：1 合法通过、数据 sha256 不符失败；2 少要素、多要素、claim 不存在（另加「清单少列一个 claim」）各自失败；3 文件缺失、sha256 不符失败；4 非 present 缺 reason、conflict 只一个候选失败；5 悬空引用失败（臂、页的来源、控制点集三种）；6 未知参数、重复参数、缺参、缺值、读不到文件都 exit 2，同一输入两次输出逐字相同，开头一行报路径、sha256、条数；7 `--require-complete` 对真实清单失败，对只含 present／not_in_repo 的合成清单通过（测试同时断言合成清单里确有 not_in_repo）。另 9 条：读数文件与 input_run.log 不符、页图 sha256 不在日志、控制点坐标与地名表不符、点元数据与地名表不符、L3 空且无缺口说明、L3 空但有缺口说明则通过、缺许可层、证据锚文字不在文件里、未知键。

### 2.3 变异自检（必测 8）

去掉 `present` 链接的 sha256 比对，跑测试，确认失败，再恢复：

```sh
python3 -B -c 'import pathlib,subprocess,sys; p=pathlib.Path("scripts/sam/check_provenance.js"); original=p.read_bytes(); old=b"if (sha256(buffer) !== value.sha256) {"; assert original.count(old)==1; p.write_bytes(original.replace(old,b"if (false) {"))
try:
 r=subprocess.run(["node","scripts/sam/check_provenance.test.js"],capture_output=True,text=True); print("mutation_exit=",r.returncode); print("\n".join(x for x in (r.stdout+r.stderr).splitlines() if x.startswith("ok ") or "AssertionError" in x or "E_SHA_MISMATCH" in x)[:1500]); assert r.returncode!=0
finally: p.write_bytes(original)'
```

输出：`mutation_exit= 1`；`ok 1` 到 `ok 7` 之后在第 8 项（`present sha256 mismatch fails`）抛 `AssertionError [ERR_ASSERTION]`。恢复后重跑为 `check_provenance.test.js: 26 cases passed`。

### 2.4 生成器重跑（差距第 6 条）

用 P1-8 报告记的命令在云端重跑 v3 生成器，输出写到临时文件，末行 `features=15 loo_max_m=8215.54`。与仓库里的 v3 比：结构与全部非浮点值相同；145 个浮点值末位不同，最大差 1.42e-14 度（约 1.6 nm）。sha256 不同（`889c13cc…` 对 `3a76b592…`），逐字节相同只在原机成立，与 P1-10 报告 §2.6 一致。`git log` 查得：v3 数据、v3 生成器、它导入的 v2 生成器、全部输入（analysis、candidates、控制点集、jobs、trace14 的 18 份、v1）在 `43a336f`（2026-11-09）或更早入库，此后到 `18af89e` 都没改过。清单里 `generated_at_commit` 记 `43a336f030d8f9caf7a5cacfd2e90dc7406cba5d`，`reason` 写明是按「同一提交首次入库且其后无改动」认定，生成时的工作区状态本身没有记录。

### 2.5 读到的公开条款（11c）

JACAR「資料画像の利用について」（https://www.jacar.archives.go.jp/aj/www/doc/ ，2026-12-28 经 WebFetch 读取，工具注记为缓存副本、取得时间未知）。与本单有关的要点（概括，不转载）：

- 档号（レファレンスコード）以 A、B、C 开头分别对应国立公文書館、外務省外交史料館、防衛省防衛研究所。B 图来源记录的档号以 C 开头。
- 个人利用可自由下载、打印页图；论文引用推荐写件名、「JACAR(アジア歴史資料センター)Ref.」加 11 位档号、簿冊名与所藏馆，多页资料可加「第○○画像目」。
- 国立公文書館与外交史料馆的资料，二次利用原则上不设限制，须注明 JACAR 与所藏馆；防衛研究所提供的资料，登载于出版物或用于电视须先问所藏机关。
- 页面没有提到网站登载，也没有单列目录信息再分发的条款。

同日试取 JACAR 目录页（以档号为键的那一页）核档号，站点返回客户端错误；以档号检索也无结果。所以档号仍未核。

### 2.6 浏览器终验（云端无浏览器，留给 Sam 在 Mac 与 iPad 上看）

本机起 `python3 -m http.server 8765 --bind 127.0.0.1 --directory <仓库根>`，切到本分支，打开：

1. `http://127.0.0.1:8765/?research=data/sam/huanghe1938/huanghe1938_bmap_v3.geojson&research_sources=data/sam/huanghe1938/fronts_sources.json&research_provenance=data/sam/huanghe1938/provenance_v3.json`，年份拨到 1938。预期：右下状态面板多一行「点选（或轻触）一个研究要素查看出处」；点任一前锋点、决口叉或 14日夕 线（线的触控区约 16 px 宽），面板列出档案与档号（带［not_investigated］）、送付状日期「冲突：1939-07-07／昭和十四年十月七日（1939-10-07）（不择一）」、页、页内位置数、读数份数与模型（注「按文档推定」）、裁定文档与节、配准（「bmap-r2-dedup，poly2，留一最大 8215.54 m；控制点 26 个，主会话核过 4 个；坐标与 Wikidata 条目一致 26 个（抄录核对，不等于地名同定）」，下一行「同定层级：今乡镇级单位 24、今地级市等包含单位 2（条目是哪一级现代单位；与 1938 年聚落的对应沿用地名表）」）、生成器与 `@43a336f`、四层许可；按「关闭出处」回到提示行；拖动或缩放地图后选择保持。iPad 竖屏上轻触同样生效，面板过长时可在面板内滚动。
2. 同一地址去掉 `&research_provenance=…`：面板与改动前一样，没有出处行，点要素没有反应。
3. 只留 `?research_provenance=data/sam/huanghe1938/provenance_v3.json`：左下或面板显示「研究图层未启用／配置错误」。

两点要请 Sam 留意：一是轻触时地图本身的拖动手势会不会吞掉点击（模拟测试看不出）；二是线上的透明触控区会不会挡住其下的上游要素提示。若有，告诉我，我收窄触控区或改用长按。

### 2.7 控制点对 Wikidata 逐点复核（11d）

第二轮（Sam 2026-12-28「两件都做」）复核了地名表未记主会话核过的 22 点；第四轮（Sam 同日「都照建议」）把判据收紧为逐轴 0.5″，并把主会话核过的 4 点（底閣、常營集、扶溝、槐店，表中＊）一并复核，26 点都有记录。做法：逐一取 Wikidata 条目的机读数据（`Special:EntityData/<QID>.json`，只读，每次间隔 1–3 秒；第二轮途中 5 次被限流，等 8–20 秒后重取成功），读 P625 坐标与 P31 类型，与控制点文件里的坐标比较。22 点的原始数据取于第二轮，4 点取于第四轮，lastrevid 都记在表里，4 点的 lastrevid 与验收记录 §5.3 的抽查相同。

判据（Sam 裁定，验收 §5.4）：仓库坐标多数是按整角秒取整的十进制值，抄录无误时逐轴差最多 0.5″，所以纬、经两轴之差各 ≤0.5″＋0.01″ 记一致，否则记不符。大圆距离只作参考。

结果：26 点全部一致，单 §10「3 点以上不符即停」未触发。每个条目都只有一条 P625（rank normal），没有重定向，条目号与地名表 `source_url` 一致。逐轴最大差：纬向 0.448″，经向 0.500″（南曹集，正好落在取整上界）；大圆距离最大 15.6 m（崔橋）。控制点坐标本身没改。

这是**抄录核对**：它证明地名表把 Wikidata 的坐标抄对了，不证明条目就是 1938 年图上那个地方。后者见同定层级（末列，规则在表下）。

| 地名 | QID | 条目（P31） | lastrevid | Wikidata P625 | 仓库值 | Δ纬（″） | Δ经（″） | 距离（m） | 同定层级 |
|---|---|---|---|---|---|---|---|---|---|
| 中牟 | Q13675699 | 青年路街道（街道） | 2526583198 | 34.73109, 114.0254595 | 34.73109, 114.02546 | 0.000 | 0.002 | 0.0 | successor_unit |
| 南曹集 | Q10908122 | 南曹乡（乡） | 2580999788 | 34.29164, 114.20125 | 34.29166667, 114.20138889 | 0.096 | 0.500 | 13.1 | successor_unit |
| 呂潭 | Q10918408 | 吕潭乡（乡） | 2581002140 | 34.10685, 114.49614 | 34.10694444, 114.49611111 | 0.340 | 0.104 | 10.8 | successor_unit |
| 周家口 | Q198061 | 周口市（地级市、大城市） | 2575882283 | 33.62502, 114.6418 | 33.625, 114.64166667 | 0.072 | 0.480 | 12.5 | containing_unit |
| 圃田集 | Q10926336 | 圃田乡（街道） | 2526555773 | 34.7399, 113.81801 | 34.74, 113.81805556 | 0.360 | 0.164 | 11.9 | successor_unit |
| 太康 | Q10929324 | 阳夏街道（街道） | 2526556407 | 34.065555555556, 114.86277777778 | 34.06555556, 114.86277778 | 0.000 | 0.000 | 0.0 | successor_unit |
| 尉氏 | Q10929418 | 两湖街道（街道） | 2526556521 | 34.41185, 114.19774 | 34.41194444, 114.19777778 | 0.340 | 0.136 | 11.1 | successor_unit |
| 崔橋 | Q11053848 | 崔桥镇（镇） | 2523419488 | 34.21432, 114.5648 | 34.21444444, 114.56472222 | 0.448 | 0.280 | 15.6 | successor_unit |
| 常營集 | Q11060479 | 常营镇（镇） | 2523420005 | 34.11739, 114.61212 | 34.1175, 114.61222222 | 0.396 | 0.368 | 15.4 | successor_unit＊ |
| 底閣 | Q13693235 | 邸阁乡（乡） | 2581027949 | 34.3589, 114.46383 | 34.35888889, 114.46388889 | 0.040 | 0.212 | 5.5 | successor_unit＊ |
| 扶溝 | Q10929445 | 桐丘街道（街道） | 2526556543 | 34.05916, 114.38576 | 34.05916667, 114.38583333 | 0.024 | 0.264 | 6.8 | successor_unit＊ |
| 新安 | Q11082280 | 新安集镇（镇） | 2523424254 | 33.3547, 115.18921 | 33.35472222, 115.18916667 | 0.080 | 0.156 | 4.7 | successor_unit |
| 新站 | Q11083966 | 新站镇（镇） | 2523425032 | 33.54754, 114.84738 | 33.5475, 114.8475 | 0.144 | 0.432 | 12.0 | successor_unit |
| 曲興集 | Q11090585 | 曲兴镇（镇） | 2523426333 | 34.83462, 114.67545 | 34.83472222, 114.67555556 | 0.368 | 0.380 | 14.9 | successor_unit |
| 杞縣 | Q10929458 | 金城街道（街道） | 2526556563 | 34.55064, 114.76878 | 34.55055556, 114.76888889 | 0.304 | 0.392 | 13.7 | successor_unit |
| 槐店 | Q11120620 | 槐店回族镇（镇） | 2535258484 | 33.3831, 115.07315 | 33.38305556, 115.07305556 | 0.160 | 0.340 | 10.1 | successor_unit＊ |
| 水寨集 | Q11129810 | 水寨街道（街道） | 2526572049 | 33.4493447, 114.9014572 | 33.449345, 114.90145694 | 0.001 | 0.001 | 0.0 | successor_unit |
| 清河驛 | Q13965907 | 清河驿乡（乡） | 2581034609 | 33.81104, 114.66626 | 33.81111111, 114.66638889 | 0.256 | 0.464 | 14.3 | successor_unit |
| 睢縣 | Q10929327 | 城关回族镇（镇） | 2523412028 | 34.4262, 115.06731 | 34.42611111, 115.06722222 | 0.320 | 0.316 | 12.7 | successor_unit |
| 蘭封 | Q10929368 | 兰阳街道（街道） | 2526556492 | 34.83367, 114.81517 | 34.83361111, 114.81527778 | 0.212 | 0.388 | 11.8 | successor_unit |
| 西華 | Q11087397 | 昆山街道（街道） | 2526568011 | 33.787723, 114.5291854 | 33.78772306, 114.529185 | 0.000 | 0.001 | 0.0 | successor_unit |
| 通許 | Q10929535 | 咸平街道（街道） | 2526556678 | 34.47695, 114.47185 | 34.47694444, 114.47194444 | 0.020 | 0.340 | 8.7 | successor_unit |
| 錢店 | Q13977217 | 钱店镇（镇） | 2523449613 | 33.55999, 115.13765 | 33.56, 115.13777778 | 0.036 | 0.460 | 11.9 | successor_unit |
| 開封 | Q208471 | 开封市（地级市、大城市） | 2589437930 | 34.795, 114.345 | 34.795, 114.345 | 0.000 | 0.000 | 0.0 | containing_unit |
| 陳州 | Q10929326 | 淮宁街道（街道） | 2526556410 | 33.7321, 114.88244 | 33.73222222, 114.8825 | 0.440 | 0.216 | 14.7 | successor_unit |
| 陳留 | Q2962659 | 陈留镇（镇） | 2523463937 | 34.67102, 114.52907 | 34.67111111, 114.52916667 | 0.328 | 0.348 | 13.4 | successor_unit |

**同定层级**（Sam 裁定单列，验收 §5.5 的建议）：清单每个控制点多一项 `identity`，按条目 P31 机械归类：含地级市 → `containing_unit`（包含图上聚落的更大单位）；只含乡、镇、街道 → `successor_unit`（今乡镇级单位，地名表记其对应图上聚落或旧城关镇）；其余 → `unresolved`。结果 2 点 `containing_unit`（周家口 → 周口市、開封 → 开封市，二者也带「大城市」类），24 点 `successor_unit`，没有 `unresolved`，也没有 `same_settlement`（没有一个条目本身就是那个聚落，都是行政单位）。每点同时记条目标签、「坐标是该单位在 Wikidata 的代表点，不是经核实的 1938 年聚落中心」这句含义说明、地名表的出处（序号、modern_name、是否主会话核过）；同定带来的空间偏移按 AGENTS §4 留 `null` 并写原因，不并入抄录差与留一误差。层级只说明条目是什么单位，图上聚落与该单位的对应仍沿用地名表，本单没有重判；地名表对周家口、開封的 `ambiguity` 仍写「なし」，没有改（地名表在白名单外）。

### 2.8 验收返工（R-1～R-4，第三轮）

验收记录在 `sam/p1-11-acceptance-j4vaa5` 的 `docs/sam/audit/P1-11_acceptance.md`（验的是 `be4e803`，评 B、小修）。按 R-1～R-4 修；判据（1″ 还是逐轴 0.5″）与地名同定的标法按协调方指示不动，等 Sam 定；R-5（主会话 4 点复核进清单）是可选项，这轮没做。

- **R-1** 校验器核控制点复核记录：`value` 严格八键；`qid` 必须等于 `source_url` 末段，且证据里有该条目的网址；`repo_lat/lon` 必须与地名表该条逐位相同；`diff_m` 由两组坐标按同一球半径（6371008.8 m）重算，差不超过 0.1 m；`verdict` 必须与判据一致。判据仍是「大圆距离 ≤31 m」，写成校验器里的常量 `RECHECK_MATCH_M`（第四轮按 Sam 裁定改为逐轴判据，见 §2.9）。新错误码 `E_RECHECK`。
- **R-2** 校验器核页内位置：每个 locator 的页号与 (x, y) 必须能在 `from` 指向的那条数据 claim 的 `locator` 原文里找到（`p06 (664.0,661.7)` 与 `p06 注记 (842,811)` 两种写法），数值按原文比，差 1e-4 像素也不放过。新错误码 `E_LOCATOR_TEXT`。
- **R-3** 测试从 26 项加到 48 项：补上验收 §5.2 存活的 8 个变异各一条（事实缺 reason、冲突择值、非 Wikidata 单独触发、只删一层许可、locator 指向他页、裁定锚文字、`not_in_repo` 缺 location、路径穿越，另加证据路径穿越）；R-1 八条（含「如实记录的 mismatch 应通过」）；R-2 四条；真实清单上的四种篡改（`diff_m`、`repo_lat`、`qid`、locator x）各自失败。原「缺许可层」一条保留并改名为「license 清空」，另加只删 `page_image` 一层的用例。
- **R-4** 文字：清单里 3 处「报告 §2.3」改为 §2.5（清单 sha256 随之变为 `d1815e12…`）；任务单抬头 11d 一句改为第二轮已做；§3 补第 6 条（`research_layer_core.js` 在白名单外）；面板配准一行改为「坐标与 Wikidata 条目一致 N 个（抄录核对，不等于地名同定）」，只数 `verdict: match` 的点。

变异检查：在 `git archive` 出的副本上用验收方的 `mutants.py`（20 个变异）跑，结果 `killed 20/20`；另对这轮新加的检查自写 8 个变异（关掉 qid、证据网址、仓库坐标、距离重算、判定、键检查、locator 原文、locator 页号比较），`killed 8/8`。

第三轮实跑：校验器 `PROVENANCE OK`（清单 sha256 `d1815e120b55f3e5174be889c22de2d12afdca7c7dde7b6e5fd1ded2a7b4a8d9`，L5 `present=28 not_investigated=4`），`--require-complete` 仍为 25 条；`check_provenance.test.js` exit 0「48 cases passed」；`research_layer_core.test.js`、`validate_research.test.js`、`georef_core.test.js`、`hydro_inventory.test.js` 都 exit 0；Python 三套 exit 0，`build_huanghe1938_bmap_v3_test.py` 仍是那条旧的跨机器浮点失败；`validate_research.js` 对 v3 exit 0；`node scripts/validate_atlas.js` exit 0，`✓ Jiangshan Atlas validation (full) passed in 18909.4 ms:`。

### 2.9 Sam 三项裁定的落实（第四轮）

Sam 2026-12-28「都照建议」（经协调方转达，原话附在转达里）：

1. **判据收紧为逐轴 0.5″**。校验器常量改为 `RECHECK_MATCH_ARCSEC = 0.5 + 0.01`，复核记录加 `dlat_arcsec`、`dlon_arcsec` 两键，校验器由两组坐标重算两轴角秒差（容差 0.001″），`verdict` 必须是「两轴都 ≤0.51″ 才 match」；`diff_m` 仍重算核对，只作参考。26 点按新判据重跑，全部 match（§2.7 表）。
2. **单列同定层级**。每个控制点加 `identity`（§2.7 表下说明）。校验器核：层级必须与条目 P31 按规则推出的一致（含地级市 → `containing_unit`，只含乡镇街道 → `successor_unit`，其余 → `unresolved`）；`unresolved` 必须配 `not_investigated`，其他层级配 `present`；空间偏移为 `null` 时必须写原因；证据里必须有该条目的网址。新错误码 `E_IDENTITY`。控制点坐标、地名表都没改。面板加一行同定层级的计数。
3. **ROADMAP 第 6 项**改写「P1-11 云端部分已验收，原件两环（JACAR 档号、送付状日期）待补」，§1 裁定表与修订记录各补一行。合入 main 由验收线程复核这次小改后做，本线程不合。

测试 48 → 64 项：逐轴判据 6 条（含「距离不到 14 m 但一轴 0.54″ 仍判不符」「0.5076″ 在容差内判符」）、同定层级 10 条、真实清单 1 条（周家口与開封是 `containing_unit`、24 点 `successor_unit`、26 点 match，改层级或改角秒差都失败）。变异检查：验收方 `mutants.py` 20/20 被抓住；对第三、四轮新加检查自写 16 个变异（含「判据放宽回 1″」「同定层级规则关掉」「identity 改成可选键」），16/16 被抓住。

第四轮实跑：见 §2.10。

### 2.10 第四轮实跑

```
$ node scripts/sam/check_provenance.js --provenance data/sam/huanghe1938/provenance_v3.json --data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson
check_provenance: provenance data/sam/huanghe1938/provenance_v3.json sha256=83805b9b25882025b95104f4241ed370d3d6eb4dc2c23708c10a29d33ab28afa features=15 sources=2 pages=8 arms=42 arbitrations=9 gcp_sets=1 builds=1
check_provenance: data data/sam/huanghe1938/huanghe1938_bmap_v3.geojson sha256=3a76b592c2a53601928321f37e03756b089b9b2ded21676bb9fed71273f9ec97 features=15 dataset_id=sam-huanghe1938-bmap-v3 revision=r1-2026-11-10
check_provenance: mode p1 (not_investigated/conflict reported, not failed)
ring L1 present=5 not_in_repo=0 not_investigated=2 no_access=0 known_absent=2 conflict=1
ring L2 present=8 not_in_repo=8 not_investigated=16 no_access=0 known_absent=0 conflict=0
ring L3 present=45 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L4 present=111 not_in_repo=90 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L5 present=58 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring L6 present=28 not_in_repo=0 not_investigated=0 no_access=0 known_absent=0 conflict=0
ring license present=2 not_in_repo=0 not_investigated=2 no_access=0 known_absent=0 conflict=0
gcp bmap-r2-dedup points=26 wikidata=26 checked_by_main_session=4
gaps not_investigated=20 conflict=1
PROVENANCE OK
exit=0
```

`--require-complete`：exit 1，21 条 `E_INCOMPLETE`（页图渲染 8、页图同一文件 8、档号 1、送付状日期 1、来源 url 1、页图许可 1、衍生几何许可 1），控制点那 4 条已清。`check_provenance.test.js` exit 0「64 cases passed」；`research_layer_core.test.js`、`validate_research.test.js`、`georef_core.test.js`、`hydro_inventory.test.js` 都 exit 0；Python 三套 exit 0，`build_huanghe1938_bmap_v3_test.py` 仍是那条旧的跨机器浮点失败；`validate_research.js` 对 v3 exit 0；`node scripts/validate_atlas.js` exit 0，`✓ Jiangshan Atlas validation (full) passed in 13123.3 ms:`。

## 3｜规格偏差

1. **11d 先缓后做**。第一轮因单 §7 与协调方「不自行大批联网核坐标」的指示有张力，只标了状态；Sam 2026-12-28「两件都做」后第二轮补做，结果见 §2.7。复核用 Wikidata 的机读数据接口而非条目网页，取的是同一份 P625。判据起初是我自定的「≤1 角秒（31 m）」，Sam 2026-12-28 裁定收紧为逐轴 ≤0.5″＋0.01″（§2.9）。
2. **页图许可与衍生几何许可写 `not_investigated`，不写 unknown 了事**。条款已读，但防卫研究所资料的网站登载要问所藏机关，没人问过；而且「所藏为防卫研究所」是从未核的档号前缀推出来的。
3. **任务单抬头改了几行**，白名单外；是协调方点名要求记裁定（第一轮三行，第四轮加记 Sam 的三项裁定）。`docs/sam/ROADMAP.md` 第 6 项与修订记录各改一处，也在白名单外，是 Sam 裁定第 3 条点名要求的文字。
4. **清单格式的补充约定**（§1.1）：单 §4 没规定「记了值但未核」的写法、许可层挂在哪里、证据怎么写成可机械核对的形式，我按上面的方式定了，校验器按此执行。若要改，改的是清单与校验器两处，不涉数据。
5. **点选查看的出错处理**：清单文件取不到时，按现有研究图层的 fail-closed 做法整层报「加载失败」；清单与数据对不上（数据集 id、修订号、要素集合）时，地图照常显示，只在面板写「出处清单不可用」，点击无反应。浏览器端不重算 sha256，完整核对交校验器。
6. **`js/sam/research_layer_core.js` 在单 §6 白名单外**。§6 只列了 `research_layer.js` 与它的测试；参数解析与三个纯函数放进 core，是为了和现有研究图层一样能在 Node 里直接测，界面胶水仍在 `research_layer.js`。不带 `research_provenance` 时 core 的既有函数行为不变（原有测试照旧通过）。第一轮漏报，验收 R-4 指出后补记。
7. 未改：`fronts_sources.json` 与三份黄河数据、契约、`index.html`、上游代码。

## 4｜七处差距的处理

| # | 差距 | 本棒处理 | 状态 |
|---|---|---|---|
| 1 | 档号未核 | 清单记 `C04121393700`，状态 `not_investigated`，写明按题名对应、PDF 内未见编码、JACAR 目录页取不到 | 待原件（D5 送付状页上传后核） |
| 2 | 送付状日期冲突 | `conflict`，两个候选各带出处（来源记录与 P0b-7 表 B 行写 1939-07-07；P0b-6 §3 写昭和十四年十月七日），不择一 | 待原件 |
| 3 | 读数臂模型无机读记录 | 按 D-P3 写推定值：B 图读数 t＝gpt-6.1-terra、a／b＝gpt-6.1-sol 两遍（依据 P0b-8 开头与 §3 表的「Terra／Sol a／Sol b」）；描线 t1／t2＝gpt-6.1-terra 两遍、s1＝gpt-6.1-sol（依据 P1-8 任务单 §1.2）。B 图读数的 prompt 与 schema 不在仓库，位置记为本机 `~/codex-claude-runs/jsm/` 下（推定，子目录未记）；描线的 prompt 模板与 schema 在仓库，已链上 | 已落实（推定并注明）；发布前回本机核 |
| 4 | 裁定只有文字 | 9 处裁定建成可引用条目（P0b-8 §3；P1-5 §2、§3、R2-1、R2-2、R2-3；P1-8 §1.2、§1.3；P1-10 D-a），每个要素按类型挂上，锚文字由校验器核 | 已落实 |
| 5 | 控制点核对率 | 26 点逐点链到地名表（22 点同名、4 点经 `ALIASES`：中牟縣、尉氏縣、新安集、通許縣），坐标、来源、核对标记与地名表逐项一致，全部为 Wikidata；主会话核过 4 点（底閣、常營集、扶溝、槐店）；26 点对 Wikidata 复核按逐轴 0.5″ 判据全部一致（§2.7）；每点另记同定层级：2 点今地级市、24 点今乡镇级单位 | 已落实 |
| 6 | 生成时代码版本 | `generated_at_commit` 记 `43a336f` 并写明认定依据；重跑以容差比对（§2.4） | 已落实 |
| 7 | 许可三层无记录 | 清单里分四层各记现状、理由与导出标注；契约没有「原图文件许可」位置这一点未改契约（白名单外），清单承担这一层 | 已落实到清单；页图与衍生几何许可待问所藏机关（待 Sam） |

## 5｜单里给出的数与实测有出入吗

- 「主会话核过 4 点」：相符（底閣、常營集、扶溝、槐店）。地名表全表有 5 条核过，第 5 条「太和」不在这 26 点里。
- 「26 点按名称都能对到地名表」：只有 22 点名称直接相同，另 4 点要经 `bmap_georef.py` 的 `ALIASES` 才对得上。
- 「145 个浮点值末位不同」：相符，最大差 1.42e-14 度。
- 「22 点未核」：相符；第二轮已核，第四轮连同主会话 4 点共 26 点按逐轴判据核过，逐轴最大差 0.500″（南曹集经向）。
- 留一误差：单 §1 说从 `analysis.json` 取值，但该文件里 poly2 留一最大是 8606.22 m（40 个未去重控制点）；数据用的 8215.54 m 是生成器对 26 点去重集实时算的（P1-8 生成命令末行），两者不是同一集合。清单记 8215.54 并注明这一区别。
- `input_run.log` 记的 24 份读数与 8 张页图的 sha256：24 份读数与仓库文件逐一相符；页图不在仓库，只能比对清单与日志自洽，同一文件核对等上传（11f）。

## 6｜需要 Sam 定或动手的事

1. 把 D5 送付状所在页和 B 图 8 页传到 Drive（D-P2 已定）。到了我核档号、定送付状日期，并逐页算 sha256 与日志比对。
2. 页图与衍生几何的转载许可要问防衛省防衛研究所（问之前先等档号核实）。这件事要你本人出面，P1-12 导出期间按清单的 `export_label` 标「许可未定、页图不附」。

P1-11 BLOCKED
