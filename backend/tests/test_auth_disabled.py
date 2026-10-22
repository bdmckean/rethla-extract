import pytest

from app.auth import assert_auth_disabled_is_safe


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    for k in ("AUTH_DISABLED", "AUTH_COOKIE_SECURE", "APP_ENV", "ENVIRONMENT"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./data/app.db")


def test_noop_when_auth_enabled(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    assert_auth_disabled_is_safe()


def test_allows_local(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "1")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@localhost:5432/db")
    assert_auth_disabled_is_safe()


@pytest.mark.parametrize(
    "key,val",
    [("AUTH_COOKIE_SECURE", "1"), ("APP_ENV", "production"), ("ENVIRONMENT", "staging")],
)
def test_refuses_deployed_signals(monkeypatch, key, val):
    monkeypatch.setenv("AUTH_DISABLED", "1")
    monkeypatch.setenv(key, val)
    with pytest.raises(RuntimeError):
        assert_auth_disabled_is_safe()


def test_refuses_remote_db(monkeypatch):
    monkeypatch.setenv("AUTH_DISABLED", "1")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@db.example.com:5432/db")
    with pytest.raises(RuntimeError):
        assert_auth_disabled_is_safe()
