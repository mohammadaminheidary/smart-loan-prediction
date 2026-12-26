"""Repeatable local benchmark of the saved models and the HTTP service."""

import argparse
import asyncio
import json
import math
import os
import socket
import subprocess
import sys
from pathlib import Path
from statistics import median
from time import perf_counter, sleep

import httpx
import uvicorn


FIXTURE = Path(__file__).parent / "fixtures/loan_application.json"
APPLICATION = json.loads(FIXTURE.read_text())


def summary(samples):
    ordered = sorted(samples)
    return {
        "n": len(samples),
        "median_ms": round(median(samples), 4),
        "p95_ms": round(ordered[math.ceil(0.95 * len(samples)) - 1], 4),
    }


def timed(fn, count, warmup=30):
    for _ in range(warmup):
        fn()
    result = []
    for _ in range(count):
        start = perf_counter()
        fn()
        result.append((perf_counter() - start) * 1000)
    return summary(result)


def local_timings():
    os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
    from threadpoolctl import threadpool_limits

    from backend.schemas.prediction import Application
    from backend.services.prediction import PredictionService, model_inputs

    with threadpool_limits(limits=1):
        service = PredictionService()
        application = Application(**APPLICATION)
        values = model_inputs(application)
        encoded = service.preprocessing.transform(values)
        for name, fn, count, warmup in (
            ("startup_load_and_warm", PredictionService, 15, 1),
            ("preprocess_reference",
             lambda: service.preprocessing.transform_reference(model_inputs(application)), 1000, 30),
            ("preprocess_optimized", lambda: service.preprocessing.transform(model_inputs(application)), 1000, 30),
            ("infer_all", lambda: service.infer(encoded, tuple(service.models)), 3000, 30),
        ):
            print(json.dumps({"metric": name, **timed(fn, count, warmup)}), flush=True)
        for model_id in service.models:
            latency = timed(lambda: service.infer(encoded, (model_id,)), 3000)
            print(json.dumps({"metric": "infer_single", "model_id": model_id, **latency}), flush=True)


async def http_timings(url, implementation):
    async with httpx.AsyncClient(base_url=url, timeout=10, trust_env=False) as client:
        for model_id in ("baseline", "all"):
            payload = {"model_id": model_id, "application": APPLICATION}

            async def send():
                start = perf_counter()
                response = await client.post("/api/predict", json=payload)
                elapsed = (perf_counter() - start) * 1000
                response.raise_for_status()
                assert len(response.json()["predictions"]) == (3 if model_id == "all" else 1)
                return elapsed

            async def worker(count):
                return [await send() for _ in range(count)]

            for concurrency, count in ((1, 300), (8, 1200)):
                await asyncio.gather(*(worker(10) for _ in range(concurrency)))
                start = perf_counter()
                samples = await asyncio.gather(*(worker(count // concurrency) for _ in range(concurrency)))
                throughput = count / (perf_counter() - start)
                print(json.dumps({
                    "metric": "http", "implementation": implementation,
                    "model_id": model_id, "concurrency": concurrency,
                    **summary([elapsed for batch in samples for elapsed in batch]),
                    "requests_per_second": round(throughput, 1),
                }), flush=True)


def serve(port, reference):
    if reference:
        os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
        from backend.services.prediction import Preprocessing

        Preprocessing.transform = Preprocessing.transform_reference
    from backend.main import app

    uvicorn.run(app, host="127.0.0.1", port=port, access_log=False, log_level="warning")


def wait_for_server(server, url):
    deadline = perf_counter() + 10
    with httpx.Client(timeout=0.5, trust_env=False) as client:
        while perf_counter() < deadline and server.poll() is None:
            try:
                if client.get(f"{url}/api/health").is_success:
                    return
            except httpx.TransportError:
                sleep(0.025)
    raise RuntimeError("Benchmark server did not become ready")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve-reference", type=int, help="Run the reference API on this local port")
    parser.add_argument("--serve-optimized", type=int, help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.serve_reference or args.serve_optimized:
        serve(args.serve_reference or args.serve_optimized, bool(args.serve_reference))
        return

    local_timings()
    for implementation in ("reference", "optimized"):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        command = [sys.executable, "-m", "tests.benchmark_prediction", f"--serve-{implementation}", str(port)]
        server = subprocess.Popen(command)
        try:
            url = f"http://127.0.0.1:{port}"
            wait_for_server(server, url)
            asyncio.run(http_timings(url, implementation))
        finally:
            server.terminate()
            server.wait(timeout=5)


if __name__ == "__main__":
    main()
