import {esc} from "../ui.js";
import * as data from "../tower-api.js";
import {useTower, selectChime} from "../tower-state.js";
import {kg, stamp} from "../tower-format.js";
import {header, onTower} from "../components/catalogue-head.js";
import {groupTag} from "../components/copper-tag.js";

export async function catalogue(root) {
  const towers = await data.towers();
  const active = useTower(towers);
  if (!active) {
    root.innerHTML = "<h1>音簧册</h1><p>当前未登记钟塔。</p>";
    return;
  }
  const [chimes, measured, run] = await Promise.all([
    data.catalogue(active.code), data.scans(active.code), data.grouping(active.code),
  ]);
  const bySerial = new Map(measured.map(row => [row.serial, row]));
  const grouped = new Map((run?.members ?? []).map(member => [member.chime_serial, member.frequency_group]));
  root.innerHTML = `${header("音簧册", "查对资产编号、合金、重量及最近一次测振。", active, towers)}
    <div class="catalogue-layout"><aside class="rack-record">
      <h2>${esc(active.label)}</h2>
      <dl><dt>在册音簧</dt><dd>${chimes.length} 支</dd>
      <dt>最近已测</dt><dd>${measured.length} 支</dd></dl>
      <p>每支音簧的振动记录跟随资产编号。</p>
      ${run?.current === false ? '<p class="flag">有新测振，分组待重算。</p>' : ""}
    </aside><ol class="copper-catalogue">${chimes.map(chime => {
      const seen = bySerial.get(chime.serial);
      return `<li><div class="asset-label"><span>${esc(chime.serial)}</span><strong>${esc(chime.name)}</strong></div>
        <div><span class="catalogue-code">${esc(chime.alloy)}</span><b>${kg(chime.mass_g)}</b></div>
        <div>${groupTag(grouped.get(chime.serial))}<small>${seen ? esc(stamp(seen.tested_at)) : "待测"}</small></div>
        <a href="#sweeps" data-sweep="${esc(chime.serial)}">响应条带 →</a></li>`;
    }).join("") || "<li>尚无登记音簧。</li>"}</ol></div>`;
  root.querySelectorAll("[data-sweep]").forEach(link => {
    link.addEventListener("click", () => selectChime(link.dataset.sweep));
  });
  onTower(root, catalogue);
}
