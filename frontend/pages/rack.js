import {can, esc} from "../ui.js";
import * as data from "../tower-api.js";
import {currentPlan, selectPlan, useTower} from "../tower-state.js";
import {fields, stamp, wireAction} from "../tower-format.js";
import {header, message, onTower} from "../components/catalogue-head.js";
import {rackDrawing} from "../components/rack-drawing.js";
import {planTag} from "../components/copper-tag.js";

const trialNames = {queued: "排队中", running: "试算中", passed: "全部过关", failed: "有搭配卡住"};

function assessment(report) {
  if (!report) return "<p>建立换位案后可查看邻位约束。</p>";
  const conflicts = report.conflicts.map(conflict =>
    `<li><b>${esc(conflict.slots.join(" / "))}</b>　${esc(conflict.serials.join(" 与 "))} 同组相邻</li>`).join("");
  const missing = report.missing_slots.length ? `<p>空位 ${esc(report.missing_slots.join("、"))}</p>` : "";
  const unmeasured = report.unmeasured.length ? `<p>测振检查未覆盖 ${esc(report.unmeasured.join("、"))}</p>` : "";
  return `${missing}${unmeasured}${conflicts ? `<ul class="rack-conflicts">${conflicts}</ul>`
    : report.complete && !report.unmeasured.length ? '<p class="clearance">邻位分组检查通过</p>' : ""}`;
}

function failure(item) {
  const picks = Object.entries(item.picks ?? {}).sort(([left], [right]) => left.localeCompare(right))
    .map(([serial, tested]) => `${esc(serial)} 取 ${esc(stamp(tested))}`).join("，");
  const stuck = item.reason === "adjacent"
    ? `同组相邻 ${esc(item.conflicts.map(conflict => conflict.slots.join("/")).join("、"))}`
    : esc(item.message ?? "无法稳定形成三组");
  return `<li><b>第 ${item.combo_index + 1} 套</b>：${picks}，${stuck}</li>`;
}

function readings(trial) {
  if (!trial?.readings?.candidates) return "";
  const rows = trial.readings.serials.map(serial => {
    const picks = trial.readings.candidates[serial] ?? [];
    return `<li><b>${esc(serial)}</b>${picks.map(item => `<span>${esc(stamp(item.tested_at))}</span>`).join("")}</li>`;
  }).join("");
  return `<details class="service-record"><summary>送审时记下的读数</summary><ul class="trial-readings">${rows}</ul></details>`;
}

function panel(trial, matching, editable, blocked) {
  const blockedNote = blocked ? `<p class="rack-conflicts">${esc(blocked)}</p>` : "";
  const send = editable ? '<button type="button" data-trial>送审试算</button>' : "";
  if (!trial) return `${blockedNote}<p>尚无试算单。送审时记下当前摆法与各簧最近两次实测。</p>${send}`;
  const stale = trial.stale
    ? `<p class="rack-conflicts">摆法或所用读数已变，这张试算单不能拿来签字。</p>` : "";
  const failures = trial.failures.length
    ? `<ul class="rack-conflicts">${trial.failures.slice(0, 6).map(failure).join("")}</ul>
       ${trial.failures.length > 6 ? `<p>另有 ${trial.failures.length - 6} 套卡住。</p>` : ""}` : "";
  const verdict = trial.status === "passed" && !trial.stale
    ? '<p class="clearance">全部搭配过关，可签字。</p>'
    : trial.status === "failed" ? '<p class="rack-conflicts">有搭配无法排除同组邻位，不能签字。</p>'
    : trial.interrupted ? '<p class="rack-conflicts">试算已中断，再按一次送审即从剩余搭配续跑，不会新增试算单。</p>'
    : trial.status === "running" || trial.status === "queued" ? '<p>试算进行中，等待时仍可改挂位或登记测振。</p>' : "";
  return `${blockedNote}<p><b>${trialNames[trial.status] ?? esc(trial.status)}</b>
    <small>（${trial.checked}/${trial.total} 套）</small>${matching ? "" : " <small class=\"muted\">（当前摆法/读数无对应试算，下列为最近一张）</small>"}</p>
    ${stale}${verdict}${failures}${readings(trial)}${send}`;
}

async function waitTrial(code, status) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const result = await data.readTrial(code);
    const trial = result.trial;
    if (!trial || trial.status === "passed" || trial.status === "failed" || trial.interrupted) return trial;
    status.dataset.tone = "busy";
    status.textContent = `试算进行中：已核 ${trial.checked}/${trial.total} 套。`;
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  return null;
}

export async function rack(root) {
  const towers = await data.towers();
  const tower = useTower(towers);
  if (!tower) {
    root.innerHTML = "<h1>换位图</h1><p>先登记钟塔。</p>";
    return;
  }
  const [chimes, plans] = await Promise.all([data.catalogue(tower.code), data.listPlans(tower.code)]);
  const plan = currentPlan(plans);
  const report = plan ? await data.assess(plan.code) : null;
  const trial = plan ? await data.readTrial(plan.code) : {trial: null, matching: false};
  const operator = can("operator", "admin");
  const editable = operator && plan?.status === "draft";
  root.innerHTML = `${header("换位图", "横、竖邻位的音簧应来自不同响应组。", tower, towers)}
    <div class="mount-workspace"><div class="rack-board">
    ${plan ? `<h2>${esc(plan.code)} ${planTag(plan.status)}</h2>
      <form data-arrange>${rackDrawing(plan, chimes, !editable, report.conflicts)}
        ${editable ? '<button type="submit">保存挂位</button>' : ""}</form>`
      : '<p class="empty">请建立一个基于当前分组的换位案。</p>'}</div>
    <aside class="shift-rules">
    <label>换位案<select data-plan>${plans.map(item =>
      `<option value="${esc(item.code)}" ${item.code === plan?.code ? "selected" : ""}>${esc(item.code)}</option>`).join("")}</select></label>
    <h2>邻位检查</h2>${assessment(report)}
    <h2>复测试算</h2>${panel(trial.trial, trial.matching, editable, trial.blocked)}
    ${can("admin") && editable ? '<button type="button" data-approve>审定布置</button>' : ""}
    ${plan?.status === "approved" ? '<p><a href="#handover">转回装交接 →</a></p>' : ""}
    ${operator ? `<form data-plan-create class="new-layout">
      <label>新换位案编号<input name="code" placeholder="NT-1126" minlength="3" maxlength="24" required></label>
      <button type="submit">创建案卷</button></form>` : ""}
    ${message}
    </aside></div>`;
  const status = root.querySelector("[data-action-status]");
  root.querySelector("[data-plan]").addEventListener("change", event => {
    selectPlan(event.target.value);
    rack(root);
  });
  const create = root.querySelector("[data-plan-create]");
  if (create) wireAction(create, status, async () => {
    const plan = await data.createPlan(tower.code, fields(create).code);
    selectPlan(plan.code);
  }, () => rack(root));
  const arrange = root.querySelector("[data-arrange]");
  if (editable && arrange) wireAction(arrange, status, () => {
    const placements = Object.fromEntries(Object.entries(fields(arrange)).filter(([, value]) => value));
    return data.saveMounts(plan.code, placements);
  }, () => rack(root));
  const send = root.querySelector("[data-trial]");
  if (send) {
    send.addEventListener("click", async () => {
      send.disabled = true;
      status.dataset.tone = "busy";
      status.textContent = "正在送审试算。";
      try {
        const result = await data.submitTrial(plan.code);
        const latest = (result.trial?.status === "queued" || result.trial?.status === "running")
          ? await waitTrial(plan.code, status) : result.trial;
        await rack(root);
        const refreshed = root.querySelector("[data-action-status]");
        if (!latest) {
          refreshed.dataset.tone = "busy";
          refreshed.textContent = "试算仍在运行，稍后刷新此页查看结论。";
        } else if (latest.interrupted) {
          refreshed.dataset.tone = "error";
          refreshed.textContent = "试算中断，已核 " + latest.checked + "/" + latest.total + " 套。再按一次送审即从剩余搭配续跑。";
        } else {
          refreshed.dataset.tone = "success";
          refreshed.textContent = "试算结束，见复测试算结论。";
        }
      } catch (error) {
        status.dataset.tone = "error";
        status.textContent = error.message;
      } finally {
        send.disabled = false;
      }
    });
  }
  const authorize = root.querySelector("[data-approve]");
  if (authorize) wireAction(authorize, status, () => data.approve(plan.code), () => rack(root));
  onTower(root, rack);
}
