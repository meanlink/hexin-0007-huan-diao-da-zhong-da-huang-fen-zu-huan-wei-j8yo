CREATE TABLE IF NOT EXISTS towers (
    code VARCHAR(16) PRIMARY KEY,
    label VARCHAR(60) NOT NULL,
    rack_label VARCHAR(30) NOT NULL
);
CREATE TABLE IF NOT EXISTS chimes (
    serial VARCHAR(12) PRIMARY KEY,
    tower_code VARCHAR(16) NOT NULL REFERENCES towers(code),
    name VARCHAR(30) NOT NULL,
    alloy VARCHAR(20) NOT NULL,
    mass_g INTEGER NOT NULL CHECK (mass_g > 0)
);
CREATE TABLE IF NOT EXISTS sweeps (
    chime_serial VARCHAR(12) NOT NULL REFERENCES chimes(serial),
    tested_at TIMESTAMP NOT NULL,
    fundamental_hz DOUBLE PRECISION NOT NULL CHECK (fundamental_hz BETWEEN 100 AND 4000),
    second_hz DOUBLE PRECISION NOT NULL CHECK (second_hz > fundamental_hz AND second_hz <= 8000),
    third_hz DOUBLE PRECISION NOT NULL CHECK (third_hz > second_hz AND third_hz <= 12000),
    decay_ms DOUBLE PRECISION NOT NULL CHECK (decay_ms BETWEEN 100 AND 10000),
    operator_note VARCHAR(180) NOT NULL,
    PRIMARY KEY(chime_serial, tested_at)
);
CREATE TABLE IF NOT EXISTS resonance_runs (
    signature VARCHAR(64) PRIMARY KEY,
    tower_code VARCHAR(16) NOT NULL REFERENCES towers(code),
    silhouette DOUBLE PRECISION NOT NULL CHECK (silhouette BETWEEN -1 AND 1),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS resonance_members (
    signature VARCHAR(64) NOT NULL REFERENCES resonance_runs(signature),
    chime_serial VARCHAR(12) NOT NULL REFERENCES chimes(serial),
    tested_at TIMESTAMP NOT NULL,
    frequency_group INTEGER NOT NULL CHECK (frequency_group BETWEEN 1 AND 3),
    PRIMARY KEY(signature, chime_serial),
    FOREIGN KEY(chime_serial, tested_at) REFERENCES sweeps(chime_serial, tested_at)
);
CREATE TABLE IF NOT EXISTS rack_plans (
    code VARCHAR(24) PRIMARY KEY,
    tower_code VARCHAR(16) NOT NULL REFERENCES towers(code),
    signature VARCHAR(64) NOT NULL REFERENCES resonance_runs(signature),
    inspection_note VARCHAR(200) NOT NULL DEFAULT '',
    status VARCHAR(12) NOT NULL CHECK (status IN ('draft','approved','installed','retired')),
    CHECK (status NOT IN ('installed','retired') OR inspection_note <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS single_live_rack ON rack_plans(tower_code) WHERE status='installed';
CREATE TABLE IF NOT EXISTS rack_placements (
    plan_code VARCHAR(24) NOT NULL REFERENCES rack_plans(code),
    slot VARCHAR(2) NOT NULL CHECK (slot IN ('A1','A2','A3','B1','B2','B3')),
    chime_serial VARCHAR(12) NOT NULL REFERENCES chimes(serial),
    PRIMARY KEY(plan_code, slot),
    UNIQUE(plan_code, chime_serial)
);
