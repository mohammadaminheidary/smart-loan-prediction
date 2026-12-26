from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator


Occupation = Literal["Employed", "Self-Employed", "Student"]
Product = Literal["Credit Card", "Line of Credit", "Personal Loan"]
Intent = Literal["Business", "Debt Consolidation", "Education", "Home Improvement", "Medical", "Personal"]
NonNegative = Annotated[FiniteFloat, Field(ge=0)]
Positive = Annotated[FiniteFloat, Field(gt=0)]


class Application(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    age: Annotated[int, Field(ge=18)]
    occupation_status: Occupation
    years_employed: NonNegative
    annual_income: Positive
    credit_score: Annotated[int, Field(ge=300, le=850)]
    credit_history_years: NonNegative
    savings_assets: NonNegative
    current_debt: NonNegative
    defaults_on_file: Annotated[int, Field(ge=0, le=1)]
    delinquencies_last_2yrs: Annotated[int, Field(ge=0)]
    derogatory_marks: Annotated[int, Field(ge=0)]
    product_type: Product
    loan_intent: Intent
    loan_amount: Positive
    interest_rate: NonNegative
    debt_to_income_ratio: NonNegative | None = None
    loan_to_income_ratio: NonNegative | None = None
    payment_to_income_ratio: NonNegative | None = None

    @model_validator(mode="after")
    def validate_employment(self):
        if self.years_employed > self.age:
            raise ValueError("Years employed cannot exceed age")
        return self


class PredictionRequest(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    model_id: Annotated[str, Field(min_length=1, max_length=32)] = "baseline"
    application: Application


class ModelInfo(BaseModel):
    model_id: str
    threshold: float
    available: bool


class Prediction(BaseModel):
    model_id: str
    approval_probability: float
    predicted_class: Literal[0, 1]
    threshold: float


class RangeWarning(BaseModel):
    field: str
    minimum: float
    maximum: float


class PredictionResponse(BaseModel):
    predictions: list[Prediction]
    warnings: list[RangeWarning]
