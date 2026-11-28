import {can, esc, pollJob} from "../ui.js";
import * as data from "../tower-api.js";
import {currentChime, selectChime, useTower} from "../tower-state.js";
import {fields, stamp, wireAction} from "../tower-format.js";
import {header, message, onTower} from "../components/catalogue-head.js";
import {groupTag} from "../components/copper-tag.js";

function strip(row) {
  const peaks = [row.fundamental_hz, row.second_hz, row.third_hz];
  const maximum = Math.ceil(row.third_hz / 500) * 500;
  return `<article class="sweep-sheet">
    <div class="sweep-meta"><b>${esc(stamp(row.tested_at))}</b><span>${row.decay_ms} ms 衰减</span></div>
    <div class="peak-track" role="img" aria-label="主峰与两个谐振峰，单位赫兹">${peaks.map(frequency =>
      `<i style="left:${100 * frequency / maximum}%"></i>`).join("")}</div>
    <p class="peak-values">${peaks.map(frequency => `<span>${frequency} Hz</span>`).join("")}</p>
    <p class="sweep-note">${esc(row.operator_note)}</p></article>`;
}

function form() {
  return `<details class="service-record"><summary>登记这一支的测振</summary><form data-sweep-entry class="bench-form">
    <label>本地测振时间<input type="datetime-local" name="tested_at" required></label>
    <label>主峰 Hz<input type="number" name="fundamental_hz" step=".1" required></label>
    <label>第二峰 Hz<input type="number" name="second_hz" step=".1" required></label>
    <label>第三峰 Hz<input type="number" name="third_hz" step=".1" required></label>
    <label>衰减毫秒<input type="number" name="decay_ms" step=".1" required></label>
    <label>测振备注<input name="operator_note" minlength="2" maxlength="180" required></label>
    <button type="submit">写入记录</button></form>${message}</details>`;
}

export async function sweeps(root) {
  const towers = await data.towers();
  const tower = useTower(towers);
  if (!tower) {
    root.innerHTML = "<h1>测振条带</h1><p>先登记钟塔。</p>";
    return;
  }
  const [chimes, run] = await Promise.all([data.catalogue(tower.code), data.grouping(tower.code)]);
  const chime = currentChime(chimes);
  const records = chime ? await data.history(chime.serial) : [];
  root.innerHTML = `${header("测振条带", "每支音簧的最新实测响应进入分组。", tower, towers)}
    <div class="vibration-layout"><div class="lab-log">
      <label>对照音簧<select data-chime>${chimes.map(item =>
        `<option value="${esc(item.serial)}" ${item.serial === chime?.serial ? "selected" : ""}>
        ${esc(item.serial)} / ${esc(item.name)}</option>`).join("")}</select></label>
      ${records.map(strip).join("") || '<p class="empty">这支音簧还没有测振记录。</p>'}
      ${can("operator", "admin") && chime ? form() : ""}
    </div><aside class="lab-index"><h2>共振分组</h2>
      ${run ? `<p><b>轮廓系数 ${run.silhouette}</b></p>
        <p>${run.current ? "基于当前测振记录" : "历史模型，有新测振待分组"}</p>
        <div class="group-ledger">${run.members.map(row =>
          `<div><b>${esc(row.chime_serial)}</b>${groupTag(row.frequency_group)}</div>`).join("")}</div>` : "<p>等待计算。</p>"}
      ${can("operator", "admin") ? '<button data-fit>计算分组</button>' : ""}${message}
    </aside></div>`;
  root.querySelector("[data-chime]").addEventListener("change", event => {
    selectChime(event.target.value);
    sweeps(root);
  });
  const fit = root.querySelector("[data-fit]");
  if (fit) wireAction(fit, root.querySelector(".lab-index [data-action-status]"), async () => {
    const {job_id: job} = await data.compute(tower.code);
    await pollJob(job);
  }, async () => {
    await sweeps(root);
    const status = root.querySelector(".lab-index [data-action-status]");
    status.textContent = "当前分组已完成计算。";
    status.dataset.tone = "success";
  });
  const entry = root.querySelector("[data-sweep-entry]");
  if (entry) wireAction(entry, root.querySelector(".service-record [data-action-status]"), () => {
    const values = fields(entry);
    for (const key of ["fundamental_hz", "second_hz", "third_hz", "decay_ms"]) values[key] = Number(values[key]);
    return data.createSweep(chime.serial, values);
  }, () => sweeps(root));
  onTower(root, sweeps);
}
