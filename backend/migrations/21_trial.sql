CREATE TABLE IF NOT EXISTS trial_orders (
    id VARCHAR(40) PRIMARY KEY,
    plan_code VARCHAR(24) NOT NULL REFERENCES rack_plans(code),
    tower_code VARCHAR(16) NOT NULL REFERENCES towers(code),
    arrangement_hash VARCHAR(64) NOT NULL,
    readings_hash VARCHAR(64) NOT NULL,
    arrangement TEXT NOT NULL,
    readings TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total > 0),
    status VARCHAR(12) NOT NULL CHECK (status IN ('queued','running','passed','failed')),
    job_id VARCHAR(40),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(plan_code, arrangement_hash, readings_hash)
);
CREATE INDEX IF NOT EXISTS trial_orders_plan ON trial_orders(plan_code, created_at DESC);
CREATE TABLE IF NOT EXISTS trial_checks (
    trial_id VARCHAR(40) NOT NULL REFERENCES trial_orders(id),
    combo_index INTEGER NOT NULL CHECK (combo_index >= 0),
    passed BOOLEAN NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',
    PRIMARY KEY(trial_id, combo_index)
);
