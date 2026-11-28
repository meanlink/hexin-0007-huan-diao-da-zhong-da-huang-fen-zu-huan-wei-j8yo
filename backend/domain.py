from fastapi import APIRouter, Depends, HTTPException

from infra.auth import access
from infra.db import tx
from infra.queue import enqueue

from clocktower import handover, inventory, resonance, trial
from clocktower.demo import seed
from clocktower.schemas import ArrangementInput, InstallInput, NewPlan, SweepInput

router = APIRouter()
JOBS = {"estimate-tower-resonance": resonance.job, trial.KIND: trial.job}
read = Depends(access())
write = Depends(access("operator", "admin"))
authorize = Depends(access("admin"))


@router.get("/towers", dependencies=[read])
def tower_list():
    with tx() as db:
        return db.all(inventory.TOWERS)


@router.get("/towers/{tower}/chimes", dependencies=[read])
def asset_list(tower: str):
    with tx() as db:
        return db.all(inventory.CHIMES, (tower,))


@router.get("/towers/{tower}/sweeps", dependencies=[read])
def current_sweeps(tower: str):
    with tx() as db:
        return db.all(inventory.LATEST_SWEEPS, (tower,))


@router.get("/chimes/{serial}/sweeps", dependencies=[read])
def previous_sweeps(serial: str):
    with tx() as db:
        return inventory.chime_sweeps(db, serial)


@router.post("/chimes/{serial}/sweeps", status_code=201, dependencies=[write])
def record_sweep(serial: str, values: SweepInput):
    with tx() as db:
        return inventory.add_sweep(db, serial, values)


@router.get("/towers/{tower}/resonance", dependencies=[read])
def latest_groups(tower: str):
    with tx() as db:
        return resonance.latest(db, tower)


@router.post("/towers/{tower}/resonance", status_code=202, dependencies=[write])
def compute_groups(tower: str):
    with tx() as db:
        if len(resonance.active_signals(db, tower)) < 6:
            raise HTTPException(409, "尚未收集至少六支音簧的测振响应。")
    return {"job_id": enqueue("estimate-tower-resonance", {"tower": tower})}


@router.get("/towers/{tower}/plans", dependencies=[read])
def rack_plans(tower: str):
    with tx() as db:
        return handover.list_plans(db, tower)


@router.post("/towers/{tower}/plans", status_code=201, dependencies=[write])
def create_plan(tower: str, values: NewPlan):
    with tx() as db:
        return handover.start(db, tower, values.code)


@router.put("/plans/{code}/placements", dependencies=[write])
def adjust_plan(code: str, values: ArrangementInput):
    with tx() as db:
        return handover.arrange(db, code, values)


@router.get("/plans/{code}/assessment", dependencies=[read])
def conflicts(code: str):
    with tx() as db:
        return handover.assess(db, code)


@router.post("/plans/{code}/trials", status_code=202, dependencies=[write])
def submit_trial(code: str):
    with tx() as db:
        return {"trial": trial.submit(db, handover.plan(db, code)), "matching": True, "blocked": None}


@router.get("/plans/{code}/trials", dependencies=[read])
def plan_trial(code: str):
    with tx() as db:
        return trial.latest(db, handover.plan(db, code))


@router.post("/plans/{code}/approve", dependencies=[authorize])
def approve_arrangement(code: str):
    with tx() as db:
        return handover.approve(db, code)


@router.post("/plans/{code}/install", dependencies=[write])
def install_arrangement(code: str, values: InstallInput):
    with tx() as db:
        return handover.install(db, code, values)
