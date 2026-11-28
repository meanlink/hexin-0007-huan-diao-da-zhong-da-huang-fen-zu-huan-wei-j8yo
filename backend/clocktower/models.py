from dataclasses import dataclass


@dataclass(frozen=True)
class Signal:
    serial: str
    tested_at: str
    fundamental: float
    second: float
    third: float
    decay: float

    @classmethod
    def read(cls, row):
        return cls(
            row["serial"], row["tested_at"].isoformat(), row["fundamental_hz"], row["second_hz"],
            row["third_hz"], row["decay_ms"],
        )

    @property
    def features(self):
        return (self.fundamental, self.second, self.third, self.decay)


@dataclass(frozen=True)
class Position:
    row: int
    column: int

    @classmethod
    def from_slot(cls, slot):
        return cls(ord(slot[0]) - ord("A"), int(slot[1]) - 1)

    def touches(self, other):
        return abs(self.row - other.row) + abs(self.column - other.column) == 1
