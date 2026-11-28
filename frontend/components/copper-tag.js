import {esc} from "../ui.js";
import {groupNames, headings} from "../tower-codes.js";

export function groupTag(number) {
  return number ? `<span class="copper-tag group-${number}">${groupNames[number]}</span>`
    : '<span class="copper-tag">尚未分组</span>';
}
export function planTag(status) {
  return `<span class="copper-tag ${esc(status)}">${headings[status]}</span>`;
}
