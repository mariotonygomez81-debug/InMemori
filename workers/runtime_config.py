"""Strict parsing helpers for InMemori worker runtime environment variables."""
from __future__ import annotations

import os


def positive_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    try:
        value = default if raw is None or not raw.strip() else int(raw)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive integer") from error
    if value < 1:
        raise ValueError(f"{name} must be a positive integer")
    return value


def non_negative_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    try:
        value = default if raw is None or not raw.strip() else int(raw)
    except ValueError as error:
        raise ValueError(f"{name} must be a non-negative integer") from error
    if value < 0:
        raise ValueError(f"{name} must be a non-negative integer")
    return value


def positive_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    try:
        value = default if raw is None or not raw.strip() else float(raw)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive number") from error
    if value <= 0:
        raise ValueError(f"{name} must be a positive number")
    return value



def non_negative_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    try:
        value = default if raw is None or not raw.strip() else float(raw)
    except ValueError as error:
        raise ValueError(f"{name} must be a non-negative number") from error
    if value < 0:
        raise ValueError(f"{name} must be a non-negative number")
    return value

def tcp_port(name: str, default: int) -> int:
    value = positive_int(name, default)
    if value > 65535:
        raise ValueError(f"{name} must be between 1 and 65535")
    return value
