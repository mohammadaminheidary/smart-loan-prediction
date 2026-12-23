"""FastAPI entry point for the Smart Loan dashboard."""

import logging
import os
from contextlib import asynccontextmanager
from time import perf_counter

from anyio import CapacityLimiter, to_thread
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from threadpoolctl import threadpool_limits

from backend.schemas.prediction import ModelInfo, PredictionRequest, PredictionResponse


def prediction_error(status, code):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code}},
        headers={"Cache-Control": "no-store"},
    )


@asynccontextmanager
async def lifespan(app):
    # Accelerate is not controlled by threadpoolctl. Set its thread limit
    # before importing NumPy on macOS. Limit supported pools on all platforms.
    os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
    from backend.services.prediction import PredictionService

    with threadpool_limits(limits=1):
        start = perf_counter()
        app.state.predictions = PredictionService()
        app.state.prediction_workers = CapacityLimiter(2)
        logging.getLogger("uvicorn.error").info(
            "Loaded and warmed loan models in %.1f ms", (perf_counter() - start) * 1000,
        )
        yield


app = FastAPI(title="Smart Loan Prediction", lifespan=lifespan)
pages_origin = os.environ.get("SMART_LOAN_PAGES_ORIGIN")
if pages_origin:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[pages_origin],
        allow_methods=["POST"],
        allow_headers=["Content-Type"],
    )


@app.exception_handler(RequestValidationError)
async def validation_error(_request, _error):
    # Validation details can contain applicant values. Return only a code.
    return prediction_error(422, "invalid_request")


@app.get("/api/health")
async def health(request: Request, response: Response):
    ready = request.app.state.predictions.ready
    if not ready:
        response.status_code = 503
    return {"status": "ok" if ready else "degraded"}


@app.get("/api/models")
async def models(request: Request) -> list[ModelInfo]:
    return request.app.state.predictions.catalog()


@app.post("/api/predict", response_model=PredictionResponse)
async def predict(payload: PredictionRequest, request: Request, response: Response):
    from backend.services.prediction import MODEL_FILES, InvalidApplication, PredictionUnavailable

    model_ids = tuple(MODEL_FILES) if payload.model_id == "all" else (payload.model_id,)
    if any(model_id not in MODEL_FILES for model_id in model_ids):
        return prediction_error(404, "unknown_model")
    service = request.app.state.predictions
    if any(model_id not in service.models for model_id in model_ids):
        return prediction_error(503, "model_unavailable")
    try:
        result = await to_thread.run_sync(
            service.predict, payload.application, model_ids, limiter=request.app.state.prediction_workers,
        )
    except InvalidApplication:
        return prediction_error(422, "invalid_application")
    except PredictionUnavailable:
        return prediction_error(503, "model_unavailable")
    response.headers["Cache-Control"] = "no-store"
    return result
