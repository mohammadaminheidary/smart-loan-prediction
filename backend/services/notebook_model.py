"""Inference implementation for the two trusted notebook Joblib artifacts."""

import sys

import joblib
import numpy as np


def relu(z):
    return np.maximum(0, z)


def relu_derivative(z):
    return (z > 0).astype(float)


def leaky_relu(z):
    return np.where(z > 0, z, 0.01 * z)


def leaky_relu_derivative(z):
    return np.where(z > 0, 1, 0.01)


class NeuralNetwork:
    def __setstate__(self, state):
        # The baseline pickle also contains cached training activations. Only
        # retain the parameters used by the notebook's inference calculation.
        self.activation = state["activation"]
        for name in ("W1", "b1", "W2", "b2", "W3", "b3"):
            weights = state[name]
            weights.setflags(write=False)
            setattr(self, name, weights)

    def predict_proba(self, x):
        # The notebook stores intermediate activations on the network.
        # Request-local intermediates make shared inference thread-safe.
        a1 = self.activation(np.dot(x, self.W1) + self.b1)
        a2 = self.activation(np.dot(a1, self.W2) + self.b2)
        z3 = np.dot(a2, self.W3) + self.b3
        return 1 / (1 + np.exp(-np.clip(z3, -500, 500)))


def load_notebook_bundles(paths):
    """Resolve the notebook's __main__ symbols only while loading at startup."""
    names = ("NeuralNetwork", "relu", "relu_derivative", "leaky_relu", "leaky_relu_derivative")
    main = vars(sys.modules["__main__"])
    saved = {name: main[name] for name in names if name in main}
    main.update({name: globals()[name] for name in names})
    try:
        return {model_id: joblib.load(path) for model_id, path in paths.items()}
    finally:
        for name in names:
            del main[name]
        main.update(saved)
