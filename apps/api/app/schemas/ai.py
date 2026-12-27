import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ReportType = Literal["general", "analysis", "optimisation", "walk_forward", "parameter_stability"]


class AIMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=7000)

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be blank.")
        return value


class AIExplainIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_type: ReportType = "general"
    report_context: dict[str, Any] | None = None
    messages: list[AIMessage] = Field(min_length=1, max_length=6)

    @field_validator("report_context")
    @classmethod
    def validate_report_context(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is None:
            return None

        nodes = 0

        def check_shape(item: Any, depth: int = 0) -> None:
            nonlocal nodes
            nodes += 1
            if nodes > 2000 or depth > 8:
                raise ValueError("Report context is too complex.")
            if isinstance(item, dict):
                for child in item.values():
                    check_shape(child, depth + 1)
            elif isinstance(item, list):
                for child in item:
                    check_shape(child, depth + 1)

        check_shape(value)
        try:
            size = len(json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8"))
        except (TypeError, ValueError, OverflowError) as exc:
            raise ValueError("Report context must contain valid JSON values.") from exc
        if size > 20_000:
            raise ValueError("Report context must be 20 KB or smaller.")
        return value

    @model_validator(mode="after")
    def validate_conversation(self) -> "AIExplainIn":
        if self.messages[-1].role != "user":
            raise ValueError("The last conversation message must be from the user.")
        if sum(len(message.content) for message in self.messages) > 15_000:
            raise ValueError("Conversation history is too long.")
        if any(message.role == "user" and len(message.content) > 2_000 for message in self.messages):
            raise ValueError("User messages must be 2,000 characters or fewer.")
        return self


class AIFinding(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=100)
    detail: str = Field(min_length=1, max_length=600)
    evidence_fields: list[str] = Field(default_factory=list, max_length=12)


class AIExplainOut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    explanation: str = Field(min_length=1, max_length=1500)
    findings: list[AIFinding] = Field(default_factory=list, max_length=5)
    caveats: list[str] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def bound_response_size(self) -> "AIExplainOut":
        if len(self.model_dump_json()) > 7_000:
            raise ValueError("AI explanation is too large.")
        return self


class AIExplainResponse(BaseModel):
    report_type: ReportType
    response: AIExplainOut
