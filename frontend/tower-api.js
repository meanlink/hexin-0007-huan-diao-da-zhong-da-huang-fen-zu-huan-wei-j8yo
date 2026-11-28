import {api} from "./ui.js";

const prefix = tower => `/towers/${encodeURIComponent(tower)}`;
const planRoute = code => `/plans/${encodeURIComponent(code)}`;
const sweepRoute = serial => `/chimes/${encodeURIComponent(serial)}/sweeps`;
export const towers = () => api("/towers");
export const catalogue = tower => api(prefix(tower) + "/chimes");
export const scans = tower => api(prefix(tower) + "/sweeps");
export const history = serial => api(sweepRoute(serial));
export const createSweep = (serial, record) => api(sweepRoute(serial), {method: "POST", body: record});
export const grouping = tower => api(prefix(tower) + "/resonance");
export const compute = tower => api(prefix(tower) + "/resonance", {method: "POST"});
export const listPlans = tower => api(prefix(tower) + "/plans");
export const createPlan = (tower, code) => api(prefix(tower) + "/plans", {method: "POST", body: {code}});
export const saveMounts = (code, placements) => api(planRoute(code) + "/placements", {method: "PUT", body: {placements}});
export const assess = code => api(planRoute(code) + "/assessment");
export const approve = code => api(planRoute(code) + "/approve", {method: "POST"});
export const install = (code, note) => api(planRoute(code) + "/install", {method: "POST", body: {note}});
