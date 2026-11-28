import {can, esc} from "../ui.js";
import * as data from "../tower-api.js";
import {currentPlan, selectPlan, useTower} from "../tower-state.js";
import {fields, wireAction} from "../tower-format.js";
import {header, message, onTower} from "../components/catalogue-head.js";
import {rackDrawing} from "../components/rack-drawing.js";
import {planTag} from "../components/copper-tag.js";

function assessment(report) {
  if (!report) return "<p>建立换位案后可查看邻位约束。</p>";
  const conflicts = report.conflicts.map(conflict =>
    `<li><b>${esc(conflict.slots.join(" / "))}</b>　${esc(conflict.serials.join(" 与 "))} 同组相邻</li>`).join("");
  const missing = report.missing_slots.length ? `<p>空位 ${esc(report.missing_slots.join("、"))}</p>` : "";
  const unmeasured = report.unmeasured.length ? `<p>测振检查未覆盖 ${esc(report.unmeasured.join("、"))}</p>` : "";
  return `${missing}${unmeasured}${conflicts ? `<ul class="rack-conflicts">${conflicts}</ul>`
    : report.complete && !report.unmeasured.length ? '<p class="clearance">邻位分组检查通过</p>' : ""}`;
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
  const authorize = root.querySelector("[data-approve]");
  if (authorize) wireAction(authorize, status, () => data.approve(plan.code), () => rack(root));
  onTower(root, rack);
}
