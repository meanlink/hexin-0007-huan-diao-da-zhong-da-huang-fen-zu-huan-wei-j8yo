from fastapi import HTTPException

TOWERS = "SELECT * FROM towers ORDER BY code"
CHIMES = "SELECT * FROM chimes WHERE tower_code=%s ORDER BY serial"
LATEST_SWEEPS = """
SELECT DISTINCT ON (c.serial) c.serial, c.name, s.tested_at, s.fundamental_hz,
    s.second_hz, s.third_hz, s.decay_ms, s.operator_note
FROM chimes c JOIN sweeps s ON s.chime_serial=c.serial
WHERE c.tower_code=%s ORDER BY c.serial,s.tested_at DESC
"""


def lock_tower(db, tower):
    row = db.one("SELECT * FROM towers WHERE code=%s FOR UPDATE", (tower,))
    if not row:
        raise HTTPException(404, "钟塔没有登记。")
    return row


def chime_sweeps(db, serial):
    return db.all(
        """SELECT * FROM sweeps WHERE chime_serial=%s
        ORDER BY tested_at DESC LIMIT 25""",
        (serial,),
    )


def add_sweep(db, serial, values):
    chime = db.one("SELECT * FROM chimes WHERE serial=%s", (serial,))
    if not chime:
        raise HTTPException(404, "找不到音簧编号。")
    lock_tower(db, chime["tower_code"])
    changed = db.execute(
        """INSERT INTO sweeps(chime_serial,tested_at,fundamental_hz,second_hz,third_hz,decay_ms,operator_note)
        VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (serial, values.tested_at, values.fundamental_hz, values.second_hz, values.third_hz,
         values.decay_ms, values.operator_note),
    )
    if not changed:
        raise HTTPException(409, "这一测振时间已登记。")
    return db.one("SELECT * FROM sweeps WHERE chime_serial=%s AND tested_at=%s", (serial, values.tested_at))
