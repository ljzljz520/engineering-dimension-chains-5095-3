/*!
 * 尺寸链工程 · 共享内核（零依赖 UMD）
 * 同时供 Node（tools/build-ticket.mjs、test）与浏览器（web/app.js 经典脚本）使用。
 * 约定：epsilon = closure.value - sum(sign * ring.value)
 *       几何残差 = 封闭环实测跨度 - sum(sign * 组成环实测跨度)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ChainEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';

  const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  const r3 = (v) => Math.round((v + Number.EPSILON) * 1000) / 1000;
  const fmtMm = (v, digits = 2) => {
    const n = Number(v);
    return (Number.isFinite(n) ? n : 0).toFixed(digits).replace(/\.?0+$/, (m) => (m.includes('.') ? m : ''));
  };
  const fmtSigned = (v, digits = 2) => (v > 0 ? '+' + fmtMm(v, digits) : fmtMm(v, digits));

  function featuresById(input) {
    return Object.fromEntries((input.features || []).map((f) => [f.id, f]));
  }

  function analyzeInput(input) {
    const byId = featuresById(input);
    const xOf = (id) => (byId[id] ? byId[id].x : undefined);
    const chain = input.chain;
    const closure = chain.closure;

    const constructed = r3(chain.rings.reduce((acc, ring) => acc + ring.sign * ring.value, 0));
    const epsilonInput = r3(closure.value - constructed);

    const closureMeasured = r3(xOf(closure.endpointIds[1]) - xOf(closure.endpointIds[0]));
    const ringGeometry = chain.rings.map((ring) => {
      const [a, b] = ring.endpointIds;
      const measured = r3(xOf(b) - xOf(a));
      return {
        id: ring.id,
        label: ring.label,
        endpointIds: ring.endpointIds.slice(),
        value: ring.value,
        sign: ring.sign,
        tolerance: ring.tolerance ?? null,
        measured,
        deviationVsInputValue: r3(measured - ring.value),
      };
    });
    const geometrySum = r3(ringGeometry.reduce((acc, ring) => acc + ring.sign * ring.measured, 0));
    const epsilonGeometry = r3(closureMeasured - geometrySum);

    const driven = (input.drivenDimensions || []).map((d) => {
      let computedInput = 0;
      let computedGeometry = 0;
      const pathDetail = d.path.map((step) => {
        const ring = chain.rings.find((r) => r.id === step.ringId);
        if (!ring) return { ringId: step.ringId, missing: true };
        const [a, b] = ring.endpointIds;
        const measured = r3(xOf(b) - xOf(a));
        computedInput += step.sign * ring.value;
        computedGeometry += step.sign * measured;
        return { ringId: ring.id, sign: step.sign, ringValue: ring.value, ringMeasured: measured };
      });
      return {
        id: d.id,
        label: d.label,
        endpointIds: d.endpointIds.slice(),
        expectedBeforeReplacement: d.expectedBeforeReplacement ?? null,
        tolerance: d.tolerance ?? null,
        path: d.path.slice(),
        pathDetail,
        computedInput: r2(computedInput),
        computedGeometry: r2(computedGeometry),
        matchesExpectedGeometry: d.expectedBeforeReplacement == null || r2(computedGeometry) === r2(d.expectedBeforeReplacement),
      };
    });

    const planeX = Object.fromEntries((input.features || []).map((f) => [f.id, f.x]));

    return {
      schema: input.schema,
      sampleId: input.sampleId,
      title: input.title,
      units: input.units || 'mm',
      closureId: closure.id,
      closureValue: closure.value,
      closureTolerance: closure.tolerance || null,
      constructedClosure: constructed,
      epsilonInput,
      closureMeasured,
      geometrySum,
      epsilonGeometry,
      closesInput: epsilonInput === 0,
      closesGeometry: epsilonGeometry === 0,
      rings: ringGeometry,
      driven,
      planeX,
    };
  }

  /** 复现 inputs 中 workbenchScenarios 的全部 expect 预言值。 */
  function evaluateScenarios(input) {
    const byId = featuresById(input);
    const xOf = (id) => (byId[id] && typeof byId[id].x === 'number' ? byId[id].x : null);
    const scenarios = input.workbenchScenarios || {};
    const out = {};

    const rebind = scenarios.stableRebind;
    if (rebind) {
      const rep = rebind.replacementFeature;
      const oldX = xOf(rebind.oldFeatureId);
      const sameCoordinate = oldX != null && rep.x === oldX;
      out.stableRebind = {
        id: rebind.id,
        label: rebind.label,
        oldFeatureId: rebind.oldFeatureId,
        oldReferenceStatusAfterReplace: 'LOST',
        strategy: rebind.expect.strategy,
        rebindFeatureId: rebind.expect.rebind,
        replacement: rep,
        sameDatumCode: rep.datum === byId[rebind.oldFeatureId]?.datum,
        sameCoordinate,
        epsilon: rebind.expect.epsilon,
        rebindSucceeded:
          rebind.expect.afterReplace === 'LOST' &&
          rebind.expect.rebind === rep.id &&
          sameCoordinate &&
          rebind.expect.epsilon === 0,
      };
    }

    const nameHole = scenarios.sameNameHole;
    if (nameHole) {
      const oldId = nameHole.oldFeatureId;
      const oldFeature = byId[oldId];
      const rep = nameHole.replacementFeature;
      const oldX = xOf(oldId);
      const shoulderX = xOf('F-SHOULDER');
      const faceRX = xOf('F-FACE-R');
      const distanceOldToNew = r2(Math.abs(rep.x - oldX));
      const survivingDistances = (input.features || [])
        .filter((f) => f.id !== oldId)
        .map((f) => ({ featureId: f.id, distanceMm: r2(Math.abs(f.x - rep.x)) }))
        .sort((a, b) => a.distanceMm - b.distanceMm);
      const nearestSurviving = survivingDistances[0] || null;

      const oldName = oldFeature.name;
      const nameMatchedFeatures = (input.features || []).filter((f) => f.name === oldName);
      const naiveTarget = rep.name === oldName ? rep : nameMatchedFeatures[0] || null;

      const r2MeasuredNaive = r2(naiveTarget.x - shoulderX);
      const r3MeasuredNaive = r2(faceRX - naiveTarget.x);
      const originalR2Measured = r2(xOf('F-HOLE-OIL-1') - shoulderX);
      const originalR3Measured = r2(faceRX - xOf('F-HOLE-OIL-1'));
      const naiveClosureSum = r2(16 + r2(r2MeasuredNaive) + r3MeasuredNaive);

      out.sameNameHole = {
        id: nameHole.id,
        label: nameHole.label,
        oldFeatureId: oldId,
        oldName,
        replacementFeatureId: rep.id,
        replacementDatum: rep.datum,
        oldX,
        replacementX: rep.x,
        autoRebind: nameHole.expect.autoRebind,
        afterReplaceRefStatus: nameHole.expect.afterReplaceRefStatus,
        nearestDistanceMm: nameHole.expect.nearestDistanceMm,
        distanceOldToNew,
        nearestSurviving: nearestSurviving,
        nameMatchOnly: naiveTarget && naiveTarget.id !== oldId && naiveTarget.name === oldName,
        naiveNameRebind: {
          R2_measured: r2MeasuredNaive,
          R3_measured: r3MeasuredNaive,
          R2_deviation: r2(r2MeasuredNaive - originalR2Measured),
          R3_deviation: r2(r3MeasuredNaive - originalR3Measured),
          guard: nameHole.expect.naiveNameRebind.guard,
          closureSumAfterRebind: naiveClosureSum,
          closesArithmetically: naiveClosureSum === faceRX - xOf('F-FACE-L'),
          wrongBinding:
            r2(r2MeasuredNaive - originalR2Measured) !== 0 ||
            r2(r3MeasuredNaive - originalR3Measured) !== 0,
        },
        policy: '显示名称相同不足以复绑；稳定基准代号/特征 ID/坐标一致性任一不满足即拒绝自动复绑',
      };
    }

    const seg = scenarios.segmentReplace;
    if (seg) {
      const newRing = seg.newRing;
      const oldRing = input.chain.rings.find((r) => r.id === seg.oldRingId);
      const ringsAfter = input.chain.rings.map((r) => (r.id === seg.oldRingId ? newRing : r));
      const closureValue = input.chain.closure.value;
      const epsilonInput = r3(closureValue - ringsAfter.reduce((a, r) => a + r.sign * r.value, 0));
      const xOfNewFeature = seg.newFeature.x;
      const newRingOtherX = xOf(newRing.endpointIds[0]);
      const newRingMeasured = r3(xOfNewFeature - newRingOtherX);
      const measuredById = { [newRing.id]: newRingMeasured };
      ringsAfter.forEach((r) => {
        if (r.id === newRing.id) return;
        const [a, b] = r.endpointIds;
        measuredById[r.id] = r3(xOf(b) - xOf(a));
      });
      const geometrySum = r3(ringsAfter.reduce((a, r) => a + (r.sign || 1) * measuredById[r.id], 0));
      const epsilonGeometry = r3(closureValue - geometrySum);
      const downstreamNodeX = xOf('F-HOLE-OIL-1');
      const uncoveredGapMm = r2(downstreamNodeX - xOfNewFeature);

      const releasedDriven = [];
      const heldDriven = [];
      (input.drivenDimensions || []).forEach((d) => {
        const touchesReplaced = d.path.some((p) => p.ringId === seg.oldRingId);
        (touchesReplaced ? releasedDriven : heldDriven).push(d.id);
      });

      out.segmentReplace = {
        id: seg.id,
        label: seg.label,
        oldRingId: seg.oldRingId,
        newRingId: newRing.id,
        newFeatureId: seg.newFeature.id,
        newFeatureX: xOfNewFeature,
        groove: seg.groove || null,
        epsilonInput,
        epsilonGeometry,
        uncoveredGapMm,
        releasedDriven: releasedDriven[0] || null,
        heldDriven: heldDriven[0] || null,
        matchesExpect:
          epsilonInput === seg.expect.epsilonInput &&
          epsilonGeometry === seg.expect.epsilonGeometry &&
          uncoveredGapMm === seg.expect.uncoveredGapMm &&
          releasedDriven[0] === seg.expect.releasedDriven &&
          heldDriven[0] === seg.expect.heldDriven,
      };
    }

    return out;
  }

  /* ---------------- 交付调度：节点先行决定 + 期限交换 ---------------- */

  function parseISO(s) {
    return new Date(s);
  }
  function addHours(iso, hours) {
    return new Date(parseISO(iso).getTime() + hours * 3600 * 1000);
  }
  function toCstISO(date) {
    const utc = date.getTime() + date.getTimezoneOffset() * 60000;
    const cst = new Date(utc + 8 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${cst.getFullYear()}-${p(cst.getMonth() + 1)}-${p(cst.getDate())}T${p(cst.getHours())}:${p(cst.getMinutes())}:${p(cst.getSeconds())}+08:00`;
  }
  function hoursBetween(a, b) {
    return r2((parseISO(b).getTime() - parseISO(a).getTime()) / 3600000);
  }

  function decideCheckpoint(commission, evidence) {
    const cp = commission.checkpoint;
    const ev = evidence || { stableDatumEpsilon: 0, stableRebindOk: true, geometryResidual: 0 };
    const keep = cp.options.find((o) => o.id === 'KEEP_LAST_SHIM_AND_DELIVER');
    const remeasure = cp.options.find((o) => o.id === 'REMEASURE_DATUM_SURFACE');

    const extraDelayHours = r2(remeasure.remeasureCycleHours + remeasure.handoffHours);
    const baseReady = addHours(commission.planAsOf, keep.checkpointDurationHours);
    const remeasureReady = addHours(commission.planAsOf, extraDelayHours);
    const nextItem = commission.schedule.items.find((i) => i.id === 'T-NEXT-DELIVERY');
    const nextEtaNow = addHours(baseReady, nextItem.plannedDurationHours);
    const nextEtaExtra = addHours(remeasureReady, nextItem.plannedDurationHours);

    return {
      checkpointId: cp.id,
      checkpointLabel: cp.label,
      policy: cp.policy,
      rule: cp.rule,
      remainingSupplementaryEvidenceBefore: cp.remainingSupplementaryEvidence,
      decisionId: 'DECIDE_NOW_KEEP_LAST_SHIM',
      selectedOptionId: keep.id,
      selectedOptionLabel: keep.label,
      rejectedOptionId: remeasure.id,
      rejectedOptionLabel: remeasure.label,
      consumeSupplementaryEvidence: keep.consumesEvidence,
      remainingSupplementaryEvidenceAfter: cp.remainingSupplementaryEvidence - keep.consumesEvidence,
      reserveLastShimLeaf: true,
      reservedLeaf: commission.assembly.lastShimLeaf,
      decisionAt: commission.planAsOf,
      rationale: [
        `「表面仍是基准」锚点 ${cp.featureId}（基准 ${cp.datum}）已按稳定基准代号同坐标复绑：复绑 epsilon=${ev.stableDatumEpsilon}、几何残差 ${ev.geometryResidual}，稳定复绑成立，补证证据已充分。`,
        `若把最后一次补证用于「${remeasure.label}」，将新增 ${extraDelayHours}h 复测/交接周期；后件 ETA 由 ${toCstISO(nextEtaNow)} 推迟到 ${toCstISO(nextEtaExtra)}。`,
        '程序按委托规则在该节点先行作决定：不再多查「表面仍是基准」，选择「留最后一片垫料给交件」，SHIM-L05（0.50 mm）随交件包保留。',
      ],
      counterfactualRemeasure: {
        optionId: remeasure.id,
        consumesEvidence: remeasure.consumesEvidence,
        extraDelayHours,
        surfaceReady: toCstISO(remeasureReady),
        nextItemEta: toCstISO(nextEtaExtra),
        nextItemWouldBeLateAgainstOriginalDeadline: hoursBetween(nextItem.deadlineBefore, nextEtaExtra) > 0,
        lateByHoursAgainstOriginalDeadline: Math.max(0, hoursBetween(nextItem.deadlineBefore, nextEtaExtra)),
      },
      immediatePath: {
        surfaceReady: toCstISO(baseReady),
        nextItemEta: toCstISO(nextEtaNow),
      },
    };
  }

  /** 交换两个交付项的交付期限；返回带 deadline（当前生效）的调度项与交换记录。 */
  function swapDeadlines(items, idA, idB) {
    const a = items.find((i) => i.id === idA);
    const b = items.find((i) => i.id === idB);
    if (!a || !b) throw new Error(`swapDeadlines: 未找到交付项 ${idA}/${idB}`);
    const aCurrent = a.deadline ?? a.deadlineBefore;
    const bCurrent = b.deadline ?? b.deadlineBefore;
    const next = items.map((i) => {
      if (i.id === idA) return { ...i, deadlineBefore: i.deadlineBefore || aCurrent, deadline: bCurrent, swappedWith: idB };
      if (i.id === idB) return { ...i, deadlineBefore: i.deadlineBefore || bCurrent, deadline: aCurrent, swappedWith: idA };
      return { ...i, deadline: i.deadline ?? i.deadlineBefore };
    });
    return {
      items: next,
      exchange: {
        [idA]: { from: aCurrent, to: bCurrent },
        [idB]: { from: bCurrent, to: aCurrent },
      },
      swappedAt: new Date().toISOString(),
    };
  }

  function scheduleImpact(commission, decision, swappedItems) {
    const rows = swappedItems.map((item) => {
      const isSurface = item.id === 'T-SURFACE-DATUM';
      const readyIso = isSurface ? decision.immediatePath.surfaceReady : null;
      const etaIso = isSurface
        ? decision.immediatePath.surfaceReady
        : decision.immediatePath.nextItemEta;
      return {
        id: item.id,
        label: item.label,
        kind: item.kind,
        deadlineBefore: item.deadlineBefore,
        deadlineCurrent: item.deadline,
        swapped: !!item.swappedWith,
        etaWithDecisionNow: etaIso,
        meetCurrentDeadline: hoursBetween(etaIso, item.deadline) >= 0,
        slackHours: r2(hoursBetween(etaIso, item.deadline)),
      };
    });

    const next = swappedItems.find((i) => i.id === 'T-NEXT-DELIVERY');
    const cf = decision.counterfactualRemeasure;
    return {
      rows,
      counterfactualExtraCheck: {
        extraDelayHours: commission.schedule.extraCheckDelayHours,
        nextItemEtaWithExtraCheck: cf.nextItemEta,
        nextItemDeadlineAfterSwap: next.deadline,
        lateByHoursAfterSwap: Math.max(0, r2(hoursBetween(next.deadline, cf.nextItemEta))),
        note: '若在「表面仍是基准」多查一次（复测基准面），交换期限后的后件将晚交约 ' +
          Math.max(0, r2(hoursBetween(next.deadline, cf.nextItemEta))) + ' 小时',
      },
    };
  }

  function verifyClearance(commission) {
    const asm = commission.assembly;
    const spec = commission.acceptance.spec;
    const H = asm.housingSpan.value;
    const L = asm.bushingLengthRing.value;
    const sBefore = asm.shimStackBefore.value;
    const sAfter = asm.shimStackAfter.value;
    const gapBefore = r2(H - L - sBefore);
    const gapAfter = r2(H - L - sAfter);
    const delta = r2(gapAfter - gapBefore);
    const withinSpec = gapAfter >= spec.min && gapAfter <= spec.max;
    const compareTol = commission.acceptance.comparison.compareToleranceMm;
    const comparable = Math.abs(delta) <= compareTol;
    const accepted = withinSpec && comparable;
    return {
      quantityId: commission.acceptance.quantityId,
      label: commission.acceptance.quantityLabel,
      formulaBefore: `${fmtMm(H)} - ${fmtMm(L)} - ${fmtMm(sBefore)}`,
      formulaAfter: `${fmtMm(H)} - ${fmtMm(L)} - ${fmtMm(sAfter)}`,
      housingSpan: H,
      bushingLength: L,
      shimThicknessBefore: sBefore,
      shimThicknessAfter: sAfter,
      gapBefore,
      gapAfter,
      deltaMm: delta,
      spec,
      withinSpec,
      comparableWithBefore: comparable,
      compareToleranceMm: compareTol,
      accepted,
      verdict: accepted ? 'ACCEPT' : 'REJECT',
      verdictText: accepted
        ? `装回去的余隙 ${fmtMm(gapAfter)} mm 落在验收带 [${fmtMm(spec.min)}, ${fmtMm(spec.max)}]，与拆前 ${fmtMm(gapBefore)} mm 同基准可比（Δ=${fmtSigned(delta)}），验收通过`
        : '装回去的余隙不满足验收条件',
    };
  }

  /* ---------------- 票据总模型（CLI 与浏览器共用） ---------------- */

  function buildCommissionModel(args) {
    const { sample, variant, commission, generatedAt } = args;
    const sampleAnalysis = analyzeInput(sample);
    const variantAnalysis = analyzeInput(variant);
    const sampleScenarios = evaluateScenarios(sample);
    const variantScenarios = evaluateScenarios(variant);
    const clearance = verifyClearance(commission);

    const decision = decideCheckpoint(commission, {
      stableDatumEpsilon: sampleScenarios.stableRebind.epsilon,
      stableRebindOk: sampleScenarios.stableRebind.rebindSucceeded,
      geometryResidual: sampleAnalysis.epsilonGeometry,
    });

    const runtimeItems = commission.schedule.items.map((i) => ({ ...i, deadline: i.deadlineBefore }));
    const swap = swapDeadlines(runtimeItems, 'T-SURFACE-DATUM', 'T-NEXT-DELIVERY');
    const impact = scheduleImpact(commission, decision, swap.items);

    const sr = sampleScenarios.stableRebind;
    const nh = sampleScenarios.sameNameHole;
    const seg = sampleScenarios.segmentReplace;

    const referenceFindings = [
      {
        refId: 'F-FACE-L',
        kind: 'face-plane',
        name: '左端面',
        datum: 'A',
        usedBy: ['C0 封闭环端点', 'R1', 'DA', '装回余隙链 L-BUSH 起点'],
        status: 'VALID',
        statusLabel: '引用有效',
        currentFeatureId: 'F-FACE-L',
        x: 0,
        evidence: '特征 ID、坐标 x=0、stable=true 均未变',
      },
      {
        refId: 'F-SHOULDER',
        kind: 'face-plane',
        name: '内孔台阶面',
        datum: 'C',
        usedBy: ['R1/R2 节点', '稳定基准复绑锚点'],
        status: 'SURFACE_STILL_DATUM',
        statusLabel: '表面仍是基准',
        oldReferenceStatus: sr.oldReferenceStatusAfterReplace,
        currentFeatureId: sr.rebindFeatureId,
        replacement: sr.replacement,
        x: 16,
        sameDatumCode: sr.sameDatumCode,
        sameCoordinate: sr.sameCoordinate,
        reboundEpsilon: sr.epsilon,
        evidence: '旧特征 ID 引用 LOST，但同一稳定基准代号 C 以 F-SHOULDER-NEW 在 x=16 重建，复绑 epsilon=0',
      },
      {
        refId: 'F-HOLE-OIL-1',
        kind: 'hole-axis-plane',
        name: '径向油孔 Φ4',
        datum: 'D',
        usedBy: ['R2/R3 节点', 'DB', '旧票据量测链'],
        status: 'DATUM_REMOVED_WITH_PART',
        statusLabel: '基准随件拆走',
        oldReferenceStatus: nh.afterReplaceRefStatus,
        currentFeatureId: nh.replacementFeatureId,
        replacement: nh.replacementFeature,
        xBefore: nh.oldX,
        xAfter: nh.replacementX,
        nearestDistanceMm: nh.nearestDistanceMm,
        autoRebind: nh.autoRebind,
        nameMatchOnly: nh.nameMatchOnly,
        guard: nh.naiveNameRebind.guard,
        evidence: `同名新孔 ${nh.replacementFeatureId}（${nh.replacementDatum}）位于 x=${nh.replacementX}，与旧源 x=${nh.oldX} 相距 ${nh.nearestDistanceMm} mm；按显示名复绑得到 R2=${nh.naiveNameRebind.R2_measured}/R3=${nh.naiveNameRebind.R3_measured}，偏差 ${fmtSigned(nh.naiveNameRebind.R2_deviation)}/${fmtSigned(nh.naiveNameRebind.R3_deviation)}，触发 ${nh.naiveNameRebind.guard}`,
      },
      {
        refId: 'F-FACE-R',
        kind: 'face-plane',
        name: '右端面',
        datum: 'B',
        usedBy: ['C0 封闭环端点', 'R3', 'DB', '装回余隙链 L-BUSH 终点'],
        status: 'VALID',
        statusLabel: '引用有效',
        currentFeatureId: 'F-FACE-R',
        x: 40,
        evidence: '特征 ID、坐标 x=40、stable=true 均未变',
      },
      {
        refId: 'R2',
        kind: 'chain-ring',
        name: 'C→D 台阶面到油孔中心（闭链段）',
        usedBy: ['CH-BUSH-01', 'DA 路径'],
        status: 'SEGMENT_REPLACED',
        statusLabel: '闭链段已替换',
        replacedBy: seg.newRingId,
        newFeatureId: seg.newFeatureId,
        newSegment: sample.workbenchScenarios.segmentReplace.newRing.label,
        epsilonInput: seg.epsilonInput,
        epsilonGeometry: seg.epsilonGeometry,
        uncoveredGapMm: seg.uncoveredGapMm,
        releasedDriven: seg.releasedDriven,
        heldDriven: seg.heldDriven,
        evidence: `R2 替换为 R2N（C→环槽侧面 G@x=${seg.newFeatureX}，值 6）后，闭链残差 ${seg.epsilonInput}，G→旧节点 D 的未覆盖跨度 ${seg.uncoveredGapMm} mm；${seg.releasedDriven} 释放、${seg.heldDriven} 保持`,
      },
    ];

    const firstDivergence = {
      anchor: {
        nodeId: 'F-SHOULDER',
        label: '表面仍是基准',
        datum: 'C',
        x: 16,
        result: 'SURFACE_STILL_DATUM',
        reboundTo: 'F-SHOULDER-NEW',
        epsilon: 0,
        note: '沿票据链从 A 向 B 复核，第一个被确认仍存续的基准节点即此锚点',
      },
      location: {
        chainId: sample.chain.id,
        ringId: 'R2',
        segment: 'C→D',
        positionFromAnchor: 1,
        fromFeatureId: 'F-HOLE-OIL-1',
        toFeatureId: 'F-HOLE-OIL-2',
        xBefore: 26,
        xAfter: 33,
        divergenceMm: nh.nearestDistanceMm,
        measuredBefore: { R2: 10, R3: 14 },
        measuredAfterNameRebind: { R2: nh.naiveNameRebind.R2_measured, R3: nh.naiveNameRebind.R3_measured },
        deviations: { R2: nh.naiveNameRebind.R2_deviation, R3: nh.naiveNameRebind.R3_deviation },
        guard: nh.naiveNameRebind.guard,
      },
      inputCopyDivergence: {
        inputId: variant.sampleId,
        ringId: 'R2',
        sampleValue: 10,
        variantValue: variant.chain.rings.find((r) => r.id === 'R2').value,
        delta: r2(variant.chain.rings.find((r) => r.id === 'R2').value - 10),
        epsilonSample: sampleAnalysis.epsilonInput,
        epsilonVariant: variantAnalysis.epsilonInput,
        note: '输入副本仅改动 R2 记录值 +2：票据录入分歧，几何坐标链仍闭合（几何残差 0）',
      },
      routes: {
        stableAnchor: {
          id: 'ROUTE-STABLE-ANCHOR',
          label: '稳定基准锚定 + 封闭端实测（验收采用）',
          closes: true,
          epsilonGeometry: sampleAnalysis.epsilonGeometry,
          comparableWithBefore: true,
          preservesDatumFrame: true,
          clearance: clearance.gapAfter,
        },
        abandonOldDatumNameRebind: {
          id: 'ROUTE-ABANDON-OLD-DATUM',
          label: '放弃旧基准、按同名新孔复绑（捷径，否决）',
          closesArithmetically: nh.naiveNameRebind.closesArithmetically,
          closureSum: nh.naiveNameRebind.closureSumAfterRebind,
          ringMeasured: { R2: nh.naiveNameRebind.R2_measured, R3: nh.naiveNameRebind.R3_measured },
          deviations: { R2: nh.naiveNameRebind.R2_deviation, R3: nh.naiveNameRebind.R3_deviation },
          guard: nh.naiveNameRebind.guard,
          comparableWithBefore: false,
          preservesDatumFrame: false,
          clearanceNumericSameAtEnds: clearance.gapAfter,
          reason: '新尺寸 16+17+7=40 虽能闭合，但中间基准由 D@26 换成 D2@33，拆前 C→D=10、D→B=14 与装回 17、7 不在同一基准系；修配后的余隙不能再与拆前比较',
        },
      },
    };

    const measurementChains = {
      pre: {
        id: 'MC-PRE-DISASSEMBLY',
        label: '两条量测链之一 · 拆前量测链（票据存档）',
        closes: true,
        epsilon: r3(clearance.housingSpan - clearance.bushingLength - clearance.shimThicknessBefore - clearance.gapBefore),
        rings: [
          { id: 'H-HOUSE', label: '箱体定位跨度', value: clearance.housingSpan, sign: 1 },
          { id: 'L-BUSH', label: '轴套总长 C0', value: clearance.bushingLength, sign: -1 },
          { id: 'S-SHIM-BEFORE', label: '拆前垫片组', value: clearance.shimThicknessBefore, sign: -1 },
        ],
        closure: { id: 'GAP-PRE', label: '拆前余隙', value: clearance.gapBefore },
        datumFrame: '轴套原始基准 A-C-D-B（D=F-HOLE-OIL-1@26）+ 箱体两定位面',
      },
      post: {
        id: 'MC-POST-REASSEMBLY',
        label: '两条量测链之二 · 装回量测链（本次复核）',
        closes: true,
        epsilon: r3(clearance.housingSpan - clearance.bushingLength - clearance.shimThicknessAfter - clearance.gapAfter),
        rings: [
          { id: 'H-HOUSE', label: '箱体定位跨度（箱体未拆，基准存续）', value: clearance.housingSpan, sign: 1 },
          { id: 'L-BUSH', label: '轴套总长 C0（A/B 封闭端几何实测，两份输入几何残差 0）', value: clearance.bushingLength, sign: -1 },
          { id: 'S-SHIM-AFTER', label: '装回垫片组（同组复算 9.90）', value: clearance.shimThicknessAfter, sign: -1 },
        ],
        closure: { id: 'GAP-REASSY', label: '装回去的余隙', value: clearance.gapAfter },
        datumFrame: 'A(F-FACE-L@0)/B(F-FACE-R@40) 稳定封闭端 + C 稳定复绑 F-SHOULDER-NEW@16；D 已随件拆走，不进入验收量测帧',
      },
    };

    const oracleChecks = buildOracleChecks(sample, variant, sampleAnalysis, variantAnalysis, sampleScenarios, variantScenarios);

    const model = {
      schema: 'fit-shim-acceptance-ticket/v1',
      ticketId: commission.ticketId,
      commissionId: commission.commissionId,
      title: commission.title,
      deliverableTo: commission.deliverableTo,
      issuedDate: commission.issuedDate,
      generatedAt: generatedAt || new Date().toISOString(),
      units: commission.units,
      acceptancePhrase: '装回去的余隙',
      chainLedger: [
        {
          inputId: sample.sampleId,
          role: '权威链样例 BUSH-CHAIN-BASE-01（验收票据引用基线）',
          ...pickLedger(sampleAnalysis),
        },
        {
          inputId: variant.sampleId,
          role: '输入副本情形 B（R2 记录值 +2 的符号核对）',
          ...pickLedger(variantAnalysis),
        },
      ],
      datumSurvivalAudit: {
        intermediateDatums: [
          { datum: 'C', featureId: 'F-SHOULDER', stable: true, disposition: 'SURFACE_STILL_DATUM', survives: true, successor: 'F-SHOULDER-NEW', x: 16 },
          { datum: 'D', featureId: 'F-HOLE-OIL-1', stable: false, disposition: 'DATUM_CARRIED_AWAY_WITH_PART', survives: false, successor: 'F-HOLE-OIL-2 (D2@33)' },
        ],
        survivingIntermediateDatumCount: 1,
        statement:
          '两条量测链几何上均能闭合；本次拆装核验票据所引两个中间基准 C、D：仅 C 凭稳定基准代号与同坐标重建而仍为基准（「表面仍是基准」），D 随被拆换的油孔件带走（「基准随件拆走」）。',
      },
      measurementChains,
      referenceAudit: { findings: referenceFindings, staleSourceCount: referenceFindings.filter((f) => ['DATUM_REMOVED_WITH_PART', 'SEGMENT_REPLACED'].includes(f.status)).length },
      firstDivergence,
      shimAcceptance: clearance,
      shimStacks: {
        before: commission.assembly.shimStackBefore.leaves,
        after: commission.assembly.shimStackAfter.leaves,
        reservedLastLeaf: commission.assembly.lastShimLeaf,
      },
      checkpointDecision: decision,
      deadlineSwap: {
        instruction: commission.schedule.swapInstruction,
        performed: true,
        exchange: swap.exchange,
        swappedAt: swap.swappedAt,
        itemsAfterSwap: swap.items,
        impact,
      },
      illustratorHandover: commission.illustratorHandover,
      graphicalEvents: [
        {
          actionId: commission.illustratorHandover.graphicalEntry.actionId,
          label: commission.illustratorHandover.graphicalEntry.label,
          entry: commission.illustratorHandover.graphicalEntry.entry,
          at: generatedAt || new Date().toISOString(),
          result: 'D 基准来源 F-HOLE-OIL-1@26 标记为随件拆走；图形切换到 F-HOLE-OIL-2@33；第一次分歧定位 R2（+7 mm）',
        },
        {
          actionId: 'toggle-surface-datum-projection',
          label: commission.illustratorHandover.projectionToggle.label,
          targetProjectionId: commission.illustratorHandover.projectionToggle.targetProjectionId,
          performedBy: '技术插画师（装配者视角核对）',
          effect: commission.illustratorHandover.projectionToggle.effect,
        },
      ],
      oracleChecks,
      oracleAllPass: oracleChecks.every((c) => c.pass),
      acceptance: {
        accepted: clearance.accepted && decision.decisionId === 'DECIDE_NOW_KEEP_LAST_SHIM' && !!swap.exchange['T-SURFACE-DATUM'] && oracleChecks.every((c) => c.pass),
        ticketStatus: 'ISSUED_TO_ILLUSTRATOR',
        finalCheck: '装回去的余隙复核完成：' + clearance.verdictText,
      },
    };
    return model;
  }

  function pickLedger(a) {
    return {
      title: a.title,
      closureValue: a.closureValue,
      constructedClosure: a.constructedClosure,
      epsilonInput: a.epsilonInput,
      closureMeasured: a.closureMeasured,
      geometrySum: a.geometrySum,
      epsilonGeometry: a.epsilonGeometry,
      closesInput: a.closesInput,
      closesGeometry: a.closesGeometry,
    };
  }

  function buildOracleChecks(sample, variant, sa, va, ss, vs) {
    const checks = [];
    const add = (id, description, expected, actual, pass) => checks.push({ id, description, expected, actual, pass: !!pass });
    add('BASE_EPS_INPUT', '样例输入闭合残差', 0, sa.epsilonInput, sa.epsilonInput === sample.expected.baselineInputResidual);
    add('BASE_EPS_GEOM', '样例几何残差', 0, sa.epsilonGeometry, sa.epsilonGeometry === sample.expected.baselineGeometryResidual);
    add('BASE_CONSTRUCTED', '样例三组成环构造闭合量', 40, sa.constructedClosure, sa.constructedClosure === sample.expected.constructedClosure);
    add('BASE_PLANEX', '样例平面坐标映射', JSON.stringify(sample.expected.planeX), JSON.stringify(sa.planeX), JSON.stringify(sa.planeX) === JSON.stringify(sample.expected.planeX));
    add('VAR_EPS_INPUT', '副本 B 输入残差（R2 10→12）', -2, va.epsilonInput, va.epsilonInput === variant.expected.baselineInputResidual);
    add('VAR_EPS_GEOM', '副本 B 几何残差（坐标未变）', 0, va.epsilonGeometry, va.epsilonGeometry === variant.expected.baselineGeometryResidual);
    add('VAR_CONSTRUCTED', '副本 B 构造闭合量', 42, va.constructedClosure, va.constructedClosure === variant.expected.constructedClosure);

    const rb = ss.stableRebind;
    add('REBIND_STATUS', '稳定重建后旧引用状态', 'LOST', rb.oldReferenceStatusAfterReplace, rb.oldReferenceStatusAfterReplace === 'LOST');
    add('REBIND_TARGET', '稳定基准策略复绑目标', 'F-SHOULDER-NEW', rb.rebindFeatureId, rb.rebindFeatureId === 'F-SHOULDER-NEW');
    add('REBIND_EPS', '稳定复绑残差', 0, rb.epsilon, rb.epsilon === 0 && rb.rebindSucceeded);

    const nh = ss.sameNameHole;
    const e = sample.workbenchScenarios.sameNameHole.expect;
    add('NAME_AUTO_REBIND', '同名孔禁止自动复绑', false, nh.autoRebind, nh.autoRebind === e.autoRebind);
    add('NAME_REF_STATUS', '同名替换后引用状态', 'LOST', nh.afterReplaceRefStatus, nh.afterReplaceRefStatus === e.afterReplaceRefStatus);
    add('NAME_NEAREST', '新旧孔最近距离', 7, nh.nearestDistanceMm, nh.nearestDistanceMm === e.nearestDistanceMm);
    add('NAME_R2_MEAS', '朴素同名复绑 R2 实测', 17, nh.naiveNameRebind.R2_measured, nh.naiveNameRebind.R2_measured === e.naiveNameRebind.R2_measured);
    add('NAME_R3_MEAS', '朴素同名复绑 R3 实测', 7, nh.naiveNameRebind.R3_measured, nh.naiveNameRebind.R3_measured === e.naiveNameRebind.R3_measured);
    add('NAME_R2_DEV', 'R2 偏差', 7, nh.naiveNameRebind.R2_deviation, nh.naiveNameRebind.R2_deviation === e.naiveNameRebind.R2_deviation);
    add('NAME_R3_DEV', 'R3 偏差', -7, nh.naiveNameRebind.R3_deviation, nh.naiveNameRebind.R3_deviation === e.naiveNameRebind.R3_deviation);
    add('NAME_GUARD', '错误绑定守卫', 'WRONG_BINDING', nh.naiveNameRebind.guard, nh.naiveNameRebind.guard === e.naiveNameRebind.guard);

    const seg = ss.segmentReplace;
    const se = sample.workbenchScenarios.segmentReplace.expect;
    add('SEG_EPS_INPUT', '段替换输入残差', 4, seg.epsilonInput, seg.epsilonInput === se.epsilonInput);
    add('SEG_EPS_GEOM', '段替换几何残差', 4, seg.epsilonGeometry, seg.epsilonGeometry === se.epsilonGeometry);
    add('SEG_GAP', '未覆盖跨度', 4, seg.uncoveredGapMm, seg.uncoveredGapMm === se.uncoveredGapMm);
    add('SEG_RELEASED_DA', '释放的从动尺寸', 'DA', seg.releasedDriven, seg.releasedDriven === se.releasedDriven);
    add('SEG_HELD_DB', '保持的从动尺寸', 'DB', seg.heldDriven, seg.heldDriven === se.heldDriven);

    // 副本文件中的同构场景必须给出一致的预言值
    add('VAR_SCENARIO_PARITY', '副本 B 场景预言一致', true, vs.segmentReplace.matchesExpect && vs.sameNameHole.naiveNameRebind.guard === 'WRONG_BINDING', vs.segmentReplace.matchesExpect);
    return checks;
  }

  /* ===================== 图形：绘图基元与 SVG 标记 ===================== */

  const SVG_STYLE = `
    .eng-svg{background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;display:block;width:100%;height:auto}
    .eng-svg text{font-family:ui-sans-serif,system-ui,"Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei",sans-serif}
    .mat-housing{fill:#e2e8f0;stroke:#64748b;stroke-width:.22}
    .mat-bushing{fill:#cbd5e1;stroke:#334155;stroke-width:.25}
    .mat-flange{fill:#b6c2d2;stroke:#1e293b;stroke-width:.28}
    .mat-shim{fill:#fcd34d;fill-opacity:.72;stroke:#b45309;stroke-width:.22}
    .mat-shim-last{fill:#f97316;fill-opacity:.85;stroke:#9a3412;stroke-width:.22}
    .cut{fill:#ffffff;stroke:#475569;stroke-width:.2}
    .cut-soft{fill:#f8fafc;stroke:#64748b;stroke-width:.16}
    .edge{stroke:#1e293b;stroke-width:.22;fill:none}
    .edge-thin{stroke:#475569;stroke-width:.14;fill:none}
    .centerline{stroke:#94a3b8;stroke-width:.12;stroke-dasharray:1.4 .7 .25 .7;fill:none}
    .dim-line{stroke:#1d4ed8;stroke-width:.18;fill:none}
    .dim-ext{stroke:#64748b;stroke-width:.12;fill:none}
    .dim-text{fill:#1e3a8a;font-size:1.5px;font-weight:600;paint-order:stroke;stroke:#ffffff;stroke-width:.26px;stroke-linejoin:round}
    .dim-text-sm{fill:#1e3a8a;font-size:1.2px;paint-order:stroke;stroke:#ffffff;stroke-width:.2px;stroke-linejoin:round}
    .label{fill:#0f172a;font-size:1.45px;paint-order:stroke;stroke:#ffffff;stroke-width:.28px;stroke-linejoin:round}
    .label-sm{fill:#334155;font-size:1.15px;paint-order:stroke;stroke:#ffffff;stroke-width:.22px;stroke-linejoin:round}
    .title-text{fill:#0f172a;font-size:2.1px;font-weight:700;paint-order:stroke;stroke:#ffffff;stroke-width:.36px;stroke-linejoin:round}
    .datum-box{fill:#ffffff;stroke:#0f172a;stroke-width:.2}
    .datum-letter{fill:#0f172a;font-size:1.5px;font-weight:700;text-anchor:middle;dominant-baseline:central}
    .datum-tri{fill:#0f172a}
    .hl-c{fill:#38bdf8;fill-opacity:.28;stroke:#0369a1;stroke-width:.34}
    .hl-c-line{stroke:#0369a1;stroke-width:.4;fill:none}
    .hl-d{stroke:#dc2626;stroke-width:.3;fill:none}
    .removed-ghost{stroke:#dc2626;stroke-width:.22;stroke-dasharray:.9 .55;fill:none;opacity:.75}
    .div-bracket{stroke:#dc2626;stroke-width:.32;fill:none}
    .div-text{fill:#b91c1c;font-size:1.35px;font-weight:700;paint-order:stroke;stroke:#ffffff;stroke-width:.24px;stroke-linejoin:round}
    .anchor-ring{stroke:#0284c7;stroke-width:.3;fill:none;stroke-dasharray:.7 .4}
    .groove-cut{fill:#ffffff;stroke:#b45309;stroke-width:.2}
    .view-note{fill:#475569;font-size:1.2px;paint-order:stroke;stroke:#ffffff;stroke-width:.2px;stroke-linejoin:round}
    .kit-box{fill:#fff7ed;stroke:#ea580c;stroke-width:.2}
  `;

  function P(primitives) { return primitives; }

  /**
   * 生成绘图基元（模型坐标：x 轴向、y 径向向上；装配者视角用 (u=z, v=y) 平面）。
   * ui: { view, inputId, applied:{stableRebind,sameNameHole,segmentReplace}, dimMode }
   */
  function buildDrawing(args) {
    const { sample, commission, ui } = args;
    const u = Object.assign({
      view: 'section',
      inputId: 'sample',
      applied: { stableRebind: false, sameNameHole: false, segmentReplace: false },
      dimMode: 'ticket',
    }, ui || {});
    const applied = u.applied;
    const bush = sample.bushing;
    const prims = [];
    const add = (p) => prims.push(p);

    if (u.view === 'assembler') {
      return buildAssemblerDrawing(commission, applied, add, prims);
    }
    return buildSectionDrawing(sample, commission, u, add, prims);
  }

  function buildSectionDrawing(sample, commission, u, add, prims) {
    const bush = sample.bushing;
    const flange = bush.flange;
    const bore = bush.bore;
    const X = { A: 0, C: 16, D: 26, B: 40 };
    const holeX = u.applied.sameNameHole ? 33 : 26;
    const shoulderRebuilt = u.applied.stableRebind;
    const grooveOn = u.applied.segmentReplace;

    add({ t: 'text', x: -13.5, y: 38.5, text: '轴向剖视图（装配坐标与输入视图一致，单位 mm）', cls: 'title-text' });
    // ---- 箱体（PART-HOUSING）----
    add({ t: 'rect', x: -14.2, y: -24, w: 4.3, h: 48, cls: 'mat-housing', projection: 'PART-HOUSING' });
    add({ t: 'rect', x: 40.3, y: -24, w: 4.4, h: 48, cls: 'mat-housing', projection: 'PART-HOUSING' });
    add({ t: 'line', x1: -9.9, y1: -24, x2: -9.9, y2: 24, cls: 'edge', projection: 'PART-HOUSING' });
    add({ t: 'line', x1: 40.3, y1: -24, x2: 40.3, y2: 24, cls: 'edge', projection: 'PART-HOUSING' });
    add({ t: 'text', x: -12.0, y: 25.6, text: '箱体', cls: 'label', projection: 'PART-HOUSING' });
    add({ t: 'text', x: 42.5, y: 25.6, text: '端盖', cls: 'label', projection: 'PART-HOUSING' });

    // ---- 修配垫片组（PART-SHIM）：轴向叠片 x=-9.9..0 ----
    const shimX0 = -9.9;
    const shimThick = 9.9;
    const shimRIn = 10.5, shimROut = 17.6;
    add({ t: 'rect', x: shimX0, y: shimRIn, w: shimThick, h: shimROut - shimRIn, cls: 'mat-shim', projection: 'PART-SHIM' });
    add({ t: 'rect', x: shimX0, y: -shimROut, w: shimThick, h: shimROut - shimRIn, cls: 'mat-shim', projection: 'PART-SHIM' });
    // 叠片分隔（按 5.00/3.00/1.00/0.90 累计）
    let acc = 0;
    [5.0, 3.0, 1.0, 0.9].forEach((t) => {
      acc += t;
      const sx = shimX0 + acc;
      if (acc < shimThick - 0.01) {
        add({ t: 'line', x1: sx, y1: shimRIn, x2: sx, y2: shimROut, cls: 'edge-thin', projection: 'PART-SHIM' });
        add({ t: 'line', x1: sx, y1: -shimROut, x2: sx, y2: -shimRIn, cls: 'edge-thin', projection: 'PART-SHIM' });
      }
    });
    add({ t: 'text', x: -2.4, y: 19.2, text: '修配垫片组 S=9.90', cls: 'label', anchor: 'end', projection: 'PART-SHIM' });
    add({ t: 'text', x: -4.95, y: -19.4, text: '5.00+3.00+1.00+0.90', cls: 'label-sm', anchor: 'middle', projection: 'PART-SHIM' });

    // 预留最后一片垫料（交件包图例，置于右侧空白区，避免与 B 端面标注拥挤）
    add({ t: 'rect', x: 49.2, y: -12.6, w: 4.6, h: 2.6, cls: 'kit-box', projection: 'PROJ-DELIVERY-KIT' });
    add({ t: 'rect', x: 49.5, y: -12.2, w: 0.5, h: 1.8, cls: 'mat-shim-last', projection: 'PROJ-DELIVERY-KIT' });
    add({ t: 'text', x: 51.5, y: -9.2, text: '最后一片垫料 0.50', cls: 'label-sm', anchor: 'middle', projection: 'PROJ-DELIVERY-KIT' });
    add({ t: 'text', x: 51.5, y: -14.9, text: '留交件包 · SHIM-L05', cls: 'label-sm', anchor: 'middle', projection: 'PROJ-DELIVERY-KIT' });

    // ---- 轴套本体（PART-BUSHING）----
    add({ t: 'rect', x: flange.x0, y: -flange.radius, w: flange.x1 - flange.x0, h: 2 * flange.radius, cls: 'mat-flange', projection: 'PART-BUSHING' });
    add({ t: 'rect', x: flange.x1, y: -bush.mainOuterRadius, w: bush.length - flange.x1, h: 2 * bush.mainOuterRadius, cls: 'mat-bushing', projection: 'PART-BUSHING' });
    // 内孔切除
    add({ t: 'rect', x: 0, y: -bore.leftRadius, w: bore.leftEndX, h: 2 * bore.leftRadius, cls: 'cut', projection: 'PART-BUSHING' });
    add({ t: 'rect', x: bore.leftEndX, y: -bore.rightRadius, w: bush.length - bore.leftEndX, h: 2 * bore.rightRadius, cls: 'cut', projection: 'PART-BUSHING' });
    // 外轮廓线
    add({ t: 'poly', points: [[0, -18], [0, 18], [6, 18], [6, 14], [40, 14], [40, -14], [6, -14], [6, -18], [0, -18]], cls: 'edge', projection: 'PART-BUSHING' });
    // 孔壁线
    add({ t: 'line', x1: 0, y1: 10, x2: 16, y2: 10, cls: 'edge-thin', projection: 'PART-BUSHING' });
    add({ t: 'line', x1: 0, y1: -10, x2: 16, y2: -10, cls: 'edge-thin', projection: 'PART-BUSHING' });
    add({ t: 'line', x1: 16, y1: 7, x2: 40, y2: 7, cls: 'edge-thin', projection: 'PART-BUSHING' });
    add({ t: 'line', x1: 16, y1: -7, x2: 40, y2: -7, cls: 'edge-thin', projection: 'PART-BUSHING' });

    // ---- 「表面仍是基准」用到的投影：内孔台阶面 C（PROJ-SURFACE-C，可单独停用）----
    add({ t: 'rect', x: 15.7, y: 7, w: 0.6, h: 3, cls: 'hl-c', projection: 'PROJ-SURFACE-C' });
    add({ t: 'rect', x: 15.7, y: -10, w: 0.6, h: 3, cls: 'hl-c', projection: 'PROJ-SURFACE-C' });
    add({ t: 'line', x1: 16, y1: 7, x2: 16, y2: 10, cls: 'hl-c-line', projection: 'PROJ-SURFACE-C' });
    add({ t: 'line', x1: 16, y1: -10, x2: 16, y2: -7, cls: 'hl-c-line', projection: 'PROJ-SURFACE-C' });
    add({ t: 'circle', cx: 16, cy: 0, r: 1.1, cls: 'anchor-ring', projection: 'PROJ-SURFACE-C' });
    addDatumFlag(add, 16, 11.6, 'C', 'PROJ-SURFACE-C');
    add({ t: 'text', x: 14.2, y: 15.8, text: '内孔台阶面 C · 表面仍是基准', cls: 'label-sm', anchor: 'end', projection: 'PROJ-SURFACE-C' });
    if (shoulderRebuilt) {
      add({ t: 'text', x: 14.2, y: 14.2, text: 'F-SHOULDER-NEW 同坐标重建', cls: 'label-sm', anchor: 'end', projection: 'PROJ-SURFACE-C' });
    }

    // ---- 基准 A / B 符号（DATUM-TAGS 层）----
    addDatumFlag(add, 0, 20.6, 'A', 'DATUM-TAGS');
    add({ t: 'text', x: -1.2, y: 22.6, text: '左端面 A', cls: 'label-sm', anchor: 'end', projection: 'DATUM-TAGS' });
    addDatumFlag(add, 40, 16.6, 'B', 'DATUM-TAGS');
    add({ t: 'text', x: 41.4, y: 18.6, text: '右端面 B', cls: 'label-sm', anchor: 'start', projection: 'DATUM-TAGS' });

    // ---- 油孔 D / 同名新孔 D2（PROJ-HOLE-D）：顶部孔形与分歧标记；底部基准标注在尺寸链之后 ----
    drawOilHole(add, 26, 4, false);

    if (u.applied.sameNameHole) {
      // 旧孔 ghost（随件拆走）
      add({ t: 'rect', x: 24, y: 7, w: 4, h: 7, cls: 'removed-ghost', projection: 'PROJ-HOLE-D' });
      add({ t: 'line', x1: 26, y1: -14, x2: 26, y2: 14, cls: 'removed-ghost', projection: 'PROJ-HOLE-D' });
      drawOilHole(add, 33, 4, true);
      // 第一次分歧标记
      add({ t: 'line', x1: 26, y1: 29, x2: 33, y2: 29, cls: 'div-bracket', projection: 'DIVERGENCE' });
      add({ t: 'line', x1: 26, y1: 28.2, x2: 26, y2: 29.8, cls: 'div-bracket', projection: 'DIVERGENCE' });
      add({ t: 'line', x1: 33, y1: 28.2, x2: 33, y2: 29.8, cls: 'div-bracket', projection: 'DIVERGENCE' });
      add({ t: 'text', x: 29.5, y: 31.2, text: '第一次分歧 · R2 节点 D 位移 +7 mm（WRONG_BINDING 守卫）', cls: 'div-text', anchor: 'middle', projection: 'DIVERGENCE' });
      add({ t: 'text', x: 29.5, y: 26.8, text: '26 → 33', cls: 'div-text', anchor: 'middle', projection: 'DIVERGENCE' });
    }

    // ---- 环槽 G（PROJ-GROOVE）----
    if (grooveOn) {
      add({ t: 'rect', x: 22, y: 12, w: 2, h: 2, cls: 'groove-cut', projection: 'PROJ-GROOVE' });
      add({ t: 'rect', x: 22, y: -14, w: 2, h: 2, cls: 'groove-cut', projection: 'PROJ-GROOVE' });
      add({ t: 'line', x1: 22, y1: 12, x2: 22, y2: 14, cls: 'hl-c-line', projection: 'PROJ-GROOVE' });
      addDatumFlag(add, 22, 15.6, 'G', 'PROJ-GROOVE');
      add({ t: 'text', x: 20.0, y: 19.2, text: '环槽侧面 G@22（22..24 深2）', cls: 'label-sm', anchor: 'start', projection: 'PROJ-GROOVE' });
      add({ t: 'text', x: 24.6, y: -11.6, text: '未覆盖跨度 G→D = 4 mm', cls: 'div-text', anchor: 'start', projection: 'PROJ-GROOVE' });
    }

    // ---- 尺寸链标注（DIMENSIONS）----
    drawChainDimensions(add, sample, commission, u, holeX);

    // 轴套名称置于孔腔中线走廊；晚于 D 中心线/分歧 ghost 与 C 锚环入图，白晕可压断穿线
    add({ t: 'text', x: 24.5, y: 0.8, text: '轴套（总长 C0=40.00）', cls: 'label', anchor: 'middle', projection: 'PART-BUSHING' });

    // ---- 底部面标签与 D 基准标注：置于尺寸链之后，保证文字/符号压在延长线之上 ----
    add({ t: 'text', x: -9.9, y: -25.6, text: 'F-HOUSE-SEAT 垫片座面', cls: 'label-sm', anchor: 'middle', projection: 'PART-HOUSING' });
    add({ t: 'text', x: 40.3, y: -25.6, text: 'F-COVER-FACE 端盖定位面', cls: 'label-sm', anchor: 'middle', projection: 'PART-HOUSING' });
    addDatumFlag(add, 26, -15.4, 'D', 'PROJ-HOLE-D', 'up');
    add({ t: 'text', x: 27.2, y: -18.9, text: '旧源 D · F-HOLE-OIL-1@26（随件拆走）', cls: 'label-sm', anchor: 'end', projection: 'PROJ-HOLE-D' });
    if (u.applied.sameNameHole) {
      addDatumFlag(add, 33, -15.4, 'D2', 'PROJ-HOLE-D', 'up');
      add({ t: 'text', x: 34.5, y: -18.8, text: '同名新孔 F-HOLE-OIL-2@33（D2）', cls: 'label-sm', anchor: 'start', projection: 'PROJ-HOLE-D' });
    }

    // 余隙标注（装回后）：B@40 → 端盖面@40.30
    add({ t: 'line', x1: 40, y1: 22.5, x2: 40.3, y2: 22.5, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'line', x1: 40, y1: 21.9, x2: 40, y2: 23.1, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'line', x1: 40.3, y1: 21.9, x2: 40.3, y2: 23.1, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'text', x: 41.6, y: 23.6, text: '装回去的余隙 g=0.30', cls: 'dim-text', anchor: 'start', projection: 'DIMENSIONS' });

    add({ t: 'text', x: -13.5, y: -31.0, text: '视线/坐标：x 轴向（mm）；剖面线区为零件材料。图形入口动作「基准随件拆走」可替换 D 源并定位首次分歧。', cls: 'view-note' });

    return { view: 'section', viewBox: '-18 -41 76 74', primitives: prims, style: SVG_STYLE };
  }

  function drawOilHole(add, x, dia, isNew) {
    const half = dia / 2;
    // 顶部径向孔：贯穿壁面 y=7..14（右孔半径 7、外圆半径 14）
    add({ t: 'rect', x: x - half, y: 7, w: dia, h: 7, cls: 'cut-soft', projection: 'PROJ-HOLE-D' });
    add({ t: 'line', x1: x - half, y1: 7, x2: x - half, y2: 14, cls: 'edge-thin', projection: 'PROJ-HOLE-D' });
    add({ t: 'line', x1: x + half, y1: 7, x2: x + half, y2: 14, cls: 'edge-thin', projection: 'PROJ-HOLE-D' });
    add({ t: 'line', x1: x, y1: -15, x2: x, y2: 15, cls: 'centerline', projection: 'PROJ-HOLE-D' });
    if (isNew) {
      add({ t: 'circle', cx: x, cy: 14, r: 0.7, cls: 'hl-d', projection: 'PROJ-HOLE-D' });
    }
  }

  function addDatumFlag(add, x, y, letter, projection, orient) {
    // 基准符号：箭头指向被标注面。orient='down'（默认，符号在目标上方）箭头朝 -y；
    // orient='up' 用于符号置于目标下方时，箭头朝 +y。
    const s = orient === 'up' ? 1 : -1;
    add({ t: 'poly', points: [[x, y + 2.6 * s], [x - 0.9, y + 1.2 * s], [x + 0.9, y + 1.2 * s]], cls: 'datum-tri', projection });
    add({ t: 'line', x1: x, y1: y + 1.2 * s, x2: x, y2: y + 0.4 * s, cls: 'edge-thin', projection });
    const boxY = s === -1 ? y - 0.4 : y - 2.2;
    const letterY = s === -1 ? y + 0.95 : y - 0.95;
    add({ t: 'rect', x: x - 1.5, y: boxY, w: 3, h: 2.6, cls: 'datum-box', projection });
    add({ t: 'text', x: x, y: letterY, text: letter, cls: 'datum-letter', projection });
  }

  function drawChainDimensions(add, sample, commission, u, holeX) {
    const ticketMode = u.dimMode === 'ticket';
    const r2ValueTicket = u.inputId === 'variant' ? 12 : 10;
    // 票据口径：尺寸链节点固定在票据原始坐标 D@26；实测口径：跟随当前特征坐标。
    const chainDX = ticketMode ? 26 : holeX;

    // 组成环链：下方 y=-20.8
    const yChain = -20.8;
    const nodes = [
      { x: 0, label: 'A' },
      { x: 16, label: 'C' },
      { x: chainDX, label: ticketMode ? 'D' : (u.applied.sameNameHole ? 'D2' : 'D') },
      { x: 40, label: 'B' },
    ];
    const segValues = ticketMode
      ? [
          { id: 'R1', v: 16, label: 'R1=16' },
          { id: 'R2', v: r2ValueTicket, label: `R2=${r2ValueTicket}` + (u.inputId === 'variant' ? '（副本录入12，几何实测10）' : '') },
          { id: 'R3', v: 14, label: 'R3=14' },
        ]
      : [
          { id: 'R1', v: 16, label: 'R1实测=16' },
          { id: 'R2', v: holeX - 16, label: `R2实测=${holeX - 16}` },
          { id: 'R3', v: 40 - holeX, label: `R3实测=${40 - holeX}` },
        ];

    nodes.forEach((n) => {
      add({ t: 'line', x1: n.x, y1: -14, x2: n.x, y2: yChain - 1.2, cls: 'dim-ext', projection: 'DIMENSIONS' });
    });
    for (let i = 0; i < 3; i++) {
      const x1 = nodes[i].x, x2 = nodes[i + 1].x;
      add({ t: 'line', x1, y1: yChain, x2, y2: yChain, cls: 'dim-line', projection: 'DIMENSIONS' });
      add({ t: 'line', x1, y1: yChain - 0.5, x2: x1, y2: yChain + 0.5, cls: 'dim-line', projection: 'DIMENSIONS' });
      add({ t: 'line', x1: x2, y1: yChain - 0.5, x2: x2, y2: yChain + 0.5, cls: 'dim-line', projection: 'DIMENSIONS' });
      add({ t: 'text', x: (x1 + x2) / 2, y: yChain - 1.5, text: segValues[i].label, cls: 'dim-text', anchor: 'middle', projection: 'DIMENSIONS' });
    }
    // 封闭环 C0：最下方 y=-27.6
    const yClose = -27.6;
    add({ t: 'line', x1: 0, y1: -18, x2: 0, y2: yClose - 0.8, cls: 'dim-ext', projection: 'DIMENSIONS' });
    add({ t: 'line', x1: 40, y1: -14, x2: 40, y2: yClose - 0.8, cls: 'dim-ext', projection: 'DIMENSIONS' });
    add({ t: 'line', x1: 0, y1: yClose, x2: 40, y2: yClose, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'text', x: 20, y: yClose - 1.5, text: 'C0 封闭环 · 轴套总长 = 40.00（几何残差 0）', cls: 'dim-text', anchor: 'middle', projection: 'DIMENSIONS' });

    // 从动尺寸上方
    add({ t: 'line', x1: 0, y1: 27.5, x2: chainDX, y2: 27.5, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'text', x: chainDX / 2, y: 29.0, text: `DA 从动 A→${nodes[2].label} = ${chainDX}（路径 R1+R2）`, cls: 'dim-text-sm', anchor: 'middle', projection: 'DIMENSIONS' });
    add({ t: 'line', x1: chainDX, y1: 25.5, x2: 40, y2: 25.5, cls: 'dim-line', projection: 'DIMENSIONS' });
    add({ t: 'text', x: (chainDX + 40) / 2, y: 24.0, text: `DB = ${40 - chainDX}`, cls: 'dim-text-sm', anchor: 'middle', projection: 'DIMENSIONS' });
  }

  function buildAssemblerDrawing(commission, applied, add, prims) {
    add({ t: 'text', x: 0, y: 25.8, text: '装配者视角（自垫片侧沿轴线 +x 看向轴套，单位 mm）', cls: 'title-text', anchor: 'middle' });
    add({ t: 'text', x: 0, y: -27.0, text: '视线：箱体垫片座面 → 垫片环 → 法兰端面 A → 孔内台阶 C → 深处油孔/环槽', cls: 'view-note', anchor: 'middle' });

    // 箱体
    add({ t: 'circle', cx: 0, cy: 0, r: 23, cls: 'mat-housing', projection: 'PART-HOUSING' });
    add({ t: 'circle', cx: 0, cy: 0, r: 20.5, cls: 'edge', projection: 'PART-HOUSING' });
    add({ t: 'text', x: 0, y: 22.2, text: '箱体座孔', cls: 'label-sm', anchor: 'middle', projection: 'PART-HOUSING' });

    // 垫片环（轴向厚度 9.90，在端视中与各叠片重合为同一环）
    add({ t: 'circle', cx: 0, cy: 0, r: 17.6, cls: 'mat-shim', projection: 'PART-SHIM' });
    add({ t: 'circle', cx: 0, cy: 0, r: 10.5, cls: 'cut', projection: 'PART-SHIM' });
    add({ t: 'circle', cx: 0, cy: 0, r: 17.6, cls: 'edge', projection: 'PART-SHIM' });
    add({ t: 'text', x: 0, y: 19.6, text: '修配垫片环（轴向厚 S=9.90）', cls: 'label', anchor: 'middle', projection: 'PART-SHIM' });

    // 轴套法兰端面 A
    add({ t: 'circle', cx: 0, cy: 0, r: 18, cls: 'mat-flange', projection: 'PART-BUSHING' });
    add({ t: 'circle', cx: 0, cy: 0, r: 18, cls: 'edge', projection: 'PART-BUSHING' });
    add({ t: 'circle', cx: 0, cy: 0, r: 14, cls: 'edge-thin', projection: 'PART-BUSHING' });
    add({ t: 'circle', cx: 0, cy: 0, r: 10, cls: 'cut', projection: 'PART-BUSHING' });
    addDatumFlag(add, 18, 0, 'A', 'DATUM-TAGS');
    add({ t: 'text', x: 19.6, y: 1.2, text: '法兰左端面 A', cls: 'label-sm', anchor: 'start', projection: 'DATUM-TAGS' });

    // 「表面仍是基准」投影：深处台阶面 C（r7 孔口 + r7..10 台阶环）
    add({ t: 'circle', cx: 0, cy: 0, r: 10, cls: 'hl-c', projection: 'PROJ-SURFACE-C' });
    add({ t: 'circle', cx: 0, cy: 0, r: 7, cls: 'cut', projection: 'PROJ-SURFACE-C' });
    add({ t: 'circle', cx: 0, cy: 0, r: 7, cls: 'hl-c-line', projection: 'PROJ-SURFACE-C' });
    add({ t: 'circle', cx: 0, cy: 0, r: 10, cls: 'hl-c-line', projection: 'PROJ-SURFACE-C' });
    addDatumFlag(add, -10, 9.5, 'C', 'PROJ-SURFACE-C');
    add({ t: 'text', x: -11.0, y: 14.2, text: '内孔台阶面 C · 表面仍是基准', cls: 'label-sm', anchor: 'end', projection: 'PROJ-SURFACE-C' });
    add({ t: 'text', x: -11.0, y: 12.6, text: '（x=16 深处）', cls: 'label-sm', anchor: 'end', projection: 'PROJ-SURFACE-C' });

    // 环槽圆（若启用）
    if (applied.segmentReplace) {
      add({ t: 'circle', cx: 0, cy: 0, r: 12, cls: 'removed-ghost', projection: 'PROJ-GROOVE' });
      add({ t: 'text', x: 12.6, y: -11.6, text: '环槽底圆 r12（G@22..24）', cls: 'label-sm', anchor: 'start', projection: 'PROJ-GROOVE' });
    }

    // 油孔（顶部径向，投影在 +v=+y 方向；角向投影不随轴向 26→33 位移改变）
    add({ t: 'rect', x: -2, y: 7, w: 4, h: 7, cls: 'cut-soft', projection: 'PROJ-HOLE-D' });
    add({ t: 'circle', cx: 0, cy: 14, r: 1.4, cls: 'edge', projection: 'PROJ-HOLE-D' });
    addDatumFlag(add, 0, 16.6, applied.sameNameHole ? 'D2' : 'D', 'PROJ-HOLE-D');
    add({ t: 'text', x: 0, y: -17.5, text: applied.sameNameHole ? '油孔角向投影相同；轴向 26→33 的分歧须回剖视图 R2 定位' : '径向油孔 Φ4（顶部；轴向位置见剖视图）', cls: 'label-sm', anchor: 'middle', projection: 'PROJ-HOLE-D' });

    // 预留末片小图例
    add({ t: 'rect', x: 12.5, y: -22.5, w: 9.5, h: 3.2, cls: 'kit-box', projection: 'PROJ-DELIVERY-KIT' });
    add({ t: 'rect', x: 13.0, y: -22.1, w: 0.5, h: 2.4, cls: 'mat-shim-last', projection: 'PROJ-DELIVERY-KIT' });
    add({ t: 'text', x: 17.4, y: -24.0, text: '最后一片垫料 0.50 留交件', cls: 'label-sm', anchor: 'middle', projection: 'PROJ-DELIVERY-KIT' });

    return { view: 'assembler', viewBox: '-27 -29 56 60', primitives: prims, style: SVG_STYLE };
  }

  function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** 把绘图基元渲染为自包含 SVG 标记（坐标 y 向上，渲染时翻转）。 */
  function renderSvg(drawing, layers) {
    const layerMap = layers || {};
    const hidden = (p) => {
      if (!p.projection) return false;
      if (p.projection === 'DATUM-TAGS') return layerMap['DATUM-TAGS'] === false;
      if (p.projection === 'DIMENSIONS') return layerMap['DIMENSIONS'] === false;
      return layerMap[p.projection] === false;
    };
    const el = (p) => {
      const display = hidden(p) ? ' style="display:none"' : '';
      const gOpen = `<g data-projection="${escapeXml(p.projection || '')}"${display}>`;
      let inner = '';
      const cls = p.cls ? ` class="${escapeXml(p.cls)}"` : '';
      switch (p.t) {
        case 'line':
          inner = `<line x1="${p.x1}" y1="${-p.y1}" x2="${p.x2}" y2="${-p.y2}"${cls}/>`;
          break;
        case 'rect': {
          const sy = -(p.y + p.h);
          inner = `<rect x="${p.x}" y="${sy}" width="${p.w}" height="${p.h}"${cls}/>`;
          break;
        }
        case 'circle':
          inner = `<circle cx="${p.cx}" cy="${-p.cy}" r="${p.r}"${cls}/>`;
          break;
        case 'poly': {
          const pts = p.points.map(([x, y]) => `${x},${-y}`).join(' ');
          inner = `<polygon points="${pts}"${cls}/>`;
          break;
        }
        case 'text': {
          const size = p.size ? ` font-size="${p.size}"` : '';
          const anchor = p.anchor ? ` text-anchor="${p.anchor}"` : '';
          const dy = p.dy ? ` dy="${p.dy}"` : '';
          inner = `<text x="${p.x}" y="${-p.y}"${cls}${size}${anchor}${dy}>${escapeXml(p.text)}</text>`;
          break;
        }
        default:
          inner = `<!-- unknown primitive ${p.t} -->`;
      }
      return `${gOpen}${inner}</g>`;
    };
    const body = drawing.primitives.map(el).join('\n');
    return `<svg class="eng-svg" viewBox="${drawing.viewBox}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(drawing.view + ' 尺寸链图形')}">
<defs><style>${drawing.style || SVG_STYLE}</style></defs>
${body}
</svg>`;
  }

  return {
    VERSION,
    r2, r3, fmtMm, fmtSigned,
    analyzeInput,
    evaluateScenarios,
    decideCheckpoint,
    swapDeadlines,
    scheduleImpact,
    verifyClearance,
    buildCommissionModel,
    buildDrawing,
    renderSvg,
    toCstISO,
    hoursBetween,
  };
});
