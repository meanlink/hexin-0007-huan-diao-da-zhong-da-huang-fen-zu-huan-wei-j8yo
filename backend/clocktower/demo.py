from datetime import datetime

from .resonance import latest, save_fit

TOWER = "NORTH"
CHIMES = (
    ("J1", "低音壹", "锡青铜", 2040, (377.2, 751.3, 1129.8, 1920)),
    ("J2", "低音贰", "锡青铜", 2080, (382.5, 758.8, 1144.2, 1944)),
    ("J3", "中音壹", "铝青铜", 1750, (625.1, 1249.1, 1874.6, 2610)),
    ("J4", "中音贰", "铝青铜", 1780, (631.2, 1268.2, 1899.9, 2656)),
    ("J5", "高音壹", "硅青铜", 1290, (923.7, 1844.4, 2778.6, 3470)),
    ("J6", "高音贰", "硅青铜", 1270, (928.4, 1864.6, 2781.5, 3512)),
)
SLOTS = ("A1", "A2", "A3", "B1", "B2", "B3")


def seed(db):
    db.execute("INSERT INTO towers VALUES (%s,%s,%s) ON CONFLICT DO NOTHING", (TOWER, "北塔十二点钟", "铜梁二排架"))
    for i, (serial, name, alloy, mass, bands) in enumerate(CHIMES):
        db.execute("INSERT INTO chimes VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                   (serial, TOWER, name, alloy, mass))
        for day in (18, 24):
            measured = tuple(value - (24-day)*0.75 for value in bands)
            db.execute(
                "INSERT INTO sweeps VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                (serial, datetime(2026, 11, day, 9, 5+i*4), *measured, f"北塔铜梁 J{i+1} 响应校样 r{day}"),
            )
    saved = latest(db, TOWER)
    signature = (saved or save_fit(db, TOWER))["signature"]
    for code, status, note, allocation in (
        ("NT-0620", "installed", "六月批次双人复核，原装档案入库。", ("J1", "J3", "J5", "J4", "J6", "J2")),
        ("NT-1125", "draft", "", ("J1", "J2", "J5", "J4", "J6", "J3")),
    ):
        changed = db.execute(
            """INSERT INTO rack_plans(code,tower_code,signature,status,inspection_note)
            VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
            (code, TOWER, signature, status, note),
        )
        if changed:
            for slot, serial in zip(SLOTS, allocation):
                db.execute("INSERT INTO rack_placements VALUES (%s,%s,%s)", (code, slot, serial))
    return {name: db.one(f"SELECT COUNT(*) AS n FROM {name}")["n"] for name in
            ("towers", "chimes", "sweeps", "resonance_runs", "resonance_members", "rack_plans", "rack_placements")}
