from fastapi import HTTPException

from infra.db import tx
from .inventory import LATEST_SWEEPS, lock_tower
from .spectral import cluster, fingerprint, read_signals


def active_signals(db, tower):
    return read_signals(db.all(LATEST_SWEEPS, (tower,)))


def latest(db, tower):
    record = db.one(
        """SELECT * FROM resonance_runs WHERE tower_code=%s
        ORDER BY created_at DESC, signature DESC LIMIT 1""",
        (tower,),
    )
    if record is None:
        return None
    record["members"] = db.all(
        """SELECT chime_serial,tested_at,frequency_group FROM resonance_members
        WHERE signature=%s ORDER BY chime_serial""",
        (record["signature"],),
    )
    record["current"] = record["signature"] == fingerprint(active_signals(db, tower))
    return record


def require_current(db, tower, signature):
    if signature != fingerprint(active_signals(db, tower)):
        raise HTTPException(409, "已有新的测振记录。请重新计算分组，并使用新分组建案。")


def save_fit(db, tower):
    result = cluster(active_signals(db, tower))
    db.execute(
        """INSERT INTO resonance_runs(signature,tower_code,silhouette)
        VALUES (%s,%s,%s) ON CONFLICT DO NOTHING""",
        (result["signature"], tower, result["silhouette"]),
    )
    for member in result["members"]:
        db.execute(
            """INSERT INTO resonance_members(signature,chime_serial,tested_at,frequency_group)
            VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
            (result["signature"], member["chime_serial"], member["tested_at"], member["frequency_group"]),
        )
    return result


def job(payload):
    tower = payload["tower"]
    with tx() as db:
        lock_tower(db, tower)
        return save_fit(db, tower)
