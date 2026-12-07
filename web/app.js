/* 尺寸链图形工作台 · 修配垫片验收票 —— 交互层（零依赖，使用全局 ChainEngine） */
(function () {
  'use strict';

  const Engine = window.ChainEngine;
  const fixtures = window.__CHAIN_FIXTURES__;
  const stage = document.getElementById('svg-stage');
  const toastEl = document.getElementById('toast');

  if (!Engine || !fixtures) {
    stage.innerHTML = '<div class="card" style="margin:12px;color:#b91c1c">内核或夹具未加载。请通过 <code>node tools/serve.mjs</code> 启动后访问 /web/，或先运行 <code>node tools/build-ticket.mjs</code> 生成 web/fixtures.js。</div>';
    return;
  }

  const { sample, variant, commission } = fixtures;
  const ticketModel = Engine.buildCommissionModel({ sample, variant, commission });

  const LAYER_DEFS = [
    { id: 'PART-HOUSING', label: '箱体 / 端盖零件投影' },
    { id: 'PART-SHIM', label: '修配垫片组零件投影' },
    { id: 'PART-BUSHING', label: '轴套本体零件投影（A/B 端面、外轮廓）' },
    { id: 'PROJ-SURFACE-C', label: '台阶面 C 投影 ——「表面仍是基准」核查所用', special: true },
    { id: 'PROJ-HOLE-D', label: '油孔 D / 同名新孔 D2 投影' },
    { id: 'PROJ-GROOVE', label: '环槽侧面 G 投影' },
    { id: 'PROJ-DELIVERY-KIT', label: '交件包：最后一片垫料投影' },
    { id: 'DATUM-TAGS', label: '基准符号 A / B / C / D' },
    { id: 'DIMENSIONS', label: '尺寸链标注与余隙标注' },
  ];

  const INITIAL_LOG = [
    { kind: 'sys', msg: `工作台载入链输入 ${sample.sampleId} / ${variant.sampleId} 与委托 ${commission.commissionId}；内核预言自检 ${ticketModel.oracleChecks.filter((c) => c.pass).length}/${ticketModel.oracleChecks.length} 通过。` },
    { kind: 'sys', msg: '验收票已生成：deliverables/fit-shim-acceptance-ticket.{json,md,html}。请按第六节指令切换装配者视角并试用 C 投影停用开关。' },
  ];

  function initialState() {
    return {
      inputId: 'sample',
      view: 'section',
      dimMode: 'ticket',
      applied: { stableRebind: false, sameNameHole: false, segmentReplace: false },
      layers: Object.fromEntries(LAYER_DEFS.map((l) => [l.id, true])),
      path: 'stableAnchor',
      decision: ticketModel.checkpointDecision,
      swap: null,
      impact: null,
      clearance: ticketModel.shimAcceptance,
      logs: INITIAL_LOG.slice(),
    };
  }
  let state = initialState();

  /* ---------------- helpers ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cst = (s) => String(s || '').replace('T', ' ').replace('+08:00', ' CST');
  const nowTime = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  function log(msg, kind = 'sys') {
    state.logs.unshift({ kind, msg, t: nowTime() });
    if (state.logs.length > 40) state.logs.length = 40;
    renderLog();
  }

  /* ---------------- render: SVG ---------------- */
  function renderSvg() {
    const drawing = Engine.buildDrawing({
      sample, commission,
      ui: {
        view: state.view,
        inputId: state.inputId,
        dimMode: state.dimMode,
        applied: state.applied,
      },
    });
    stage.innerHTML = Engine.renderSvg(drawing, state.layers);
  }

  function renderInputReadout() {
    const id = state.inputId === 'variant' ? variant.sampleId : sample.sampleId;
    const row = ticketModel.chainLedger.find((c) => c.inputId === id);
    $('#input-readout').innerHTML =
      `当前链输入：<b>${esc(row.inputId)}</b> ｜ 输入残差 ε=<b>${Engine.fmtSigned(row.epsilonInput)}</b> ｜ 几何残差=<b>${Engine.fmtSigned(row.epsilonGeometry)}</b> ｜ 构造闭合=${row.constructedClosure}`;
  }

  function syncToolbar() {
    $$('[data-action="set-view"]').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
    $$('[data-action="set-dim-mode"]').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.dimMode));
    $$('[data-scenario]').forEach((b) => b.classList.toggle('active', !!state.applied[b.dataset.scenario]));
    $('#event-datum-removed-with-part').classList.toggle('active', state.applied.sameNameHole);
    $('#input-select').value = state.inputId;
    $('#toggle-surface-datum-projection').checked = state.layers['PROJ-SURFACE-C'];
    $$('input[name="path"]').forEach((r) => { r.checked = r.value === state.path; });
  }

  /* ---------------- render: layers ---------------- */
  function renderLayerList() {
    $('#layer-list').innerHTML = LAYER_DEFS.map((l) => `
      <label class="layer-item ${state.layers[l.id] ? '' : 'off'}">
        <input type="checkbox" data-layer="${l.id}" ${state.layers[l.id] ? 'checked' : ''}>
        <span>${esc(l.label)}</span>
        <span class="pid">${l.id}</span>
      </label>`).join('');
  }

  function syncSurfaceToggleStatus() {
    const on = state.layers['PROJ-SURFACE-C'];
    const status = $('#illustrator-check-status');
    status.classList.toggle('disabled', !on);
    status.textContent = on
      ? '插画师核对状态：C 投影显示中 —— 可在装配者视角中对照深处台阶面实物。'
      : '插画师核对状态：已单独停用「表面仍是基准」用到的零件投影 PROJ-SURFACE-C；其余零件投影保持显示，可继续核对实物。';
  }

  /* ---------------- render: acceptance ---------------- */
  function renderAcceptance(flashText) {
    const s = state.clearance;
    const card = $('#acceptance-card');
    const badge = $('#verdict-badge');
    const body = $('#acceptance-body');
    if (state.path === 'abandon') {
      const r = ticketModel.firstDivergence.routes.abandonOldDatumNameRebind;
      badge.className = 'badge-no';
      badge.textContent = '该路径不予签收';
      body.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><div class="v">${s.gapAfter.toFixed(2)}</div><div class="l">装回余隙（稳定端数值）</div></div>
          <div class="kpi"><div class="v">${r.closureSum}</div><div class="l">放弃旧基准后新链闭合和</div></div>
          <div class="kpi"><div class="v" style="color:var(--red)">不可比</div><div class="l">与拆前基准帧</div></div>
        </div>
        <div class="verdict-line no"><strong>否决路径：</strong>${esc(r.label)}。${esc(r.reason)}（守卫 ${esc(r.guard)}）。</div>
        <p class="note">说明：A/B 封闭端未动，端余隙数值仍为 ${s.gapAfter.toFixed(2)}，但量测帧已从 D@26 换成 D2@33（R2 ${r.deviations.R2 >= 0 ? '+' : ''}${r.deviations.R2}、R3 ${r.deviations.R3}），票据验收不得采用此路径。</p>`;
    } else {
      badge.className = s.accepted ? 'badge-ok' : 'badge-no';
      badge.textContent = s.accepted ? '验收通过' : '验收不通过';
      body.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><div class="v">${s.gapBefore.toFixed(2)}</div><div class="l">拆前余隙 G_pre</div></div>
          <div class="kpi"><div class="v">${s.gapAfter.toFixed(2)}</div><div class="l">装回去的余隙 G_after</div></div>
          <div class="kpi"><div class="v">${Engine.fmtSigned(s.deltaMm)}</div><div class="l">Δ（容差 ±${s.compareToleranceMm}）</div></div>
        </div>
        <div class="verdict-line ok">${esc(s.verdictText)}</div>
        <p class="note">余隙链：H=${s.housingSpan.toFixed(2)}（箱体）− L=${s.bushingLength.toFixed(2)}（轴套 C0 实测）− S=${s.shimThicknessAfter.toFixed(2)}（垫片组）= <b>${s.gapAfter.toFixed(2)}</b> mm；验收带 [${s.spec.min.toFixed(2)}, ${s.spec.max.toFixed(2)}]。采用路径：${esc(ticketModel.firstDivergence.routes.stableAnchor.label)}。</p>`;
    }
    const flash = $('#verify-flash');
    if (flashText) {
      flash.hidden = false;
      flash.textContent = flashText;
      flash.style.animation = 'none';
      void flash.offsetWidth;
      flash.style.animation = '';
    }
  }

  /* ---------------- render: audit ---------------- */
  function renderAudit() {
    const findings = ticketModel.referenceAudit.findings;
    const activeMap = { 'F-SHOULDER': 'stableRebind', 'F-HOLE-OIL-1': 'sameNameHole', R2: 'segmentReplace' };
    const rows = findings.map((f) => {
      const scenarioKey = activeMap[f.refId];
      const active = scenarioKey && state.applied[scenarioKey];
      const bind = f.currentFeatureId || f.replacedBy || '—';
      return `<tr class="${active ? 'row-active' : ''}">
        <td><code>${esc(f.refId)}</code></td>
        <td>${esc(f.name)}${f.datum ? `<br><span class="note">基准 ${esc(f.datum)}</span>` : ''}</td>
        <td><span class="chip chip-${f.status}">${esc(f.statusLabel)}</span></td>
        <td><code>${esc(bind)}</code></td>
        <td class="note" title="${esc(f.evidence)}">${esc(f.evidence)}</td>
      </tr>`;
    }).join('');
    $('#audit-body').innerHTML = `
      <table class="data">
        <thead><tr><th>票据引用</th><th>名称</th><th>审计状态</th><th>当前绑定</th><th>证据 / 定位</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="note">橙色行=当前图形已应用对应替换核查；点击工具栏按钮可在图上叠加该事件。</p>`;
  }

  /* ---------------- render: divergence ---------------- */
  function renderDivergence() {
    const fd = ticketModel.firstDivergence;
    const loc = fd.location;
    const iv = fd.inputCopyDivergence;
    $('#divergence-body').innerHTML = `
      <div class="div-anchor">
        <span class="chip chip-SURFACE_STILL_DATUM">锚点</span>
        <div><strong>${esc(fd.anchor.label)}</strong>：<code>${esc(fd.anchor.nodeId)}</code>（基准 ${esc(fd.anchor.datum)}，x=${fd.anchor.x}）→ ${esc(fd.anchor.result)}，复绑 <code>${esc(fd.anchor.reboundTo)}</code>，ε=${fd.anchor.epsilon}</div>
      </div>
      <div class="div-flow">
        A(0) — R1=16 — C(16) — <span class="bad">${loc.ringId} ${esc(loc.segment)}：${loc.xBefore} → ${loc.xAfter}（+${loc.divergenceMm}）</span> — B(40)
      </div>
      <div class="mini-stats">
        <div class="mini-stat">第一次分歧位置<b>${esc(loc.ringId)} / 节点 D</b></div>
        <div class="mini-stat">位移 <b style="color:var(--red)">+${loc.divergenceMm} mm</b></div>
        <div class="mini-stat">同名复绑 R2 / R3 实测<b>${loc.measuredAfterNameRebind.R2_measured} / ${loc.measuredAfterNameRebind.R3_measured}</b></div>
        <div class="mini-stat">守卫<b style="color:var(--red)">${esc(loc.guard)}</b></div>
        <div class="mini-stat">副本录入分歧（R2）<b>${iv.sampleValue}→${iv.variantValue}（Δ${Engine.fmtSigned(iv.delta)}）</b></div>
        <div class="mini-stat">副本残差变化<b>ε ${iv.epsilonSample} → ${Engine.fmtSigned(iv.epsilonVariant)}</b></div>
      </div>`;
  }

  /* ---------------- render: decision & schedule ---------------- */
  function renderDecision() {
    const cp = commission.checkpoint;
    const d = state.decision;
    const pips = Array.from({ length: cp.remainingSupplementaryEvidence }, (_, i) =>
      `<span class="pip ${d.consumeSupplementaryEvidence > i ? '' : 'left'}"></span>`).join('');
    const options = cp.options.map((o) => {
      const chosen = d.selectedOptionId === o.id;
      const rejected = d.rejectedOptionId === o.id;
      return `<div class="option ${chosen ? 'chosen' : ''} ${rejected ? 'rejected' : ''}">
        <div class="opt-head"><span>${esc(o.label)} <span class="note">（${esc(o.party)}）</span></span>
        <span class="opt-tag">${chosen ? '程序选定' : rejected ? '被否决' : '备选'}</span></div>
        <div class="note">${esc(o.consequence)}</div>
      </div>`;
    }).join('');
    $('#decision-body').innerHTML = `
      <div class="evidence-row"><span>「${esc(cp.label)}」剩余补证：</span><span class="evidence-pips">${pips}</span>
        <span class="note">${d ? `决定消耗 ${d.consumeSupplementaryEvidence} 次，余 ${d.remainingSupplementaryEvidenceAfter} 次` : ''}</span></div>
      <div class="option-list">${options}</div>
      ${d ? `<div class="decision-result">
        <strong>程序先行决定：${esc(d.decisionId)} —— ${esc(d.selectedOptionLabel)}</strong>
        <ul>${d.rationale.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <div class="note" style="margin-top:6px">反事实「${esc(d.rejectedOptionLabel)}」：新增 ${d.counterfactualRemeasure.extraDelayHours}h，后件对原期限晚交 ${d.counterfactualRemeasure.lateByHoursAgainstOriginalDeadline}h。</div>
      </div>` : '<p class="note">尚未作出决定。</p>'}`;
    $('#swap-deadlines-btn').disabled = !!state.swap;
  }

  function renderSchedule() {
    const body = $('#schedule-body');
    if (!state.swap) {
      const rows = commission.schedule.items.map((i) => `<tr>
        <td>${esc(i.label)}<br><code>${i.id}</code></td>
        <td>${cst(i.deadlineBefore)}</td>
        <td>${i.plannedDurationHours}h</td></tr>`).join('');
      body.innerHTML = `
        <div class="sched-pending">期限尚未交换。委托指令：<strong>交换「表面仍是基准」与后件的交付期限</strong>，然后核对「装回去的余隙」。</div>
        <table class="data sched-table" style="margin-top:8px"><thead><tr><th>交付项</th><th>当前期限</th><th>计划工期</th></tr></thead><tbody>${rows}</tbody></table>`;
      return;
    }
    const rows = state.impact.rows.map((r) => `<tr>
      <td>${esc(r.label)}<br><code>${r.id}</code></td>
      <td>${cst(r.deadlineBefore)}</td>
      <td><strong>${cst(r.deadlineCurrent)}</strong>${r.swapped ? '（已交换）' : ''}</td>
      <td>${cst(r.etaWithDecisionNow)}</td>
      <td class="${r.meetCurrentDeadline ? 'ontime' : 'late'}">${r.meetCurrentDeadline ? '按期' : '逾期'}</td>
      <td>${Engine.fmtMm(r.slackHours)}h</td></tr>`).join('');
    const cf = state.impact.counterfactualExtraCheck;
    body.innerHTML = `
      <table class="data sched-table">
        <thead><tr><th>交付项</th><th>交换前期限</th><th>交换后期限</th><th>决定后 ETA</th><th>对交换后期限</th><th>余量</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="cf-note">${esc(cf.note)}（后件 ETA ${cst(cf.nextItemEta)} vs 交换后期限 ${cst(cf.nextItemDeadlineAfterSwap)}）。</div>`;
  }

  function renderLog() {
    $('#event-log').innerHTML = state.logs.map((l) =>
      `<li class="${l.kind}"><span class="t">${l.t || ''}</span>${esc(l.msg)}</li>`).join('');
  }

  function renderAll(flashText) {
    renderSvg();
    renderInputReadout();
    syncToolbar();
    renderLayerList();
    syncSurfaceToggleStatus();
    renderAcceptance(flashText);
    renderAudit();
    renderDivergence();
    renderDecision();
    renderSchedule();
    renderLog();
  }

  /* ---------------- actions ---------------- */
  function applyScenario(key) {
    state.applied[key] = !state.applied[key];
    const labels = {
      stableRebind: '稳定基准重建 C：F-SHOULDER → F-SHOULDER-NEW（同代号同坐标 x=16，ε=0，「表面仍是基准」成立）',
      sameNameHole: '同名孔替换核查：旧源 F-HOLE-OIL-1@26 标记失效，同名新孔 F-HOLE-OIL-2@33 叠加，首次分歧定位 R2（+7 mm，WRONG_BINDING）',
      segmentReplace: '闭链段替换：R2 → R2N（C→环槽侧面 G@22），残差/未覆盖跨度 4 mm，DA 释放、DB 保持',
    };
    log(`${state.applied[key] ? '应用' : '撤销'}替换核查「${key}」：${labels[key]}`, 'toggle');
    if (key === 'sameNameHole') {
      log(`图形入口「基准随件拆走」${state.applied.sameNameHole ? '已接入' : '已撤回'}：D 基准随件拆走事件驱动投影与分歧标记更新。`, 'event');
    }
    renderAll();
    toast(state.applied[key] ? `已叠加：${key}` : `已撤销：${key}`);
  }

  function runDecision() {
    state.decision = Engine.decideCheckpoint(commission, {
      stableDatumEpsilon: ticketModel.oracleChecks.find((c) => c.id === 'REBIND_EPS').actual,
      stableRebindOk: ticketModel.oracleChecks.every((c) => ['REBIND_STATUS', 'REBIND_TARGET', 'REBIND_EPS'].includes(c.id) ? c.pass : true),
      geometryResidual: ticketModel.chainLedger[0].epsilonGeometry,
    });
    if (state.swap) state.impact = Engine.scheduleImpact(commission, state.decision, state.swap.items);
    log(`程序在「表面仍是基准」先行决定：${state.decision.decisionId}（${state.decision.selectedOptionLabel}），消耗补证 0 次，保留 ${commission.assembly.lastShimLeaf.leafId}（0.50 mm）。`, 'decision');
    renderDecision();
    renderSchedule();
    syncToolbar();
    toast('程序已先行决定：不再补证，保留最后一片垫料');
  }

  function swapDeadlinesAction() {
    const runtimeItems = commission.schedule.items.map((i) => ({ ...i, deadline: i.deadlineBefore }));
    state.swap = Engine.swapDeadlines(runtimeItems, 'T-SURFACE-DATUM', 'T-NEXT-DELIVERY');
    state.impact = Engine.scheduleImpact(commission, state.decision || ticketModel.checkpointDecision, state.swap.items);
    log('已交换「表面仍是基准」(T-SURFACE-DATUM) 与后件 (T-NEXT-DELIVERY) 的交付期限。', 'decision');
    const s = Engine.verifyClearance(commission);
    state.clearance = s;
    renderSchedule();
    renderDecision();
    renderAcceptance(`期限交换后复核「装回去的余隙」：G_after=${s.gapAfter.toFixed(2)} mm ∈ [${s.spec.min}, ${s.spec.max}]，与拆前 ${s.gapBefore.toFixed(2)} 可比，${s.verdict}。`);
    log(`交换后核对装回去的余隙：${s.verdictText}`, 'decision');
    toast('期限已交换；装回去的余隙复核通过（0.30 mm）');
  }

  function verifyClearanceAction() {
    state.clearance = Engine.verifyClearance(commission);
    const s = state.clearance;
    renderAcceptance(`复核完成（${nowTime()}）：${s.verdictText}`);
    log(`手动核对「装回去的余隙」：G_after=${s.gapAfter.toFixed(2)}，Δ=${Engine.fmtSigned(s.deltaMm)}，${s.verdict}。`, 'decision');
    toast(`装回去的余隙 = ${s.gapAfter.toFixed(2)} mm，验收${s.accepted ? '通过' : '不通过'}`);
  }

  function resetAll() {
    state = initialState();
    renderAll();
    toast('已复位到委托初始状态（票据规范结论仍由构建器生成）');
    log('工作台已复位。', 'sys');
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(ticketModel, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fit-shim-acceptance-ticket.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    log('已从工作台下载当前验收票模型 JSON。', 'sys');
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    switch (action) {
      case 'toggle-event-datum':
        state.applied.sameNameHole = !state.applied.sameNameHole;
        if (state.applied.sameNameHole) {
          log('图形入口「基准随件拆走」触发：D 基准来源 F-HOLE-OIL-1@26 随件拆走，接入当前图形；新源 F-HOLE-OIL-2@33，首次分歧定位 R2（+7 mm）。', 'event');
          toast('「基准随件拆走」已接入图形入口');
        } else {
          log('「基准随件拆走」事件叠加已撤回。', 'event');
        }
        renderAll();
        break;
      case 'toggle-scenario':
        applyScenario(btn.dataset.scenario);
        break;
      case 'set-view':
        state.view = btn.dataset.view;
        renderSvg(); syncToolbar();
        if (state.view === 'assembler') {
          log('切换到装配者视角：自垫片侧沿 +x 核对垫片环、A 端面与深处 C 台阶；可单独停用 C 投影对照实物。', 'toggle');
        }
        break;
      case 'set-dim-mode':
        state.dimMode = btn.dataset.mode;
        renderSvg(); syncToolbar();
        break;
      case 'run-decision':
        runDecision();
        break;
      case 'swap-deadlines':
        swapDeadlinesAction();
        break;
      case 'verify-clearance':
        verifyClearanceAction();
        break;
      case 'reset':
        resetAll();
        break;
      case 'download-json':
        downloadJson();
        break;
      default:
        break;
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.id === 'input-select') {
      state.inputId = t.value;
      renderSvg(); renderInputReadout();
      toast(`已切换链输入：${t.value}`);
      log(`图形与台账切换到链输入 ${t.value}（几何底图坐标不变）。`, 'sys');
    } else if (t.id === 'toggle-surface-datum-projection') {
      state.layers['PROJ-SURFACE-C'] = t.checked;
      renderSvg(); renderLayerList(); syncSurfaceToggleStatus();
      log(`技术插画师在图形界面${t.checked ? '启用' : '单独停用'}「表面仍是基准」用到的零件投影 PROJ-SURFACE-C；其余投影保持${t.checked ? '显示' : '显示'}。`, 'toggle');
      toast(t.checked ? '已恢复 C 投影' : '已单独停用 C 投影（其余投影保留）');
    } else if (t.matches('[data-layer]')) {
      const id = t.dataset.layer;
      state.layers[id] = t.checked;
      if (id === 'PROJ-SURFACE-C') {
        $('#toggle-surface-datum-projection').checked = t.checked;
        syncSurfaceToggleStatus();
      }
      renderSvg(); renderLayerList();
    } else if (t.name === 'path') {
      state.path = t.value;
      renderAcceptance();
      log(`复绑路径切换为：${t.value === 'stableAnchor' ? '稳定基准锚定（验收采用）' : '放弃旧基准同名复绑（否决，不可比）'}。`, 'sys');
    }
  });

  /* ---------------- boot ---------------- */
  renderAll();
  setTimeout(() => toast('插画师核对流程：切「装配者视角」→ 单独停用 C 投影 → 核对「装回去的余隙」'), 500);
})();
