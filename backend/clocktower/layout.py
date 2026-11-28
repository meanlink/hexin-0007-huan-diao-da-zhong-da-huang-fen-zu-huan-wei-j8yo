from itertools import combinations

from .enums import Slot
from .models import Position


def inspect(placements, memberships):
    filled = {position["slot"]: position["chime_serial"] for position in placements}
    slots = list(Slot)
    missing_slots = [slot.value for slot in slots if slot not in filled]
    unmeasured = [serial for serial in filled.values() if serial not in memberships]
    neighbors = []
    for left_slot, right_slot in combinations(filled, 2):
        if not Position.from_slot(left_slot).touches(Position.from_slot(right_slot)):
            continue
        left, right = filled[left_slot], filled[right_slot]
        group = memberships.get(left)
        if group is not None and group == memberships.get(right):
            neighbors.append({
                "slots": [left_slot, right_slot],
                "serials": [left, right],
                "frequency_group": group,
            })
    return {"complete": not missing_slots, "missing_slots": missing_slots,
            "unmeasured": unmeasured, "conflicts": neighbors}
