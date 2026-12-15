"""Unit tests for src/tuning.py. Run from the repo root:  pytest tests -q"""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from tuning import (HPOData, MLP, evaluate_config, fit, gradient_check,  # noqa: E402
                    grid_search, load_predictor, paired_comparison, save_weights)


@pytest.fixture(scope="module")
def data():
    rng = np.random.default_rng(0)
    X = rng.standard_normal((600, 6))
    y = ((X[:, 0] + 0.5 * X[:, 1] + 0.3 * rng.standard_normal(600)) > 0).astype(float).reshape(-1, 1)
    return HPOData(X[:400], y[:400], X[400:], y[400:])


@pytest.mark.parametrize("activation", ["relu", "leaky_relu", "tanh"])
def test_backprop_matches_numerical_gradient(activation, data):
    net = MLP(6, 8, 4, activation, seed=1)
    assert gradient_check(net, data.X_train[:32], data.y_train[:32]) < 1e-5


def test_training_is_deterministic_for_same_seed(data):
    a = fit(data, seed=3, max_epochs=8, lr=0.1)
    b = fit(data, seed=3, max_epochs=8, lr=0.1)
    assert a["val_loss"] == b["val_loss"]


def test_training_learns_something(data):
    r = fit(data, seed=0, max_epochs=30, lr=0.1)
    assert r["val_acc"] > 0.8


def test_early_stopping_restores_best_epoch(data):
    r = fit(data, seed=0, max_epochs=60, patience=3, lr=0.5)
    assert r["val_loss"] == pytest.approx(min(r["history"]["val_loss"]))
    assert len(r["history"]["val_loss"]) <= 60


def test_absurd_learning_rate_is_never_selected(data):
    # The clipped sigmoid keeps the loss finite, so a huge lr does not return None,
    # but it must produce a clearly worse model than a sensible lr.
    bad = fit(data, lr=1e9, max_epochs=3, seed=0)
    good = fit(data, lr=0.1, max_epochs=20, seed=0)
    assert bad is None or bad["val_loss"] > 5 * good["val_loss"]


def test_invalid_inputs_raise(data):
    with pytest.raises(ValueError):
        fit(data, lr=-1)
    with pytest.raises(ValueError):
        MLP(6, 4, 4, activation="swish")
    with pytest.raises(ValueError):
        HPOData(data.X_train, data.y_train.ravel(), data.X_val, data.y_val)


def test_grid_search_uses_cache(data, tmp_path):
    cache = tmp_path / "g.csv"
    grid = {"lr": [0.05, 0.2], "hidden": [(4, 2), (8, 4)]}
    first = grid_search(data, grid, seeds=(0,), fixed=dict(max_epochs=4), cache_path=str(cache), verbose=False)
    assert len(first) == 4 and {"hidden1", "hidden2"} <= set(first.columns)
    mtime = cache.stat().st_mtime_ns
    second = grid_search(data, grid, seeds=(0,), fixed=dict(max_epochs=4), cache_path=str(cache), verbose=False)
    assert len(second) == 4 and cache.stat().st_mtime_ns == mtime   # nothing recomputed


def test_paired_comparison_detects_clear_improvement():
    r = paired_comparison([0.20, 0.21, 0.19, 0.20, 0.22], [0.18, 0.19, 0.17, 0.18, 0.20])
    assert r["mean_improvement"] > 0 and r["p_value"] < 0.01 and r["ci_low"] > 0


def test_saved_weights_reproduce_predictions(data, tmp_path):
    r = fit(data, seed=0, max_epochs=5, keep_model=True)
    path = tmp_path / "w.npz"
    save_weights(r["model"], str(path))
    pred = load_predictor(str(path))
    np.testing.assert_allclose(pred.predict_proba(data.X_val), r["model"].predict_proba(data.X_val))
