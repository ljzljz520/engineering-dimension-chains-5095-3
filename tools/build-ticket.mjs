#!/usr/bin/env node
/**
 * 生成「修配垫片的验收票」全部交付物：
 *   deliverables/fit-shim-acceptance-ticket.json   机器可读验收票（唯一事实源）
 *   deliverables/fit-shim-acceptance-ticket.md      文字验收票
 *   deliverables/fit-shim-acceptance-ticket.html    给技术插画师的可打印验收票（含 SVG 图）
 *   deliverables/verification-report.json           输入 expect 预言值自检报告
 *   web/fixtures.js                                 图形工作台内置夹具（file:// 直开也可用）
 * 用法：node tools/build-ticket.mjs
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Engine = require('../src/chain-engine.js');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const sample = readJson('inputs/bushing_chain.sample.json');
const variant = readJson('inputs/bushing_chain.variant.json');
const commission = readJson('inputs/fit_shim_commission.json');

const generatedAt = new Date().toISOString();
const model = Engine.buildCommissionModel({ sample, variant, commission, generatedAt });

mkdirSync(join(ROOT, 'deliverables'), { recursive: true });
mkdirSync(join(ROOT, 'web'), { recursive: true });

const write = (rel, content) => {
  writeFileSync(join(ROOT, rel), content, 'utf8');
  console.log('written', rel, `(${Buffer.byteLength(content)} bytes)`);
};

/* ---------------- JSON 验收票 ---------------- */
write('deliverables/fit-shim-acceptance-ticket.json', JSON.stringify(model, null, 2) + '\n');

/* ---------------- 自检报告 ---------------- */
const report = {
  generatedAt,
  engineVersion: Engine.VERSION,
  oracleAllPass: model.oracleAllPass,
  passCount: model.oracleChecks.filter((c) => c.pass).length,
  totalCount: model.oracleChecks.length,
  checks: model.oracleChecks,
  acceptance: model.acceptance,
};
write('deliverables/verification-report.json', JSON.stringify(report, null, 2) + '\n');

/* ---------------- Markdown 验收票 ---------------- */
const f2 = (v, d = 2) => Engine.fmtMm(v, d);
const md = renderMarkdown(model, Engine);
write('deliverables/fit-shim-acceptance-ticket.md', md);

/* ---------------- HTML 验收票（插画师打印件） ---------------- */
const sectionDrawing = Engine.buildDrawing({
  sample, commission,
  ui: {
    view: 'section', inputId: 'sample', dimMode: 'ticket',
    applied: { stableRebind: true, sameNameHole: true, segmentReplace: true },
  },
});
const assemblerDrawing = Engine.buildDrawing({
  sample, commission,
  ui: { view: 'assembler', applied: { stableRebind: true, sameNameHole: true, segmentReplace: true } },
});
const sectionSvg = Engine.renderSvg(sectionDrawing);
const assemblerSvg = Engine.renderSvg(assemblerDrawing);
write('deliverables/fit-shim-acceptance-ticket.html', renderHtmlTicket(model, { sectionSvg, assemblerSvg }));

/* ---------------- 浏览器夹具 ---------------- */
write('web/fixtures.js', `// 由 tools/build-ticket.mjs 生成，请勿手改。\nwindow.__CHAIN_FIXTURES__ = ${JSON.stringify({ sample, variant, commission }, null, 2)};\n`);

console.log('\nOracle checks: ' + report.passCount + '/' + report.totalCount + (report.oracleAllPass ? ' ALL PASS' : ' FAILURE'));
console.log('Acceptance: ' + model.acceptance.accepted + ' — ' + model.shimAcceptance.verdictText);
if (!report.oracleAllPass || !model.acceptance.accepted) {
  console.error('Ticket build failed verification.');
  process.exit(1);
}

function renderMarkdown(m, E) {
  const L = [];
  const push = (...lines) => L.push(...lines);
  const hr = () => push('', '---', '');
  const pushChain = (c) => {
    push(`#### ${c.label}（${c.id}）`, '');
    push(`基准帧：${c.datumFrame}`, '');
    push('| 链环 | 数值 (mm) | 符号 |');
    push('| --- | ---: | :---: |');
    c.rings.forEach((r) => push(`| ${r.label} | ${E.fmtMm(r.value)} | ${r.sign > 0 ? '+1' : '−1'} |`));
    push(`| **${c.closure.label}（${c.closure.id}）** | **${E.fmtMm(c.closure.value)}** | 闭合残差 ε=${E.fmtSigned(c.epsilon)} |`);
    push('');
  };

  push(`# ${m.title}`, '');
  push(`| 项目 | 内容 |`, `| --- | --- |`);
  push(`| 票号 | ${m.ticketId} |`);
  push(`| 委托号 | ${m.commissionId} |`);
  push(`| 交付对象 | **${m.deliverableTo}**（借装配者视角核对实物） |`);
  push(`| 签发日期 | ${m.issuedDate} |`);
  push(`| 单位 | ${m.units} |`);
  push(`| 验收量 | **${m.acceptancePhrase}**（GAP-REASSY） |`);
  push(`| 验收结论 | **${m.acceptance.accepted ? '通过 · 准予交件' : '不通过'}** — ${m.shimAcceptance.verdictText} |`);
  hr();

  push('## 1. 委托事实与两条量测链', '');
  push('本票承接轴套封闭尺寸链工程，针对「修配垫片」委托：两条量测链（输入副本链与几何实测链，以及拆前/装回两条余隙链）均能闭合；拆装后票据所引两个中间基准 C、D 中只有一条仍存在——**C（内孔台阶面）以「表面仍是基准」存续，D（油孔中心平面）随件拆走**。', '');
  push('### 1.1 两份链输入的闭合台账', '');
  push('| 输入 | 角色 | 封闭环 | 组成和 | 输入残差 ε | 实测跨度 | 几何残差 | 闭合 |');
  push('| --- | --- | ---: | ---: | ---: | ---: | ---: | :---: |');
  m.chainLedger.forEach((c) => {
    push(`| ${c.inputId} | ${c.role} | ${f2(c.closureValue)} | ${f2(c.constructedClosure)} | ${E.fmtSigned(c.epsilonInput)} | ${f2(c.closureMeasured)} | ${E.fmtSigned(c.epsilonGeometry)} | ${c.closesGeometry ? '几何闭合' : '不闭合'} |`);
  });
  push('');
  push(`> 约定 ε = closure.value − Σ(sign·ring.value)；几何残差 = 封闭环实测跨度 − Σ(sign·组成环实测跨度)。副本 B 仅把 R2 记录值 10→12（Δ=+2），输入残差 0→−2，而特征坐标未变，几何残差仍为 0。`, '');

  push('### 1.2 拆前 / 装回两条余隙量测链', '');
  m.measurementChains.pre && pushChain(m.measurementChains.pre);
  push('');
  pushChain(m.measurementChains.post);
  hr();

  push('## 2. 票据引用已失效的来源定位', '');
  push('对验收票引用的每个特征/环逐项做引用审计（ID、稳定基准代号、坐标、显示名）：', '');
  push('| 票据引用 | 名称/基准 | 审计状态 | 当前绑定 | 关键证据 |');
  push('| --- | --- | --- | --- | --- |');
  m.referenceAudit.findings.forEach((f) => {
    const bind = f.currentFeatureId || f.replacedBy || '—';
    const ev = (f.evidence || '').replace(/\|/g, '／');
    push(`| ${f.refId} | ${f.name}${f.datum ? '（' + f.datum + '）' : ''} | **${f.statusLabel}** | ${bind} | ${ev} |`);
  });
  push('');
  push(`失效来源共 ${m.referenceAudit.staleSourceCount} 处（D 源随件拆走、R2 闭链段替换）。复核一律**从装回后的余隙**反查：余隙链只使用仍有效的 A/B 封闭端与箱体定位面，并用 C 的稳定复绑锚定。`, '');
  hr();

  push('## 3. 围绕「表面仍是基准」的第一次分歧', '');
  const fd = m.firstDivergence;
  push(`- **锚点**：${fd.anchor.nodeId}（${fd.anchor.label}，基准 ${fd.anchor.datum}，x=${fd.anchor.x}）→ ${fd.anchor.result}，复绑到 ${fd.anchor.reboundTo}，复绑 ε=${fd.anchor.epsilon}。`);
  push(`- **第一次分歧位置**：沿链从锚点向 B 走第 1 段即 **${fd.location.ringId}（${fd.location.segment}）**，节点 ${fd.location.fromFeatureId}@x=${fd.location.xBefore} 被 ${fd.location.toFeatureId}@x=${fd.location.xAfter} 取代，位移 **${fd.location.divergenceMm} mm**。`);
  push(`- 朴素同名复绑实测：R2=${fd.location.measuredAfterNameRebind.R2}（原 ${fd.location.measuredBefore.R2}，偏差 ${E.fmtSigned(fd.location.deviations.R2)}）；R3=${fd.location.measuredAfterNameRebind.R3}（原 ${fd.location.measuredBefore.R3}，偏差 ${E.fmtSigned(fd.location.deviations.R3)}）；守卫 **${fd.location.guard}**。`);
  push(`- 输入副本分歧：${fd.inputCopyDivergence.ringId} 记录值 ${fd.inputCopyDivergence.sampleValue}→${fd.inputCopyDivergence.variantValue}（Δ=${E.fmtSigned(fd.inputCopyDivergence.delta)}），ε 由 ${fd.inputCopyDivergence.epsilonSample} 变为 ${E.fmtSigned(fd.inputCopyDivergence.epsilonVariant)}。`, '');
  push('### 3.1 两条复绑路径的取舍', '');
  push('| 路径 | 算术闭合 | 基准帧 | 与拆前可比 | 结论 |');
  push('| --- | :---: | :---: | :---: | --- |');
  const r1 = fd.routes.stableAnchor;
  const r2r = fd.routes.abandonOldDatumNameRebind;
  push(`| ${r1.label} | 是（ε=${r1.epsilonGeometry}） | 保持 A/B+C | **是** | **验收采用** |`);
  push(`| ${r2r.label} | 是（${r2r.closureSum}） | D→D2 换帧 | **否** | 否决：${r2r.reason} |`);
  hr();

  push('## 4. 以「装回去的余隙」验收', '');
  const s = m.shimAcceptance;
  push('| 量 | 数值 (mm) |');
  push('| --- | ---: |');
  push(`| 箱体定位跨度 H | ${f2(s.housingSpan)} |`);
  push(`| 轴套总长 L（C0 几何实测） | ${f2(s.bushingLength)} |`);
  push(`| 拆前垫片组厚度 S_before | ${f2(s.shimThicknessBefore)} |`);
  push(`| 装回垫片组厚度 S_after | ${f2(s.shimThicknessAfter)} |`);
  push(`| **拆前余隙 G_pre = H−L−S_before** | **${f2(s.gapBefore)}** |`);
  push(`| **装回去的余隙 G_after = H−L−S_after** | **${f2(s.gapAfter)}** |`);
  push(`| 变化 Δ | ${E.fmtSigned(s.deltaMm)}（可比容差 ±${f2(s.compareToleranceMm)}） |`);
  push(`| 验收带 | [${f2(s.spec.min)}, ${f2(s.spec.max)}]，名义 ${f2(s.spec.nominal)} |`);
  push('');
  push(`**${s.verdictText}**`, '');
  push('装回垫片组：' + m.shimStacks.after.map((l) => `${l.leafId}=${f2(l.thickness)}`).join(' + ') + ` = ${f2(s.shimThicknessAfter)} mm。`);
  const last = m.shimStacks.reservedLastLeaf;
  push(`库存最后一片垫料 **${last.leafId}（${f2(last.thickness)} mm，${last.label}）** 不投入本次装回，按节点决定随交件包保留。`, '');
  hr();

  push('## 5. 「表面仍是基准」节点的程序决定与期限交换', '');
  const d = m.checkpointDecision;
  push(`- 节点剩余补证：${m.commissionId ? commission.checkpoint.remainingSupplementaryEvidence : 1} 次。`);
  push(`- **程序先行决定：${d.decisionId}（${d.selectedOptionLabel}）**；不消耗最后一次补证（消耗 ${d.consumeSupplementaryEvidence}，剩余 ${d.remainingSupplementaryEvidenceAfter}），同时 ${d.reserveLastShimLeaf ? '保留最后一片垫料随交件' : ''}。`);
  d.rationale.forEach((t) => push(`  - ${t}`));
  const cf = d.counterfactualRemeasure;
  push(`- 反事实（若多查一次、选择「${d.rejectedOptionLabel}」）：新增 ${cf.extraDelayHours}h；后件 ETA ${cf.nextItemEta}，对原期限晚交 ${cf.lateByHoursAgainstOriginalDeadline} h。`, '');
  push(`### 5.1 交换交付期限后核对`, '');
  push(`执行指令：${m.deadlineSwap.instruction}。交换记录：`);
  push('');
  push('| 交付项 | 交换前期限 | 交换后期限 | 程序决定后的 ETA | 对交换后期限 | 余量(h) |');
  push('| --- | --- | --- | --- | :---: | ---: |');
  m.deadlineSwap.impact.rows.forEach((r) => {
    push(`| ${r.label}（${r.id}） | ${r.deadlineBefore.replace('T', ' ').replace('+08:00', ' CST')} | ${r.deadlineCurrent.replace('T', ' ').replace('+08:00', ' CST')} | ${r.etaWithDecisionNow.replace('T', ' ').replace('+08:00', ' CST')} | ${r.meetCurrentDeadline ? '按期' : '逾期'} | ${f2(r.slackHours)} |`);
  });
  push('');
  const cfx = m.deadlineSwap.impact.counterfactualExtraCheck;
  push(`若在节点多查一次，交换期限后的后件 ETA 为 ${cfx.nextItemEtaWithExtraCheck.replace('T', ' ').replace('+08:00', ' CST')}，相对交换后期限 ${cfx.nextItemDeadlineAfterSwap.replace('T', ' ').replace('+08:00', ' CST')} 晚约 **${cfx.lateByHoursAfterSwap} h** —— 故程序必须在该节点先行决定、不再补证。`);
  hr();

  push('## 6. 给技术插画师的图形核对指令', '');
  const h = m.illustratorHandover;
  push(`1. 打开图形工作台 \`web/index.html\`（或由 \`node tools/serve.mjs\` 启动后访问），切换到 **${h.viewLabel}**。`);
  push(`2. ${h.checkInstruction}。`);
  push(`3. 在图层/投影面板操作专用开关：**${h.projectionToggle.label}**（testid=\`${h.projectionToggle.testId}\`，目标投影 \`${h.projectionToggle.targetProjectionId}\`）——${h.projectionToggle.effect}。`);
  push(`4. 在工具栏点击图形入口 **「${h.graphicalEntry.label}」**（action=\`${h.graphicalEntry.actionId}\`），观察 D 基准来源失效与 R2 第一次分歧标记；可切换「票据口径/实测口径」对照。`);
  push(`5. 以本票第 4 节「装回去的余隙」数值为验收依据核对插画标注：G_after=${f2(s.gapAfter)} mm。`, '');
  hr();

  push('## 7. 输入预言值自检', '');
  push(`共 ${m.oracleChecks.length} 项 expect 核对，通过 ${m.oracleChecks.filter((c) => c.pass).length} 项：${m.oracleAllPass ? '**全部通过**。' : '存在失败，见 verification-report.json。'}`, '');
  push('| 检查 | 期望 | 实际 | 结果 |');
  push('| --- | --- | --- | :---: |');
  m.oracleChecks.forEach((c) => push(`| ${c.description} | ${JSON.stringify(c.expected)} | ${JSON.stringify(c.actual)} | ${c.pass ? '✅' : '❌'} |`));
  hr();

  push('## 8. 签认', '');
  push('| 角色 | 签认 | 日期 |');
  push('| --- | --- | --- |');
  push('| 尺寸链工程（编制） | ____________ | 2026-12-07 |');
  push('| 技术插画师（装配者视角核对实物、停用 C 投影核对） | ____________ | |');
  push('| 装配者（装回余隙实测） | ____________ | |');
  push('| 验收（以「装回去的余隙」为准） | ____________ | |');
  push('');
  push(`> 本票由尺寸链图形工作台内核 v${Engine.VERSION} 生成；机器可读版本见 \`deliverables/fit-shim-acceptance-ticket.json\`。`);
  return L.join('\n');
}

function renderHtmlTicket(m, figs) {
  const s = m.shimAcceptance;
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const row = (cells, head = false) => `<tr${head ? ' class="head"' : ''}>${cells.map((c) => `<${head ? 'th' : 'td'}>${c}</${head ? 'th' : 'td'}>`).join('')}</tr>`;
  const ledgerRows = m.chainLedger.map((c) => row([
    esc(c.inputId), esc(c.role), c.closureValue.toFixed(2), c.constructedClosure.toFixed(2),
    Engine.fmtSigned(c.epsilonInput), c.closureMeasured.toFixed(2), Engine.fmtSigned(c.epsilonGeometry),
    c.closesGeometry ? '几何闭合' : '不闭合',
  ])).join('');
  const findingRows = m.referenceAudit.findings.map((f) => row([
    `<code>${esc(f.refId)}</code>`, esc(f.name + (f.datum ? '（' + f.datum + '）' : '')),
    `<strong class="st-${f.status}">${esc(f.statusLabel)}</strong>`,
    `<code>${esc(f.currentFeatureId || f.replacedBy || '—')}</code>`,
    esc(f.evidence || ''),
  ])).join('');
  const checkRows = m.oracleChecks.map((c) => row([
    esc(c.description), esc(JSON.stringify(c.expected)), esc(JSON.stringify(c.actual)),
    c.pass ? '<span class="ok">通过</span>' : '<span class="bad">失败</span>',
  ])).join('');
  const schedRows = m.deadlineSwap.impact.rows.map((r) => row([
    esc(r.label), esc(r.deadlineBefore.replace('T', ' ').replace('+08:00', ' CST')),
    esc(r.deadlineCurrent.replace('T', ' ').replace('+08:00', ' CST')),
    esc(r.etaWithDecisionNow.replace('T', ' ').replace('+08:00', ' CST')),
    r.meetCurrentDeadline ? '<span class="ok">按期</span>' : '<span class="bad">逾期</span>',
    r.slackHours.toFixed(1),
  ])).join('');
  const d = m.checkpointDecision;

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title)} · ${m.ticketId}</title>
<style>
  :root{--ink:#0f172a;--muted:#475569;--line:#cbd5e1;--blue:#1d4ed8;--red:#b91c1c;--green:#15803d;--amber:#b45309;--bg:#f1f5f9}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:ui-sans-serif,system-ui,"Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei",sans-serif;line-height:1.55}
  .ticket{max-width:980px;margin:24px auto;background:#fff;border:1px solid var(--line);border-radius:14px;padding:36px 44px;box-shadow:0 10px 30px rgba(15,23,42,.08)}
  .topbar{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:3px double var(--ink);padding-bottom:14px;margin-bottom:18px;flex-wrap:wrap}
  h1{font-size:28px;margin:0 0 6px;letter-spacing:2px}
  .meta{color:var(--muted);font-size:13px}
  .badge{display:inline-block;padding:6px 14px;border-radius:999px;font-weight:700;font-size:15px;color:#fff;background:var(--green)}
  .badge.reject{background:var(--red)}
  h2{font-size:19px;margin:28px 0 10px;padding-left:10px;border-left:5px solid var(--blue)}
  table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0 14px}
  th,td{border:1px solid var(--line);padding:6px 8px;vertical-align:top;text-align:left}
  tr.head th{background:#eef2ff;font-weight:700}
  td:nth-child(3),th:nth-child(3){text-align:right}
  code{background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:12px;word-break:break-all}
  .ok{color:var(--green);font-weight:700}.bad{color:var(--red);font-weight:700}
  .st-VALID{color:var(--green)} .st-SURFACE_STILL_DATUM{color:#0369a1}
  .st-DATUM_REMOVED_WITH_PART{color:var(--red)} .st-SEGMENT_REPLACED{color:var(--amber)}
  .figs{display:grid;grid-template-columns:1.5fr 1fr;gap:16px;align-items:start}
  .figcard{border:1px solid var(--line);border-radius:10px;padding:10px;background:#fff}
  .figcard h3{margin:2px 4px 8px;font-size:14px;color:var(--muted)}
  .callout{border:1px solid #93c5fd;background:#eff6ff;border-radius:10px;padding:12px 16px;margin:10px 0}
  .callout.red{border-color:#fca5a5;background:#fef2f2}
  .callout.green{border-color:#86efac;background:#f0fdf4}
  .kpi{display:flex;gap:12px;flex-wrap:wrap;margin:10px 0}
  .kpi div{flex:1;min-width:150px;border:1px solid var(--line);border-radius:10px;padding:10px 14px;background:#f8fafc}
  .kpi .v{font-size:24px;font-weight:800;color:var(--blue)}
  .kpi .l{font-size:12px;color:var(--muted)}
  .sign{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:18px}
  .sign div{border-top:1px solid var(--ink);padding-top:6px;font-size:13px;color:var(--muted);min-height:44px}
  .actions{max-width:980px;margin:0 auto 24px;display:flex;gap:10px;justify-content:flex-end}
  button{font:inherit;padding:9px 18px;border-radius:9px;border:1px solid var(--blue);background:var(--blue);color:#fff;cursor:pointer;font-weight:600}
  button.ghost{background:#fff;color:var(--blue)}
  .note{font-size:12.5px;color:var(--muted)}
  ul.tight{margin:6px 0 6px 18px;padding:0}
  ul.tight li{margin:3px 0}
  @media print{
    body{background:#fff}
    .ticket{box-shadow:none;border:none;margin:0;max-width:none;padding:10mm}
    .actions{display:none}
    .figs{grid-template-columns:1.4fr 1fr}
    h2{page-break-after:avoid} table,.figcard,.callout{page-break-inside:avoid}
  }
</style>
</head>
<body>
<div class="actions">
  <button class="ghost" onclick="location.href='../web/index.html'">打开图形工作台（交互核对）</button>
  <button onclick="window.print()">打印 / 另存 PDF</button>
</div>
<article class="ticket">
  <div class="topbar">
    <div>
      <h1>${esc(m.title)}</h1>
      <div class="meta">票号 <code>${esc(m.ticketId)}</code> ｜ 委托 <code>${esc(m.commissionId)}</code> ｜ 交付对象：<strong>${esc(m.deliverableTo)}</strong> ｜ 签发 ${esc(m.issuedDate)} ｜ 单位 mm</div>
    </div>
    <span class="badge ${m.acceptance.accepted ? '' : 'reject'}">${m.acceptance.accepted ? '验收通过 · 准予交件' : '验收不通过'}</span>
  </div>

  <div class="callout green">
    <strong>验收量：装回去的余隙 G_after = ${s.gapAfter.toFixed(2)} mm</strong>（验收带 [${s.spec.min.toFixed(2)}, ${s.spec.max.toFixed(2)}]，拆前 ${s.gapBefore.toFixed(2)}，Δ=${Engine.fmtSigned(s.deltaMm)}，同基准可比）。<br>
    ${esc(s.verdictText)}
  </div>

  <h2>一、两条量测链闭合台账</h2>
  <table>
    <tr class="head"><th>输入链</th><th>角色</th><th>封闭环</th><th>组成和</th><th>输入残差 ε</th><th>实测跨度</th><th>几何残差</th><th>结论</th></tr>
    ${ledgerRows}
  </table>
  <p class="note">约定 ε = closure.value − Σ(sign·ring.value)。副本 B 的 R2 记录值 +2 只改票据录入，特征坐标未变，故几何链仍闭合（几何残差 0）。拆前/装回两条余隙链见机器票 <code>measurementChains</code>，残差均为 0。</p>

  <h2>二、票据引用已失效的来源定位</h2>
  <table>
    <tr class="head"><th>票据引用</th><th>名称 / 基准</th><th>审计状态</th><th>当前绑定</th><th>证据</th></tr>
    ${findingRows}
  </table>
  <div class="callout">
    拆装后票据所引两个<strong>中间基准</strong>只有一条仍存在：<strong> C 内孔台阶面 ——「表面仍是基准」</strong>（F-SHOULDER 旧引用 LOST，按稳定代号 C 以 F-SHOULDER-NEW@x=16 同坐标复绑，ε=0）；
    <strong>D 油孔中心平面 ——「基准随件拆走」</strong>（同名新孔 F-HOLE-OIL-2 位于 x=33，距旧源 7 mm；按显示名复绑触发 WRONG_BINDING 守卫）。
  </div>

  <h2>三、围绕「表面仍是基准」的第一次分歧</h2>
  <div class="figs">
    <div class="figcard"><h3>图 1 · 轴向剖视图（票据口径链 + 拆走/分歧审计叠加）</h3>${sectionSvg}</div>
    <div class="figcard"><h3>图 2 · 装配者视角（自垫片侧沿 +x 核对实物）</h3>${assemblerSvg}</div>
  </div>
  <div class="callout red">
    以锚点 <strong>F-SHOULDER / C（表面仍是基准，x=16）</strong> 为起点沿链向 B，结果第一次分歧出现在 <strong>R2（C→D）</strong>：节点由 F-HOLE-OIL-1@26 变为 F-HOLE-OIL-2@33，位移 <strong>+7 mm</strong>；朴素同名复绑 R2=17（偏差 +7）、R3=7（偏差 −7），守卫 <code>WRONG_BINDING</code>。
    放弃旧基准按新名复绑虽能闭合新尺寸（16+17+7=40），但基准帧由 D 换成 D2，<strong>修配后的余隙不再能与拆前比较</strong>，故验收采用「稳定基准锚定 + A/B 封闭端实测」路径。
  </div>

  <h2>四、装回去的余隙复核</h2>
  <div class="kpi">
    <div><div class="v">${s.gapBefore.toFixed(2)}</div><div class="l">拆前余隙 G_pre</div></div>
    <div><div class="v">${s.gapAfter.toFixed(2)}</div><div class="l">装回去的余隙 G_after</div></div>
    <div><div class="v">${Engine.fmtSigned(s.deltaMm)}</div><div class="l">差值 Δ（容差 ±${s.compareToleranceMm}）</div></div>
    <div><div class="v">${s.withinSpec ? '在带内' : '超差'}</div><div class="l">验收带 [${s.spec.min.toFixed(2)}, ${s.spec.max.toFixed(2)}]</div></div>
  </div>
  <table>
    <tr class="head"><th>余隙链环</th><th>数值 (mm)</th><th>符号</th><th>来源</th></tr>
    <tr><td>H-HOUSE 箱体定位跨度（垫片座面→端盖面，箱体未拆）</td><td>50.20</td><td>+1</td><td>F-HOUSE-SEAT@-9.90 → F-COVER-FACE@40.30</td></tr>
    <tr><td>L-BUSH 轴套总长（CH-BUSH-01 封闭环 C0 几何实测）</td><td>40.00</td><td>−1</td><td>F-FACE-L@0 → F-FACE-R@40（两份输入几何残差 0）</td></tr>
    <tr><td>S-SHIM 修配垫片组（5.00+3.00+1.00+0.90）</td><td>9.90</td><td>−1</td><td>拆前记录与装回复算一致</td></tr>
    <tr class="head"><td>闭合量 G = H − L − S</td><td>${s.gapAfter.toFixed(2)}</td><td>—</td><td>验收量「装回去的余隙」</td></tr>
  </table>
  <p class="note">库存最后一片垫料 <code>${m.shimStacks.reservedLastLeaf.leafId}</code>（${m.shimStacks.reservedLastLeaf.thickness.toFixed(2)} mm）不投入装回，按节点决定留交件包。</p>

  <h2>五、节点先行决定与交付期限交换</h2>
  <div class="callout">
    <strong>程序在「表面仍是基准」先行作决定：${esc(d.selectedOptionLabel)}</strong>（${d.decisionId}）。该节点仅剩 1 次补证；稳定复绑证据已充分（同代号 C、同坐标 x=16、ε=0），故消耗补证 <strong>${d.consumeSupplementaryEvidence}</strong> 次、保留最后一片垫料；若多查一次（复测基准面，+${d.counterfactualRemeasure.extraDelayHours}h），后件将对原期限晚交 ${d.counterfactualRemeasure.lateByHoursAgainstOriginalDeadline} h。
  </div>
  <table>
    <tr class="head"><th>交付项</th><th>交换前期限</th><th>交换后期限</th><th>决定后 ETA</th><th>对交换后期限</th><th>余量(h)</th></tr>
    ${schedRows}
  </table>
  <p class="note">交换「表面仍是基准」与后件的交付期限后再核对余隙：决定-now 路径下后件 ETA 为 ${m.deadlineSwap.impact.rows[1].etaWithDecisionNow.replace('T', ' ').replace('+08:00', ' CST')}，对交换后期限 ${m.deadlineSwap.impact.rows[1].deadlineCurrent.replace('T', ' ').replace('+08:00', ' CST')} 余量 ${m.deadlineSwap.impact.rows[1].slackHours} h；若多查一次则晚约 ${m.deadlineSwap.impact.counterfactualExtraCheck.lateByHoursAfterSwap} h。</p>

  <h2>六、致技术插画师的核对项</h2>
  <ul class="tight">
    <li>在图形工作台切换「${esc(m.illustratorHandover.viewLabel)}」，${esc(m.illustratorHandover.checkInstruction)}。</li>
    <li>使用专用开关 <strong>「${esc(m.illustratorHandover.projectionToggle.label)}」</strong>（<code>${esc(m.illustratorHandover.projectionToggle.testId)}</code>）：${esc(m.illustratorHandover.projectionToggle.effect)}。</li>
    <li>点击图形入口 <strong>「${esc(m.illustratorHandover.graphicalEntry.label)}」</strong> 查看失效来源接入与首次分歧定位；可切换票据/实测口径。</li>
    <li>本票图 1/图 2 即工作台同一内核渲染，标注数值以第 4 节 G_after=${s.gapAfter.toFixed(2)} mm 为准。</li>
  </ul>

  <h2>七、输入预言值自检（${m.oracleChecks.filter((c) => c.pass).length}/${m.oracleChecks.length} 通过）</h2>
  <table>
    <tr class="head"><th>检查项</th><th>期望</th><th>实际</th><th>结果</th></tr>
    ${checkRows}
  </table>

  <div class="sign">
    <div>尺寸链工程编制<br>签字 / 日期</div>
    <div>技术插画师核对<br>（装配者视角 + C 投影停用）</div>
    <div>装配者实测<br>装回去的余隙</div>
    <div>验收签认<br>以装回去的余隙为准</div>
  </div>
  <p class="note" style="margin-top:18px">生成：尺寸链图形工作台内核 v${Engine.VERSION} ｜ ${esc(m.generatedAt)} ｜ 机器票：deliverables/fit-shim-acceptance-ticket.json</p>
</article>
</body>
</html>`;
}
