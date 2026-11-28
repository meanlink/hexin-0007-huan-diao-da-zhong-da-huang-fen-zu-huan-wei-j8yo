from dataclasses import asdict
from hashlib import sha256
import json

import numpy as np
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

from .models import Signal

GROUPS = 3


def fingerprint(signals):
    data = json.dumps([asdict(signal) for signal in signals], sort_keys=True, separators=(",", ":")).encode()
    return sha256(data).hexdigest()


def read_signals(rows):
    return [Signal.read(row) for row in rows]


def cluster(signals):
    if len(signals) < GROUPS * 2:
        raise ValueError("每座钟塔至少要有六支音簧的测振记录。")
    matrix = np.array([signal.features for signal in signals], dtype=np.float64)
    if len(np.unique(matrix, axis=0)) < GROUPS:
        raise ValueError("有效响应形状不足三种，请补测。")
    scales = np.maximum(matrix.std(axis=0), 1.0)
    normalized = (matrix - matrix.mean(axis=0)) / scales
    delta = normalized[:, None, :] - normalized[None, :, :]
    distance_squared = np.sum(delta * delta, axis=2)
    positive = distance_squared[distance_squared > 1e-12]
    bandwidth_sq = float(np.median(positive))
    similarity = np.exp(-distance_squared / (2 * bandwidth_sq))
    np.fill_diagonal(similarity, 0)
    degree = similarity.sum(axis=1)
    inverse_degree = np.diag(1 / np.sqrt(degree))
    laplacian = np.eye(len(signals)) - inverse_degree @ similarity @ inverse_degree
    _eigvals, eigenvectors = np.linalg.eigh(laplacian)
    embedding = eigenvectors[:, :GROUPS]
    embedding /= np.maximum(np.linalg.norm(embedding, axis=1, keepdims=True), 1e-12)
    labels = KMeans(n_clusters=GROUPS, random_state=17, n_init=20).fit_predict(embedding)
    actual = set(labels.tolist())
    if len(actual) < GROUPS:
        raise ValueError("当前测振响应无法稳定形成三组。")
    ordered = sorted(actual, key=lambda label: float(np.mean(matrix[labels == label, 0])))
    renumber = {label: index + 1 for index, label in enumerate(ordered)}
    return {
        "signature": fingerprint(signals),
        "silhouette": round(float(silhouette_score(normalized, labels)), 4),
        "members": [
            {"chime_serial": signal.serial, "tested_at": signal.tested_at, "frequency_group": renumber[label]}
            for signal, label in zip(signals, labels.tolist())
        ],
    }
