"""送审试算：按摆法和每支音簧最近两次实测穷举搭配，沿用原分组算法校验。

试算只读计算，不写入 resonance_runs / resonance_members，因此不影响在用分组。
每套搭配的结论逐条落到 trial_checks，进程中断后从剩余搭配续跑；同一摆法与
同一批读数重复送审命中唯一约束，不会新增试算单。
"""
import json
from hashlib import sha256
from itertools import product
from uuid import uuid4

from fastapi import HTTPException

from infra.db import tx
from infra.queue import enqueue, redis

from .enums import Slot, PlanStatus
from .inventory import lock_tower
from .layout import inspect
from .models import Signal
from .spectral import cluster

KIND = "trial-rack-plan"
WINDOW = 2
ACTIVE = ("queued", "running")
SETTLED = ("passed", "failed")


def _canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _digest(value):
    return sha256(_canonical(value).encode("utf-8")).hexdigest()


def _reading(row):
    return {
        "tested_at": row["tested_at"].isoformat(),
        "fundamental_hz": row["fundamental_hz"],
        "second_hz": row["second_hz"],
        "third_hz": row["third_hz"],
        "decay_ms": row["decay_ms"],
    }


def _latest_two(db, serial):
    return db.all(
        """SELECT tested_at,fundamental_hz,second_hz,third_hz,decay_ms FROM sweeps
           WHERE chime_serial=%s ORDER BY tested_at DESC LIMIT %s""",
        (serial, WINDOW),
    )


def snapshot(db, plan):
    """记下送审时的摆法与每支音簧最近两次实测。缺复测直接退单。"""
    mounted = {row["slot"]: row["chime_serial"] for row in plan["placements"]}
    absent = sorted(slot.value for slot in Slot if slot.value not in mounted)
    if absent:
        raise HTTPException(409, f"六个挂位需要全部布置后才能送审，尚缺 {'、'.join(absent)}。")
    arrangement = {slot: mounted[slot] for slot in sorted(mounted)}
    serials = sorted(mounted.values())
    candidates = {}
    short = []
    for serial in serials:
        rows = _latest_two(db, serial)
        if len(rows) < WINDOW:
            short.append(serial)
            continue
        candidates[serial] = [_reading(row) for row in rows]
    if short:
        raise HTTPException(
            409,
            f"以下音簧缺少复测（最近两次实测不足）：{'、'.join(short)}。退单，请补测后再送审。",
        )
    readings = {"serials": serials, "candidates": candidates}
    return {
        "arrangement": arrangement,
        "readings": readings,
        "arrangement_hash": _digest(arrangement),
        "readings_hash": _digest(readings),
    }


def evaluate(readings, arrangement, choice):
    """用同一套算法对一套搭配重新分组，再查横竖邻位。"""
    serials = readings["serials"]
    chosen = {serial: readings["candidates"][serial][choice[index]] for index, serial in enumerate(serials)}
    signals = [
        Signal(serial, chosen[serial]["tested_at"], chosen[serial]["fundamental_hz"],
               chosen[serial]["second_hz"], chosen[serial]["third_hz"], chosen[serial]["decay_ms"])
        for serial in serials
    ]
    picks = {serial: chosen[serial]["tested_at"] for serial in serials}
    try:
        fitted = cluster(signals)
    except Exception as error:  # 少支、响应不足三种或聚类不稳，都算这套搭配卡住
        return False, {"picks": picks, "reason": "groups", "message": str(error)}
    memberships = {member["chime_serial"]: member["frequency_group"] for member in fitted["members"]}
    groups = {serial: memberships[serial] for serial in serials}
    mount = [{"slot": slot, "chime_serial": serial} for slot, serial in sorted(arrangement.items())]
    report = inspect(mount, memberships)
    if report["conflicts"]:
        return False, {"picks": picks, "reason": "adjacent", "groups": groups,
                       "conflicts": report["conflicts"]}
    return True, {"picks": picks, "groups": groups, "silhouette": fitted["silhouette"]}


def _failed_checks(db, trial_id):
    failures = []
    for row in db.all(
        "SELECT combo_index,detail FROM trial_checks WHERE trial_id=%s AND passed=FALSE ORDER BY combo_index",
        (trial_id,),
    ):
        detail = json.loads(row["detail"])
        detail["combo_index"] = row["combo_index"]
        failures.append(detail)
    return failures


def _changes(db, row):
    mounted = {item["slot"]: item["chime_serial"] for item in db.all(
        "SELECT slot,chime_serial FROM rack_placements WHERE plan_code=%s", (row["plan_code"],)
    )}
    arrangement_changed = _digest({slot: mounted[slot] for slot in sorted(mounted)}) != row["arrangement_hash"]
    readings = json.loads(row["readings"])
    current = {}
    short = []
    for serial in readings["serials"]:
        rows = _latest_two(db, serial)
        if len(rows) < WINDOW:
            short.append(serial)
            continue
        current[serial] = [_reading(item) for item in rows]
    if short:
        readings_changed = True
    else:
        readings_changed = _digest({"serials": readings["serials"], "candidates": current}) != row["readings_hash"]
    return {
        "arrangement_changed": arrangement_changed,
        "readings_changed": readings_changed,
        "stale": arrangement_changed or readings_changed,
    }


def summary(db, row):
    checks = db.all(
        "SELECT combo_index,passed FROM trial_checks WHERE trial_id=%s ORDER BY combo_index", (row["id"],)
    )
    changes = _changes(db, row)
    interrupted = row["status"] in ACTIVE and _job_state(row["job_id"]) not in ACTIVE
    return {
        "id": row["id"],
        "plan_code": row["plan_code"],
        "status": row["status"],
        "total": row["total"],
        "checked": len(checks),
        "passed": sum(1 for item in checks if item["passed"]),
        "failures": _failed_checks(db, row["id"]),
        "arrangement": json.loads(row["arrangement"]),
        "readings": json.loads(row["readings"]),
        "arrangement_changed": changes["arrangement_changed"],
        "readings_changed": changes["readings_changed"],
        "stale": changes["stale"],
        "interrupted": interrupted,
        "eligible": row["status"] == "passed" and not changes["stale"],
        "job_id": row["job_id"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _matching(db, plan_code, arrangement_hash, readings_hash):
    return db.one(
        """SELECT * FROM trial_orders
           WHERE plan_code=%s AND arrangement_hash=%s AND readings_hash=%s""",
        (plan_code, arrangement_hash, readings_hash),
    )


def _newest(db, plan_code):
    return db.one(
        """SELECT * FROM trial_orders WHERE plan_code=%s
           ORDER BY created_at DESC,id DESC LIMIT 1""",
        (plan_code,),
    )


def _job_state(job_id):
    if not job_id:
        return None
    raw = redis.get(f"job:{job_id}")
    if raw is None:
        return None
    try:
        return json.loads(raw).get("status")
    except ValueError:
        return None


def _start_job(db, row):
    job_id = enqueue(KIND, {"trial_id": row["id"]})
    db.execute(
        "UPDATE trial_orders SET status='queued',job_id=%s,updated_at=CURRENT_TIMESTAMP WHERE id=%s",
        (job_id, row["id"]),
    )


def _ensure_job(db, row):
    """同一试算单中断后只重启任务，不新建试算单。"""
    if row["status"] not in ACTIVE or _job_state(row["job_id"]) in ACTIVE:
        return
    _start_job(db, row)


def submit(db, plan):
    fresh = db.one("SELECT * FROM rack_plans WHERE code=%s", (plan["code"],))
    if fresh is None:
        raise HTTPException(404, "找不到换位案。")
    if fresh["status"] != PlanStatus.DRAFT:
        raise HTTPException(409, "只有拟定中的换位案可以送审试算。")
    lock_tower(db, fresh["tower_code"])
    mounted = db.all(
        "SELECT slot,chime_serial FROM rack_placements WHERE plan_code=%s ORDER BY slot", (plan["code"],)
    )
    plan = dict(fresh, placements=mounted)
    snap = snapshot(db, plan)
    trial_id = uuid4().hex
    changed = db.execute(
        """INSERT INTO trial_orders(id,plan_code,tower_code,arrangement_hash,readings_hash,
                                     arrangement,readings,total,status)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,'queued') ON CONFLICT DO NOTHING""",
        (trial_id, plan["code"], plan["tower_code"], snap["arrangement_hash"], snap["readings_hash"],
         _canonical(snap["arrangement"]), _canonical(snap["readings"]),
         2 ** len(snap["readings"]["serials"])),
    )
    row = _matching(db, plan["code"], snap["arrangement_hash"], snap["readings_hash"])
    if row is None:
        raise HTTPException(500, "试算单未能登记，请稍后重试。")
    if changed:
        _start_job(db, row)
    else:
        _ensure_job(db, row)
    row = _matching(db, plan["code"], snap["arrangement_hash"], snap["readings_hash"])
    return summary(db, row)


def latest(db, plan):
    problem = None
    snap = None
    try:
        snap = snapshot(db, plan)
    except HTTPException as error:
        problem = str(error.detail)
    matched = None
    if snap is not None:
        matched = _matching(db, plan["code"], snap["arrangement_hash"], snap["readings_hash"])
    row = matched or _newest(db, plan["code"])
    if row is None:
        return {"trial": None, "matching": False, "blocked": problem}
    return {"trial": summary(db, row), "matching": matched is not None, "blocked": problem}


def _when(value):
    return str(value).replace("T", " ")[:16]


def _failure_hint(detail):
    usage = "，".join(
        f"{serial} 取 {_when(tested_at)}" for serial, tested_at in sorted(detail.get("picks", {}).items())
    )
    if detail.get("reason") == "adjacent":
        slots = "、".join("/".join(item["slots"]) for item in detail.get("conflicts", []))
        return f"{usage}：{slots} 同组相邻。"
    return f"{usage}：{detail.get('message', '无法稳定形成三组。')}"


def gate(db, plan):
    """签字前核对：试算单须与当前摆法和所用读数一致，且全部搭配过关。"""
    snap = snapshot(db, plan)
    row = _matching(db, plan["code"], snap["arrangement_hash"], snap["readings_hash"])
    if row is None:
        if _newest(db, plan["code"]) is None:
            raise HTTPException(409, "尚无复测试算单。请先在换位图送审并完成全部搭配试算，再签字。")
        raise HTTPException(409, "摆法或所用读数已变，这张试算单不能拿来签字。请用当前摆法与读数重新送审。")
    if row["status"] in ACTIVE:
        if _job_state(row["job_id"]) in ACTIVE:
            raise HTTPException(409, "复测试算仍在进行，全部搭配核完才能签字。")
        raise HTTPException(409, "复测试算已中断，请从剩余搭配续跑后再签字。")
    if row["status"] != "passed":
        failures = _failed_checks(db, row["id"])
        hint = f"第 {failures[0]['combo_index'] + 1} 套搭配卡住：{_failure_hint(failures[0])}" if failures else ""
        raise HTTPException(409, f"复测试算未全部过关，不能签字。{hint}")
    return row


def job(payload):
    trial_id = payload["trial_id"]
    with tx() as db:
        row = db.one("SELECT * FROM trial_orders WHERE id=%s", (trial_id,))
        if row is None:
            return {"trial_id": trial_id, "status": "missing"}
        if row["status"] in SETTLED:
            return summary(db, row)
        db.execute(
            "UPDATE trial_orders SET status='running',updated_at=CURRENT_TIMESTAMP WHERE id=%s", (trial_id,)
        )
        arrangement = json.loads(row["arrangement"])
        readings = json.loads(row["readings"])
        total = row["total"]
        done = {item["combo_index"] for item in db.all(
            "SELECT combo_index FROM trial_checks WHERE trial_id=%s", (trial_id,)
        )}
    serials = readings["serials"]
    for index, choice in enumerate(product((0, 1), repeat=len(serials))):
        if index in done:
            continue
        passed, detail = evaluate(readings, arrangement, choice)
        with tx() as db:
            db.execute(
                """INSERT INTO trial_checks(trial_id,combo_index,passed,detail)
                   VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
                (trial_id, index, passed, _canonical(detail)),
            )
    with tx() as db:
        row = db.one("SELECT * FROM trial_orders WHERE id=%s", (trial_id,))
        if row is None:
            return {"trial_id": trial_id, "status": "missing"}
        checks = db.all("SELECT combo_index,passed FROM trial_checks WHERE trial_id=%s", (trial_id,))
        if len(checks) >= total:
            verdict = "failed" if any(not item["passed"] for item in checks) else "passed"
            db.execute(
                "UPDATE trial_orders SET status=%s,updated_at=CURRENT_TIMESTAMP WHERE id=%s",
                (verdict, trial_id),
            )
        row = db.one("SELECT * FROM trial_orders WHERE id=%s", (trial_id,))
        return summary(db, row)
