"""Hyperparameter optimization utilities for the Smart Loan Prediction network.

Section 5 of the project (Hasti). The module is deliberately independent of the
notebook: it has its own NumPy implementation of the 2-hidden-layer network,
mathematically identical to ``NeuralNetwork`` from Section 4 (same forward pass,
same backward pass, same binary cross-entropy, He initialization for the ReLU
family), plus a ``tanh`` activation needed for the search.

Design rules
------------
* **No test-set access.** Everything here only receives train and validation data.
* **Reproducibility.** Every run takes an explicit seed; every search result is
  written to a CSV cache, so a finished search is never recomputed by accident.
* **Honest estimates.** A configuration is always evaluated over several seeds;
  results are reported as mean and standard deviation.
* **Epochs are found, not guessed.** Early stopping on validation loss decides
  the number of epochs of every run.
* **Deployable output.** Trained weights are stored as a plain ``.npz`` file and
  can be served with ``load_predictor`` without any notebook class (avoids the
  ``__main__`` pickle problem of ``joblib``).
"""
from __future__ import annotations

import itertools
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.metrics import f1_score, roc_auc_score

logger = logging.getLogger("tuning")

__all__ = [
    "HPOData", "MLP", "fit", "evaluate_config", "grid_search", "random_search",
    "paired_comparison", "gradient_check", "save_weights", "load_predictor",
    "prepare_data", "data_fingerprint", "invalidate_stale_cache",
]

METRICS = ["val_loss", "val_acc", "val_f1", "val_auc", "train_loss", "best_epoch"]


# --------------------------------------------------------------------------- #
# Data container
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class HPOData:
    """Train and validation arrays. y must have shape (n, 1) with values 0/1."""
    X_train: np.ndarray
    y_train: np.ndarray
    X_val: np.ndarray
    y_val: np.ndarray

    def __post_init__(self) -> None:
        for name in ("y_train", "y_val"):
            y = getattr(self, name)
            if y.ndim != 2 or y.shape[1] != 1:
                raise ValueError(f"{name} must have shape (n, 1), got {y.shape}")
        if self.X_train.shape[1] != self.X_val.shape[1]:
            raise ValueError("Train and validation feature counts differ")
        if not (np.isfinite(self.X_train).all() and np.isfinite(self.X_val).all()):
            raise ValueError("Input contains NaN or infinite values")


# --------------------------------------------------------------------------- #
# Network
# --------------------------------------------------------------------------- #
def _sigmoid(z: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(z, -500, 500)))


ACTIVATIONS: Dict[str, Tuple[Callable, Callable]] = {
    "relu": (lambda z: np.maximum(0, z), lambda z: (z > 0).astype(float)),
    "leaky_relu": (lambda z: np.where(z > 0, z, 0.01 * z),
                   lambda z: np.where(z > 0, 1.0, 0.01)),
    "tanh": (np.tanh, lambda z: 1.0 - np.tanh(z) ** 2),
}


class MLP:
    """Input -> hidden1 -> hidden2 -> sigmoid output (binary classification)."""

    def __init__(self, n_in: int, hidden1: int, hidden2: int,
                 activation: str = "relu", seed: int = 0) -> None:
        if activation not in ACTIVATIONS:
            raise ValueError(f"Unknown activation '{activation}'. Choose from {list(ACTIVATIONS)}")
        self.activation_name = activation
        self.act, self.act_d = ACTIVATIONS[activation]
        self.rng = np.random.default_rng(seed)
        # He initialization for the ReLU family, Xavier for tanh
        gain = 1.0 if activation == "tanh" else 2.0
        init = lambda fan_in, fan_out: self.rng.standard_normal((fan_in, fan_out)) * np.sqrt(gain / fan_in)
        self.W1, self.b1 = init(n_in, hidden1), np.zeros((1, hidden1))
        self.W2, self.b2 = init(hidden1, hidden2), np.zeros((1, hidden2))
        self.W3, self.b3 = init(hidden2, 1), np.zeros((1, 1))

    # --- forward / loss / backward / update (same math as Section 4) -------- #
    def forward(self, x: np.ndarray) -> np.ndarray:
        self._x = x
        self._z1 = x @ self.W1 + self.b1
        self._a1 = self.act(self._z1)
        self._z2 = self._a1 @ self.W2 + self.b2
        self._a2 = self.act(self._z2)
        self._z3 = self._a2 @ self.W3 + self.b3
        self._a3 = _sigmoid(self._z3)
        return self._a3

    @staticmethod
    def loss(y: np.ndarray, p: np.ndarray) -> float:
        eps = 1e-8
        return float(-np.mean(y * np.log(p + eps) + (1 - y) * np.log(1 - p + eps)))

    def backward(self, y: np.ndarray) -> None:
        m = self._x.shape[0]
        dz3 = (self._a3 - y) / m
        self.dW3, self.db3 = self._a2.T @ dz3, dz3.sum(0, keepdims=True)
        dz2 = (dz3 @ self.W3.T) * self.act_d(self._z2)
        self.dW2, self.db2 = self._a1.T @ dz2, dz2.sum(0, keepdims=True)
        dz1 = (dz2 @ self.W2.T) * self.act_d(self._z1)
        self.dW1, self.db1 = self._x.T @ dz1, dz1.sum(0, keepdims=True)

    def update(self, lr: float) -> None:
        for p in ("W1", "b1", "W2", "b2", "W3", "b3"):
            setattr(self, p, getattr(self, p) - lr * getattr(self, "d" + p))

    # --- utilities ----------------------------------------------------------- #
    def predict_proba(self, x: np.ndarray) -> np.ndarray:
        return self.forward(x)

    def get_weights(self) -> List[np.ndarray]:
        return [getattr(self, p).copy() for p in ("W1", "b1", "W2", "b2", "W3", "b3")]

    def set_weights(self, weights: Sequence[np.ndarray]) -> None:
        for p, w in zip(("W1", "b1", "W2", "b2", "W3", "b3"), weights):
            setattr(self, p, w.copy())


def gradient_check(net: MLP, x: np.ndarray, y: np.ndarray,
                   n_checks: int = 5, eps: float = 1e-5, seed: int = 0) -> float:
    """Largest relative error between analytic and numerical gradients."""
    rng = np.random.default_rng(seed)
    net.forward(x)
    net.backward(y)
    worst = 0.0
    for name in ("W1", "b1", "W2", "b2", "W3", "b3"):
        w, g = getattr(net, name), getattr(net, "d" + name)
        for _ in range(n_checks):
            i = tuple(int(rng.integers(s)) for s in w.shape)
            old = w[i]
            w[i] = old + eps
            lp = net.loss(y, net.forward(x))
            w[i] = old - eps
            lm = net.loss(y, net.forward(x))
            w[i] = old
            num = (lp - lm) / (2 * eps)
            worst = max(worst, abs(num - g[i]) / max(1e-8, abs(num) + abs(g[i])))
    return worst


# --------------------------------------------------------------------------- #
# Training one configuration
# --------------------------------------------------------------------------- #
def fit(data: HPOData, lr: float = 0.05, hidden1: int = 32, hidden2: int = 16,
        batch_size: int = 64, activation: str = "relu", max_epochs: int = 100,
        patience: int = 10, seed: int = 0, keep_model: bool = False) -> Optional[dict]:
    """Train with mini-batch SGD and early stopping on validation loss.

    The weights of the best epoch are restored before the final metrics are
    computed. Returns ``None`` if training diverged before any finite loss.
    """
    if lr <= 0 or batch_size < 1 or max_epochs < 1 or patience < 1:
        raise ValueError("lr, batch_size, max_epochs and patience must be positive")
    net = MLP(data.X_train.shape[1], hidden1, hidden2, activation, seed)
    n = len(data.X_train)
    best, best_w, best_epoch, wait = np.inf, None, 0, 0
    train_hist: List[float] = []
    val_hist: List[float] = []

    for epoch in range(max_epochs):
        order = net.rng.permutation(n)
        for i in range(0, n, batch_size):
            b = order[i:i + batch_size]
            net.forward(data.X_train[b])
            net.backward(data.y_train[b])
            net.update(lr)
        tl = net.loss(data.y_train, net.forward(data.X_train))
        vl = net.loss(data.y_val, net.forward(data.X_val))
        if not np.isfinite(vl):
            break
        train_hist.append(tl)
        val_hist.append(vl)
        if vl < best - 1e-5:
            best, best_w, best_epoch, wait = vl, net.get_weights(), epoch + 1, 0
        else:
            wait += 1
            if wait >= patience:
                break
    if best_w is None:
        return None

    net.set_weights(best_w)
    prob = net.predict_proba(data.X_val).ravel()
    pred = (prob >= 0.5).astype(int)
    yv = data.y_val.ravel().astype(int)
    result = {
        "val_loss": best,
        "val_acc": float((pred == yv).mean()),
        "val_f1": float(f1_score(yv, pred)),
        "val_auc": float(roc_auc_score(yv, prob)),
        "train_loss": float(train_hist[best_epoch - 1]),
        "best_epoch": best_epoch,
        "history": {"loss": train_hist, "val_loss": val_hist},
    }
    if keep_model:
        result["model"] = net
    return result


def evaluate_config(data: HPOData, seeds: Iterable[int] = (0, 1),
                    return_runs: bool = False, **cfg) -> Optional[dict]:
    """Mean and std of the validation metrics of one configuration over seeds."""
    runs = [r for r in (fit(data, seed=s, **cfg) for s in seeds) if r is not None]
    if not runs:
        return None
    row = {m: float(np.mean([r[m] for r in runs])) for m in METRICS}
    row["val_loss_std"] = float(np.std([r["val_loss"] for r in runs]))
    row["val_acc_std"] = float(np.std([r["val_acc"] for r in runs]))
    row["n_seeds"] = len(runs)
    if return_runs:
        row["runs"] = runs
    return row


def data_fingerprint(data: HPOData) -> str:
    """Short hash of the arrays; identifies the preprocessing a cache belongs to."""
    import hashlib
    h = hashlib.md5()
    for a in (data.X_train, data.y_train, data.X_val, data.y_val):
        h.update(np.ascontiguousarray(a).tobytes())
    return h.hexdigest()[:12]


def invalidate_stale_cache(data: HPOData, folder: str, pattern: str = "stage*.csv") -> bool:
    """Delete cached search results if the data changed since they were computed.

    Protects against reusing results after someone edits the preprocessing.
    Returns True if the cache was cleared.
    """
    folder_p = Path(folder)
    folder_p.mkdir(parents=True, exist_ok=True)
    marker = folder_p / "hpo_data_fingerprint.txt"
    fp = data_fingerprint(data)
    stale = marker.exists() and marker.read_text().strip() != fp
    if stale:
        for f in list(folder_p.glob(pattern)) + list(folder_p.glob("random_search*.csv")):
            f.unlink()
    marker.write_text(fp)
    return stale


# --------------------------------------------------------------------------- #
# Searches (with CSV cache)
# --------------------------------------------------------------------------- #
def _flatten(combo: Dict) -> Dict:
    """Allow ``hidden=(h1, h2)`` in a grid and flatten it to two columns."""
    out = dict(combo)
    if "hidden" in out:
        out["hidden1"], out["hidden2"] = out.pop("hidden")
    return out


def _key(cfg: Dict, keys: Sequence[str]) -> Tuple:
    return tuple(round(float(cfg[k]), 9) if isinstance(cfg[k], (int, float)) else cfg[k]
                 for k in keys)


def grid_search(data: HPOData, grid: Dict[str, Sequence], seeds: Iterable[int] = (0, 1),
                fixed: Optional[Dict] = None, cache_path: Optional[str] = None,
                max_seconds: Optional[float] = None, verbose: bool = True) -> pd.DataFrame:
    """Exhaustive grid search. Finished configurations are loaded from the cache.

    ``grid`` values are lists; use ``"hidden": [(32, 16), ...]`` for architectures.
    ``max_seconds`` stops early (progress is saved) so long searches can be resumed.
    Returns a DataFrame sorted by validation loss.
    """
    fixed = fixed or {}
    seeds = tuple(seeds)
    names = list(_flatten({k: grid[k][0] for k in grid}))
    rows: List[Dict] = []
    done = set()
    cache = Path(cache_path) if cache_path else None
    if cache is not None and cache.exists():
        rows = pd.read_csv(cache).to_dict("records")
        done = {_key(r, names) for r in rows}
    t0 = time.time()
    for combo in itertools.product(*grid.values()):
        cfg = _flatten(dict(zip(grid.keys(), combo)))
        if _key(cfg, names) in done:
            continue
        if max_seconds is not None and time.time() - t0 > max_seconds:
            logger.warning("Stopped by time budget; rerun to resume.")
            break
        res = evaluate_config(data, seeds, **{**fixed, **cfg})
        if res is None:                      # diverged for every seed
            res = {m: np.nan for m in METRICS}
            res.update(val_loss_std=np.nan, val_acc_std=np.nan, n_seeds=0)
        rows.append({**cfg, **res})
        if verbose:
            print(f"{cfg}  val_loss={res['val_loss']:.4f}  val_acc={res['val_acc']:.4f}", flush=True)
        if cache is not None:
            cache.parent.mkdir(parents=True, exist_ok=True)
            pd.DataFrame(rows).to_csv(cache, index=False)
    return pd.DataFrame(rows).sort_values("val_loss").reset_index(drop=True)


def random_search(data: HPOData, n_trials: int = 30, seed: int = 7,
                  seeds: Iterable[int] = (0,), cache_path: Optional[str] = None,
                  lr_range: Tuple[float, float] = (-2.5, 0.3),
                  hidden_choices: Sequence[Tuple[int, int]] = ((8, 4), (16, 8), (32, 16), (64, 32), (128, 64), (64, 64)),
                  batch_choices: Sequence[int] = (32, 64, 128, 256),
                  activation_choices: Sequence[str] = ("relu", "leaky_relu", "tanh"),
                  max_epochs: int = 100) -> pd.DataFrame:
    """Random search (log-uniform learning rate) used to cross-check the grid."""
    cache = Path(cache_path) if cache_path else None
    if cache is not None and cache.exists():
        return pd.read_csv(cache)
    rng = np.random.default_rng(seed)
    rows = []
    for t in range(n_trials):
        h = hidden_choices[int(rng.integers(len(hidden_choices)))]
        cfg = dict(activation=str(rng.choice(activation_choices)),
                   lr=float(10 ** rng.uniform(*lr_range)),
                   hidden1=h[0], hidden2=h[1],
                   batch_size=int(rng.choice(batch_choices)))
        res = evaluate_config(data, seeds, max_epochs=max_epochs, **cfg)
        if res is not None:
            rows.append({"trial": t + 1, **cfg, **res})
    df = pd.DataFrame(rows)
    if cache is not None:
        cache.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(cache, index=False)
    return df


# --------------------------------------------------------------------------- #
# Statistics
# --------------------------------------------------------------------------- #
def paired_comparison(baseline: Sequence[float], tuned: Sequence[float],
                      confidence: float = 0.95) -> dict:
    """Paired t-test (same seeds) on a lower-is-better metric such as val loss.

    ``mean_improvement`` is baseline minus tuned, so a positive value means the
    tuned configuration is better. Returns the confidence interval and p-value.
    """
    b, t = np.asarray(baseline, float), np.asarray(tuned, float)
    if b.shape != t.shape or len(b) < 2:
        raise ValueError("Need two equally long samples with at least 2 seeds")
    diff = b - t
    mean, sem = diff.mean(), stats.sem(diff)
    lo, hi = stats.t.interval(confidence, len(diff) - 1, loc=mean, scale=sem)
    return {"mean_improvement": float(mean), "ci_low": float(lo), "ci_high": float(hi),
            "p_value": float(stats.ttest_rel(b, t).pvalue), "n": int(len(diff))}


# --------------------------------------------------------------------------- #
# Persistence and serving
# --------------------------------------------------------------------------- #
def save_weights(net: MLP, path: str, metadata: Optional[Dict] = None) -> None:
    """Save weights and activation to a plain ``.npz`` (no pickled classes)."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    w = dict(zip(("W1", "b1", "W2", "b2", "W3", "b3"), net.get_weights()))
    np.savez(path, activation=net.activation_name, **w, **(metadata or {}))


class _Predictor:
    def __init__(self, weights: Dict[str, np.ndarray], activation: str) -> None:
        self.w, self.act = weights, ACTIVATIONS[activation][0]

    def predict_proba(self, x: np.ndarray) -> np.ndarray:
        a1 = self.act(x @ self.w["W1"] + self.w["b1"])
        a2 = self.act(a1 @ self.w["W2"] + self.w["b2"])
        return _sigmoid(a2 @ self.w["W3"] + self.w["b3"])

    def predict(self, x: np.ndarray, threshold: float = 0.5) -> np.ndarray:
        return (self.predict_proba(x) >= threshold).astype(int)


def load_predictor(path: str) -> _Predictor:
    """Load a model saved by ``save_weights`` (for the FastAPI backend)."""
    z = np.load(path, allow_pickle=False)
    return _Predictor({k: z[k] for k in ("W1", "b1", "W2", "b2", "W3", "b3")}, str(z["activation"]))


# --------------------------------------------------------------------------- #
# Standalone data preparation (same pipeline as Section 3) for scripts/tests
# --------------------------------------------------------------------------- #
def prepare_data(csv_path: str, seed: int = 42) -> HPOData:
    """Rebuild Sama's split and preprocessing (scaler fit on train only)."""
    from sklearn.compose import ColumnTransformer
    from sklearn.model_selection import train_test_split
    from sklearn.preprocessing import OneHotEncoder, StandardScaler

    df = pd.read_csv(csv_path)
    x, y = df.drop(columns=["loan_status", "customer_id"]), df["loan_status"]
    cat = [c for c in x.columns if x[c].dtype == object or str(x[c].dtype) in ("str", "string", "category")]
    x_tv, _, y_tv, _ = train_test_split(x, y, test_size=0.15, random_state=seed, stratify=y)
    x_tr, x_va, y_tr, y_va = train_test_split(x_tv, y_tv, test_size=0.176470588,
                                              random_state=seed, stratify=y_tv)
    pre = ColumnTransformer([("c", OneHotEncoder(handle_unknown="ignore"), cat)],
                            remainder="passthrough", sparse_threshold=0)
    A, B = pre.fit_transform(x_tr), pre.transform(x_va)
    idx = [i for i, n in enumerate(pre.get_feature_names_out()) if n.startswith("remainder__")]
    sc = StandardScaler()
    A[:, idx] = sc.fit_transform(A[:, idx])
    B[:, idx] = sc.transform(B[:, idx])
    return HPOData(A.astype(float), y_tr.values.reshape(-1, 1).astype(float),
                   B.astype(float), y_va.values.reshape(-1, 1).astype(float))
