import {can, esc} from "../ui.js";
import * as data from "../tower-api.js";
import {selectPlan, useTower} from "../tower-state.js";
import {fields, wireAction} from "../tower-format.js";
import {header, message, onTower} from "../components/catalogue-head.js";
import {planTag} from "../components/copper-tag.js";
import {rackDrawing} from "../components/rack-drawing.js";

export async function handover(root) {
  const towers = await data.towers();
  const tower = useTower(towers);
  if (!tower) {
    root.innerHTML = "<h1>回装单</h1><p>先登记钟塔。</p>";
    return;
  }
  const plans = await data.listPlans(tower.code);
  const current = plans.find(item => item.status === "installed");
  const approved = plans.filter(item => item.status === "approved");
  const retired = plans.filter(item => item.status === "retired");
  root.innerHTML = `${header("回装单", "核对已审方案、当前在架布置与随单留档。", tower, towers)}
    <div class="handover-layout"><section class="install-certificate">
      <h2>当前在架</h2>${current ? `<p><b>${esc(current.code)}</b> ${planTag(current.status)}</p>
        ${rackDrawing(current, [], true)}<p class="inspection-note">${esc(current.inspection_note)}</p>`
        : '<p class="empty">当前没有回装记录。</p>'}</section>
      <aside><h2>待回装</h2>${approved.map(item =>
        `<article class="handover-sheet"><a href="#rack" data-show="${esc(item.code)}">${esc(item.code)}</a> ${planTag(item.status)}
        ${can("operator", "admin") ? `<form data-install="${esc(item.code)}">
          <label>现场复点备注<textarea name="note" minlength="8" maxlength="200" required></textarea></label>
          <button type="submit">登记回装</button></form>` : ""}${message}</article>`
      ).join("") || "<p>暂无完成审定的案卷。</p>"}
      ${retired.length ? `<h2>旧布置</h2><ul class="old-racks">${retired.map(item =>
        `<li><a href="#rack" data-show="${esc(item.code)}">${esc(item.code)}</a> ${planTag(item.status)}</li>`).join("")}</ul>` : ""}
      </aside></div>`;
  root.querySelectorAll("[data-install]").forEach(form => wireAction(
    form, form.parentElement.querySelector("[data-action-status]"),
    () => data.install(form.dataset.install, fields(form).note), () => handover(root)
  ));
  root.querySelectorAll("[data-show]").forEach(link => link.addEventListener("click", () => selectPlan(link.dataset.show)));
  onTower(root, handover);
}
