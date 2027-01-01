# U0–U3｜2027-01-01 上游隔离吸收（审计版 v1.1）

授权：Sam 2027-01-01 15:37 JST 主对话；Notion 方案及 Duet §7–8 双审计（https://app.notion.com/p/448ad0c2efeb813aaf0deccc220f8083）。仅本地 U0–U3，固定 fork dda2fd2b19a65edab17ff536e2d31ed09ba87714 / upstream d1386711ff7854f28d4b1c6808435aab3d57224b；一次性授权整合该上游提交树，其他上游文件只读。fork main 冻结（包括 P1-9、寺观分支、P1-S），Dot 不操作这些分支。U4 推公开分支、PR、合 main 与 U5 发布均须 Sam 单独授权。
- U0+U1：记录原版全部测试、环境、两 SHA、祖先、路径清单、研究文件 SHA、Actions/Pages 配置是否可查；隔离本地 no-ff 以 fork 为第一父，保留研究目录，关闭 fork 的部署、PR 写权限工作流；原生启动烟测。只允许 index.html、js/sam、scripts/sam、docs/sam、.github/workflows/{deploy-pages,pr-tier-a-guard,ci}.yml 接驳修订。禁止传第三方材料、凭据。
- U2：保留原 inventory，另建短 SHA 新 inventory；旧数据 fixture 与旧清单测试不减断言；新清单测试、旧 ID 漂移负例、合成新演示与旧演示负例；14 河差异逐一记录，不按索引迁移/不自动授权替代；复制所有 hydroData 键、仅过滤三类，未知键负例。真实三份研究与 accepted provenance 原样。新 demo 若原路径在白名单外，置于 scripts/sam/fixtures 并说明，旧资源不改。
- U3：原版/新版本各自同环境测试，包括完整 upstream suites、CI、Sam Node/Python、validate research/provenance，三份示例发布拒绝均27条且条目不变、first-parent 校验；既有 v3 跨机器字节差异单列，仅原版同一失败可非回归；导出两版本差异逐字段，原接受记录不改。无研究参数四脚本零请求，研究入口按依赖顺序延迟加载且可在地图后安装，体积上限不抬高。同站保留研究状态，官网链接/反馈剔除研究参数，保留署名及镜像限制；原生古海域9/9、未知键保留；1938-06 花园口–周家口原生/研究叠合图，若上游有决口泛区标为重叠 HOLD。3场景×3次首次开、朝代切换、研究层，15% 超线补5次，记录环境与失败。iPad/Safari及既有 P1-11 点选拖图待测明确分开；一次回滚演练。许可与发布清单、网络请求、原子回滚；不可验证项 HOLD。
- 维护仅按需，Sam 提出或新研究阶段前查；不建 schedule/watch/自动同步。三包各报告固定 SHA、交付物、命令/退出码/通过失败跳过、规格偏差与实际数字。U3 交 jiangshan 频道独立复验，不自验即通过；不推分支。

## MAP-29（2027-01-01 16:25 JST，Lucky 授权本地修改）
信箱 MAP-29 v1：基准 3eb520e，修复延迟研究脚本期间 URL 同步丢参数、PR detached HEAD 和 P1-9b 唯一已知跨机器差异。文件白名单 index.html 的 sam-research-intake、js/sam/research_layer.js、scripts/sam/ 测试及新脚本、ci.yml Sam 步骤、本任务说明末尾。旧数据与清单不动，全部本地追加提交、不得推送、PR、并 main 或发布。

### MAP-30（2027-01-01，v1 a1）
Lucky 18:39 Duet 转述、Sam 18:53 直接授权认领。以 1d7068dc175a1d766f94ae221c7cb4c4a9c665e9 为唯一基准；仅并行下载、按序执行研究脚本、依赖缺失关闭研究层、本站链接保留研究参数与失败提示上移。白名单：index.html 的 sam-research-intake 段、js/sam/research_layer.js、scripts/sam/upstream_intake_loader.test.js、scripts/sam/research_layer_core.test.js（原断言不变）、本文末尾。本地追加提交及交付包；不得推送、开 PR、并 main、发布或吸收上游新提交。

### MAP-31（2027-01-01，v1 a1）
Lucky 19:53 Duet 转述授权定时执行。唯一基准 07441c4ad7dae1bff9e063ebe25777813ba6d63a。仅将研究专用四脚本改为解析器插入 defer，在 app.js 后、地图启动前按序执行；失败单提示、保留四研究参数，非研究及 guard 拦截零请求。代价：慢研究脚本会延后地图首次显示（票面每脚本延迟3秒时试验版3.2秒、07441c4为0.3秒、旧main为3.4秒），仅研究链接，已由 Lucky 选择。白名单 index.html 的 sam-research-intake 段、js/sam/research_layer.js、scripts/sam/upstream_intake_loader.test.js、scripts/sam/research_layer_core.test.js（只新增用例）、本文末尾。仅本地追加提交及交付包；禁止推送、PR、并 main、发布或吸收新上游。
