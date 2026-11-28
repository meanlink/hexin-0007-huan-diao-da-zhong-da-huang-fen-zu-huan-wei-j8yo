import {esc} from "../ui.js";
import {switchTower} from "../tower-state.js";

export function header(title, description, tower, towers) {
  return `<header class="foundry-heading"><div><p class="asset-stamp">${esc(tower.rack_label)}</p>
    <h1>${title}</h1><p>${description}</p></div><label>钟塔
    <select data-tower>${towers.map(t => `<option value="${esc(t.code)}" ${t.code === tower.code ? "selected" : ""}>
      ${esc(t.label)}</option>`).join("")}</select></label></header>`;
}

export function onTower(root, refresh) {
  root.querySelector("[data-tower]")?.addEventListener("change", event => {
    switchTower(event.target.value);
    refresh(root);
  });
}

export const message = '<p class="copper-status" data-action-status role="status"></p>';
