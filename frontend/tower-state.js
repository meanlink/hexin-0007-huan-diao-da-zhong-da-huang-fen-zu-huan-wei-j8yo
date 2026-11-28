let towerCode;
let planCode;
let chimeCode;

export const useTower = towers => towers.find(tower => tower.code === towerCode) ?? towers[0];
export function switchTower(code) {
  towerCode = code;
  planCode = undefined;
  chimeCode = undefined;
}
export const currentPlan = plans => plans.find(plan => plan.code === planCode) ?? plans[0];
export const selectPlan = code => { planCode = code; };
export const currentChime = chimes => chimes.find(chime => chime.serial === chimeCode) ?? chimes[0];
export const selectChime = serial => { chimeCode = serial; };
