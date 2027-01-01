# U2｜固定上游水系 inventory 对账

旧 SHA dda2fd2；新上游 d138671。原清单和 accepted provenance 不改。按 legacy_id（含几何、时间及字段 fingerprint）精确对照，同 ID 仅表示机械一致，史证仍另核。所有旧不匹配项 HOLD；不把相同名称或时间当 ID 迁移。

|类别|旧|新|同ID同索引|同ID移位|旧不匹配|新增不匹配|
|---|---:|---:|---:|---:|---:|---:|
|river|194|198|140|40|14|18|
|lake|62|62|62|0|0|0|
|label|67|97|60|7|0|30|

## 14 条旧河流未匹配（逐项候选，不授权替代）

|旧 ID / 原范围|原时间范围|新候选（同名及同 appear/vanish）|判定|
|---|---|---|---|
|river::816b81bdeb75（index 140，bbox 120.59,31.13,121.56,31.38）|None–None|无同名同时间的未匹配新项|removed或改时界/HOLD|
|river:Hai:e7309d9eb7a1（index 151，bbox 117.03,38.96,117.71,39.33）|None–None|无同名同时间的未匹配新项|removed或改时界/HOLD|
|river:Huang:995ee3b69851（index 155，bbox 96.16,33.19,111.26,40.67）|None–None|river:Huang:73d7c159f857（index 158，bbox 96.16,33.19,111.44,40.67）；river:Huang:7aca8e26d2fe（index 164，bbox 110.27,34.57,113.1,35.09）|changed候选/HOLD|
|river:Huang:754a2dd8dceb（index 161，bbox 110.27,34.57,113.87,35.09）|None–None|river:Huang:73d7c159f857（index 158，bbox 96.16,33.19,111.44,40.67）；river:Huang:7aca8e26d2fe（index 164，bbox 110.27,34.57,113.1,35.09）|changed候选/HOLD|
|river:Huang:578a13a5f4d1（index 162，bbox 113.87,34.85,117.48,38.98）|None–11|river:Huang:3801911b93ee（index 165，bbox 113.1,34.89,117.48,38.98）|changed候选/HOLD|
|river:Huang:8ce628579d2b（index 163，bbox 113.87,34.85,118.88,37.82）|11–1048|river:Huang:bf3fd4d417f5（index 166，bbox 113.1,34.89,118.09,37.56）|changed候选/HOLD|
|river:Huang:b97bb865b483（index 164，bbox 113.87,34.85,117.52,39.06）|1048–1194|river:Huang:a92a36e32ddf（index 167，bbox 113.1,34.89,117.52,39.06）|changed候选/HOLD|
|river:Huang:f0981e7773ba（index 166，bbox 113.87,33.29,120.22,34.86）|1194–1855|river:Huang:347008826bfc（index 169，bbox 113.1,33.29,119.95,34.95）|changed候选/HOLD|
|river:Huang:84327c8013cf（index 168，bbox 113.87,34.85,119.03,37.82）|1855–None|river:Huang:0fce57fc0d17（index 171，bbox 113.1,34.85,119.03,37.82）|changed候选/HOLD|
|river:Ji:e48052811063（index 169，bbox 114.85,35.18,118.95,37.72）|None–1855|无同名同时间的未匹配新项|removed或改时界/HOLD|
|river:Yangtze Estuary:3b8b95ad62a6（index 171，bbox 119.61,31.39,121.92,32.2）|None–None|river:Yangtze Estuary:bcbe7b10b59e（index 175，bbox 119.61,31.75,121.15,32.2）|changed候选/HOLD|
|river:Huai:09946cb0fddb（index 172，bbox 117.76,33.03,120.22,34.26）|None–1194|river:Huai:6f69ce6cead3（index 176，bbox 117.76,33.03,119.49,34.08）|changed候选/HOLD|
|river:Wei:c6c3a2921de0（index 173，bbox 104.2,34.2,110.27,35.12）|None–None|river:Wei:8015114b6457（index 177，bbox 104.2,34.2,110.27,35.12）|changed候选/HOLD|
|river:Luo:ea478dcc71c4（index 177，bbox 110.18,34.01,113.02,34.83）|None–None|river:Luo:bc496f9181a2（index 181，bbox 110.18,34.01,113.02,34.85）|changed候选/HOLD|

上游变更线索（非历史来源）：#558 1ca7403，#716 0983a64 黄河/济水，#310 7f2fc4a、#320 3a59241、#326 fd84e96 岸线与河口；固定源 js/china_geo_data.js。具体 14 条的历史语义须独立核验。

## 18 条新河流未匹配（新增候选）

- river::1b44d5eeba5b（index 140，bbox 120.59,31.13,121.38,31.33）；时间 None–220
- river::f71eb986cf74（index 141，bbox 120.59,31.13,121.56,31.38）；时间 220–None
- river:Hai:6cf03ef92d3c（index 152，bbox 117.03,39.01,117.48,39.33）；时间 None–1128
- river:Hai:f0601ce022e8（index 153，bbox 117.03,39,117.56,39.33）；时间 1128–1855
- river:Hai:4d27b346e8c9（index 154，bbox 117.03,38.96,117.71,39.33）；时间 1855–None
- river:Huang:73d7c159f857（index 158，bbox 96.16,33.19,111.44,40.67）；时间 None–None
- river:Huang:7aca8e26d2fe（index 164，bbox 110.27,34.57,113.1,35.09）；时间 None–None
- river:Huang:3801911b93ee（index 165，bbox 113.1,34.89,117.48,38.98）；时间 None–11
- river:Huang:bf3fd4d417f5（index 166，bbox 113.1,34.89,118.09,37.56）；时间 11–1048
- river:Huang:a92a36e32ddf（index 167，bbox 113.1,34.89,117.52,39.06）；时间 1048–1194
- river:Huang:347008826bfc（index 169，bbox 113.1,33.29,119.95,34.95）；时间 1194–1855
- river:Huang:0fce57fc0d17（index 171，bbox 113.1,34.85,119.03,37.82）；时间 1855–None
- river:Ji:187be3fc0bbc（index 172，bbox 112.45,34.88,118.14,37.5）；时间 None–1128
- river:Ji:64ab721a8d22（index 173，bbox 116.05,35.58,118.46,37.68）；时间 1128–1855
- river:Yangtze Estuary:bcbe7b10b59e（index 175，bbox 119.61,31.75,121.15,32.2）；时间 None–None
- river:Huai:6f69ce6cead3（index 176，bbox 117.76,33.03,119.49,34.08）；时间 None–1194
- river:Wei:8015114b6457（index 177，bbox 104.2,34.2,110.27,35.12）；时间 None–None
- river:Luo:bc496f9181a2（index 181，bbox 110.18,34.01,113.02,34.85）；时间 None–None

新古海域9项不属于旧三类 inventory，按原生未知键保留；合成 demo 新 ID river:Huang:0fce57fc0d17 只用在演示，旧 demo 保留为 E_LEGACY_REF / E_LEGACY_DRIFT 负例。三份真实研究 supersedes 均为空，不变更任何史料。
