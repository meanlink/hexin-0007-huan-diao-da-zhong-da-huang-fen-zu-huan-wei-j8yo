import {esc} from "../ui.js";
import {mountingRows} from "../tower-codes.js";
import {groupTag} from "./copper-tag.js";

export function rackDrawing(plan, chimes, readOnly = false, conflicts = []) {
  const existing = new Map(plan.placements.map(position => [position.slot, position]));
  const disputed = new Set(conflicts.flatMap(conflict => conflict.slots));
  const slots = mountingRows.flat().map(slot => {
    const mounted = existing.get(slot);
    return `<div class="mount-cell ${disputed.has(slot) ? "mount-conflict" : ""}" data-slot="${slot}">
      <div class="mount-hook" aria-hidden="true"></div>
      <span class="slot-label">${slot}</span>
      ${readOnly ? `<span class="filled-slot">${esc(mounted?.name ?? "空位")}</span>`
        : `<select name="${slot}" aria-label="${slot} 挂位">
          <option value="">未指派</option>${chimes.map(chime => `<option value="${esc(chime.serial)}"
          ${mounted?.chime_serial === chime.serial ? "selected" : ""}>${esc(chime.serial)} / ${esc(chime.name)}</option>`).join("")}</select>`}
      ${groupTag(mounted?.frequency_group)}
    </div>`;
  });
  return `<div class="rack-drawing">${slots.join("")}</div>`;
}
