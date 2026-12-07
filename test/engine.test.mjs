import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('../src/chain-engine.js');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const sample = read('inputs/bushing_chain.sample.json');
const variant = read('inputs/bushing_chain.variant.json');
const commission = read('inputs/fit_shim_commission.json');

describe('链闭合计算（约定 epsilon = closure - Σ sign·ring）', () => {
  const a = E.analyzeInput(sample);
  const b = E.analyzeInput(variant);

  test('样例：输入与几何残差均为 0，构造闭合 40', () => {
    assert.equal(a.epsilonInput, 0);
    assert.equal(a.epsilonGeometry, 0);
    assert.equal(a.constructedClosure, 40);
    assert.deepEqual(a.planeX, { 'F-FACE-L': 0, 'F-SHOULDER': 16, 'F-HOLE-OIL-1': 26, 'F-FACE-R': 40 });
  });

  test('副本 B：R2 10→12 使输入残差 -2、构造和 42；坐标未变故几何残差 0', () => {
    assert.equal(b.epsilonInput, -2);
    assert.equal(b.constructedClosure, 42);
    assert.equal(b.epsilonGeometry, 0);
    const r2 = b.rings.find((r) => r.id === 'R2');
    assert.equal(r2.value, 12);
    assert.equal(r2.measured, 10);
    assert.equal(r2.deviationVsInputValue, -2);
    const da = b.driven.find((d) => d.id === 'DA');
    assert.equal(da.computedInput, 28);
    assert.equal(da.computedGeometry, 26);
    assert.equal(da.matchesExpectedGeometry, true);
  });
});

describe('workbenchScenarios 预言值', () => {
  const s = E.evaluateScenarios(sample);

  test('stableRebind：旧引用 LOST，稳定基准复绑 F-SHOULDER-NEW，epsilon=0', () => {
    assert.equal(s.stableRebind.oldReferenceStatusAfterReplace, 'LOST');
    assert.equal(s.stableRebind.rebindFeatureId, 'F-SHOULDER-NEW');
    assert.equal(s.stableRebind.sameDatumCode, true);
    assert.equal(s.stableRebind.sameCoordinate, true);
    assert.equal(s.stableRebind.epsilon, 0);
    assert.equal(s.stableRebind.rebindSucceeded, true);
  });

  test('sameNameHole：禁止自动复绑；距离 7；朴素名复绑 17/7、偏差 +7/-7、WRONG_BINDING', () => {
    const n = s.sameNameHole;
    assert.equal(n.autoRebind, false);
    assert.equal(n.afterReplaceRefStatus, 'LOST');
    assert.equal(n.nearestDistanceMm, 7);
    assert.equal(n.naiveNameRebind.R2_measured, 17);
    assert.equal(n.naiveNameRebind.R3_measured, 7);
    assert.equal(n.naiveNameRebind.R2_deviation, 7);
    assert.equal(n.naiveNameRebind.R3_deviation, -7);
    assert.equal(n.naiveNameRebind.guard, 'WRONG_BINDING');
    assert.equal(n.naiveNameRebind.closesArithmetically, true);
    assert.equal(n.naiveNameRebind.wrongBinding, true);
  });

  test('segmentReplace：残差 4/4、未覆盖跨度 4、DA 释放 DB 保持', () => {
    const g = s.segmentReplace;
    assert.equal(g.epsilonInput, 4);
    assert.equal(g.epsilonGeometry, 4);
    assert.equal(g.uncoveredGapMm, 4);
    assert.equal(g.releasedDriven, 'DA');
    assert.equal(g.heldDriven, 'DB');
    assert.equal(g.matchesExpect, true);
  });

  test('副本 B 中同构场景预言一致', () => {
    const v = E.evaluateScenarios(variant);
    assert.equal(v.segmentReplace.matchesExpect, true);
    assert.equal(v.sameNameHole.naiveNameRebind.guard, 'WRONG_BINDING');
    assert.equal(v.sameNameHole.naiveNameRebind.R2_deviation, 7);
  });
});

describe('修配垫片验收模型', () => {
  const model = E.buildCommissionModel({ sample, variant, commission });

  test('24 项 expect 自检全部通过且总验收成立', () => {
    assert.equal(model.oracleAllPass, true);
    assert.equal(model.oracleChecks.length, 24);
    assert.ok(model.oracleChecks.every((c) => c.pass));
    assert.equal(model.acceptance.accepted, true);
    assert.equal(model.acceptance.ticketStatus, 'ISSUED_TO_ILLUSTRATOR');
  });

  test('装回余隙 = 50.20-40.00-9.90 = 0.30，在带且与拆前可比', () => {
    const c = model.shimAcceptance;
    assert.equal(c.gapBefore, 0.3);
    assert.equal(c.gapAfter, 0.3);
    assert.equal(c.deltaMm, 0);
    assert.equal(c.withinSpec, true);
    assert.equal(c.comparableWithBefore, true);
    assert.equal(c.accepted, true);
    assert.equal(c.verdict, 'ACCEPT');
  });

  test('中间基准存续数恰为 1（C 表面仍是基准；D 随件拆走）', () => {
    assert.equal(model.datumSurvivalAudit.survivingIntermediateDatumCount, 1);
    const c = model.datumSurvivalAudit.intermediateDatums.find((d) => d.datum === 'C');
    const d = model.datumSurvivalAudit.intermediateDatums.find((d) => d.datum === 'D');
    assert.equal(c.survives, true);
    assert.equal(c.disposition, 'SURFACE_STILL_DATUM');
    assert.equal(d.survives, false);
    assert.equal(d.disposition, 'DATUM_CARRIED_AWAY_WITH_PART');
  });

  test('第一次分歧锚定 C 之后的 R2，位移 7；放弃旧基准路径闭合但不可比', () => {
    const fd = model.firstDivergence;
    assert.equal(fd.anchor.nodeId, 'F-SHOULDER');
    assert.equal(fd.anchor.label, '表面仍是基准');
    assert.equal(fd.location.ringId, 'R2');
    assert.equal(fd.location.divergenceMm, 7);
    const bad = fd.routes.abandonOldDatumNameRebind;
    assert.equal(bad.closesArithmetically, true);
    assert.equal(bad.comparableWithBefore, false);
    assert.equal(bad.guard, 'WRONG_BINDING');
    assert.equal(fd.routes.stableAnchor.comparableWithBefore, true);
  });

  test('程序在节点先行决定：不消耗最后补证、保留最后一片垫料', () => {
    const d = model.checkpointDecision;
    assert.equal(d.decisionId, 'DECIDE_NOW_KEEP_LAST_SHIM');
    assert.equal(d.selectedOptionId, 'KEEP_LAST_SHIM_AND_DELIVER');
    assert.equal(d.consumeSupplementaryEvidence, 0);
    assert.equal(d.remainingSupplementaryEvidenceAfter, 1);
    assert.equal(d.reserveLastShimLeaf, true);
    assert.equal(model.shimStacks.reservedLastLeaf.leafId, 'SHIM-L05');
  });

  test('期限交换：两个交付项期限互换；决定-now 均按期；多查反事实晚 20h', () => {
    const ex = model.deadlineSwap.exchange;
    assert.equal(ex['T-SURFACE-DATUM'].from, '2026-12-08T18:00:00+08:00');
    assert.equal(ex['T-SURFACE-DATUM'].to, '2026-12-09T12:00:00+08:00');
    assert.equal(ex['T-NEXT-DELIVERY'].from, '2026-12-09T12:00:00+08:00');
    assert.equal(ex['T-NEXT-DELIVERY'].to, '2026-12-08T18:00:00+08:00');
    const rows = Object.fromEntries(model.deadlineSwap.impact.rows.map((r) => [r.id, r]));
    assert.equal(rows['T-SURFACE-DATUM'].meetCurrentDeadline, true);
    assert.equal(rows['T-NEXT-DELIVERY'].meetCurrentDeadline, true);
    assert.ok(rows['T-NEXT-DELIVERY'].slackHours === 1.5);
    assert.equal(model.deadlineSwap.impact.counterfactualExtraCheck.lateByHoursAfterSwap, 20);
    assert.equal(model.checkpointDecision.counterfactualRemeasure.lateByHoursAgainstOriginalDeadline, 2);
  });

  test('决策函数可独立重放；交换函数对运行时项生效', () => {
    const d = E.decideCheckpoint(commission);
    assert.equal(d.selectedOptionId, 'KEEP_LAST_SHIM_AND_DELIVER');
    const items = commission.schedule.items.map((i) => ({ ...i, deadline: i.deadlineBefore }));
    const swapped = E.swapDeadlines(items, 'T-SURFACE-DATUM', 'T-NEXT-DELIVERY');
    const surface = swapped.items.find((i) => i.id === 'T-SURFACE-DATUM');
    const next = swapped.items.find((i) => i.id === 'T-NEXT-DELIVERY');
    assert.equal(surface.deadline, '2026-12-09T12:00:00+08:00');
    assert.equal(next.deadline, '2026-12-08T18:00:00+08:00');
    assert.throws(() => E.swapDeadlines(items, 'NOPE', 'T-NEXT-DELIVERY'));
  });
});

describe('图形绘图与 SVG 标记', () => {
  test('剖视图包含全部投影 id、C 专用投影与首次分歧标记', () => {
    const drawing = E.buildDrawing({
      sample, commission,
      ui: { view: 'section', applied: { stableRebind: true, sameNameHole: true, segmentReplace: true } },
    });
    const svg = E.renderSvg(drawing);
    for (const id of ['PART-HOUSING', 'PART-SHIM', 'PART-BUSHING', 'PROJ-SURFACE-C', 'PROJ-HOLE-D', 'PROJ-GROOVE', 'DIVERGENCE']) {
      assert.ok(svg.includes(`data-projection="${id}"`), `missing projection ${id}`);
    }
    assert.ok(svg.includes('表面仍是基准'));
    assert.ok(svg.includes('第一次分歧'));
    assert.ok(svg.includes('装回去的余隙 g=0.30'));
  });

  test('所有绘图状态的 SVG 序列化不含 undefined/NaN 坐标（链刻度端点回归）', () => {
    const states = [
      { input: sample, ui: { view: 'section', inputId: 'sample', dimMode: 'ticket', applied: { stableRebind: true, sameNameHole: true, segmentReplace: true } } },
      { input: sample, ui: { view: 'section', inputId: 'sample', applied: { stableRebind: false, sameNameHole: false, segmentReplace: false } } },
      { input: variant, ui: { view: 'section', inputId: 'variant', dimMode: 'ticket', applied: { stableRebind: false, sameNameHole: false, segmentReplace: false } } },
      { input: sample, ui: { view: 'assembler', applied: { stableRebind: true, sameNameHole: true, segmentReplace: true } } },
    ];
    for (const { input, ui } of states) {
      const svg = E.renderSvg(E.buildDrawing({ sample: input, commission, ui }));
      assert.ok(!svg.includes('undefined'), `SVG 含 undefined（${ui.view}/${ui.inputId || 'sample'}）`);
      assert.ok(!svg.includes('NaN'), `SVG 含 NaN（${ui.view}）`);
      assert.ok(!/[xy][12]="undefined"/.test(svg));
    }
  });

  test('停用 PROJ-SURFACE-C 后该组 display:none，其余投影保留', () => {
    const drawing = E.buildDrawing({ sample, commission, ui: { view: 'section' } });
    const svgOff = E.renderSvg(drawing, { 'PROJ-SURFACE-C': false });
    assert.ok(svgOff.includes('data-projection="PROJ-SURFACE-C" style="display:none"'));
    assert.ok(!svgOff.includes('data-projection="PART-BUSHING" style="display:none"'));
    const svgOn = E.renderSvg(drawing, { 'PROJ-SURFACE-C': true });
    assert.ok(!svgOn.includes('PROJ-SURFACE-C" style="display:none"'));
  });

  test('装配者视角包含垫片环、A 端面与 C 台阶投影', () => {
    const drawing = E.buildDrawing({ sample, commission, ui: { view: 'assembler' } });
    const svg = E.renderSvg(drawing);
    assert.ok(svg.includes('装配者视角'));
    assert.ok(svg.includes('PROJ-SURFACE-C'));
    assert.ok(svg.includes('修配垫片环'));
  });
});

describe('已生成交付物', () => {
  test('JSON 验收票文件与模型关键字段一致', () => {
    const ticket = read('deliverables/fit-shim-acceptance-ticket.json');
    assert.equal(ticket.schema, 'fit-shim-acceptance-ticket/v1');
    assert.equal(ticket.acceptance.accepted, true);
    assert.equal(ticket.shimAcceptance.gapAfter, 0.3);
    assert.ok(ticket.oracleAllPass);
  });

  test('Markdown/HTML 验收票无模板泄漏，且分歧与期限数字落盘', () => {
    const md = readFileSync(join(root, 'deliverables/fit-shim-acceptance-ticket.md'), 'utf8');
    const html = readFileSync(join(root, 'deliverables/fit-shim-acceptance-ticket.html'), 'utf8');
    for (const [name, text] of [['md', md], ['html', html]]) {
      assert.ok(!text.includes('undefined'), `${name} 含 undefined 模板泄漏`);
      assert.ok(!text.includes('NaN'), `${name} 含 NaN`);
    }
    assert.ok(md.includes('R2=17'), 'MD 应写出朴素同名复绑 R2=17');
    assert.ok(md.includes('R3=7'), 'MD 应写出朴素同名复绑 R3=7');
    assert.ok(md.includes('2026-12-09 14:00:00 CST'), 'MD 应写出反事实后件 ETA');
    assert.ok(md.includes('晚约 **20 h**'), 'MD 应写出交换期限后的 20h 反事实晚交');
    assert.ok(html.includes('R2=17') && html.includes('R3=7'));
    assert.ok(!html.includes('x1="undefined"'));
  });
});
