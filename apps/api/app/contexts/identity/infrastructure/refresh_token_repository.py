from __future__ import annotations

from datetime import datetime
from typing import Literal

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.contexts.identity.domain.refresh_token import RefreshTokenRecord
from app.contexts.identity.infrastructure.models import RefreshTokenModel
from app.db.base import utcnow


def _to_domain(m: RefreshTokenModel) -> RefreshTokenRecord:
    return RefreshTokenRecord(
        jti=m.jti,
        user_id=m.user_id,
        expires_at=m.expires_at,
        revoked_at=m.revoked_at,
    )


class RefreshTokenRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add(self, *, jti: str, user_id: str, expires_at: datetime) -> None:
        self._stage(jti=jti, user_id=user_id, expires_at=expires_at)
        self.db.commit()

    def _stage(self, *, jti: str, user_id: str, expires_at: datetime) -> None:
        self.db.add(
            RefreshTokenModel(jti=jti, user_id=user_id, expires_at=expires_at)
        )

    def get(self, jti: str) -> RefreshTokenRecord | None:
        m = self.db.get(RefreshTokenModel, jti)
        return _to_domain(m) if m else None

    def rotate(
        self, *, jti: str, user_id: str, successor_jti: str, successor_expires_at: datetime
    ) -> Literal["rotated", "replayed", "invalid"]:
        """Consume a current token and record its successor in one transaction."""
        now = utcnow()
        try:
            consumed = self.db.scalar(
                update(RefreshTokenModel)
                .where(
                    RefreshTokenModel.jti == jti,
                    RefreshTokenModel.user_id == user_id,
                    RefreshTokenModel.revoked_at.is_(None),
                    RefreshTokenModel.expires_at > now,
                )
                .values(revoked_at=now)
                .returning(RefreshTokenModel.jti)
            )
            if consumed is not None:
                self._stage(jti=successor_jti, user_id=user_id, expires_at=successor_expires_at)
                self.db.commit()
                return "rotated"

            replayed = self.db.scalar(select(RefreshTokenModel.jti).where(
                RefreshTokenModel.jti == jti,
                RefreshTokenModel.user_id == user_id,
                RefreshTokenModel.revoked_at.is_not(None),
                RefreshTokenModel.expires_at > now,
            ))
            if replayed is not None:
                self.db.execute(
                    update(RefreshTokenModel)
                    .where(
                        RefreshTokenModel.user_id == user_id,
                        RefreshTokenModel.revoked_at.is_(None),
                    )
                    .values(revoked_at=now)
                )
                self.db.commit()
                return "replayed"
            self.db.rollback()
            return "invalid"
        except Exception:
            self.db.rollback()
            raise

    def revoke(self, jti: str, user_id: str) -> None:
        """Idempotently mark a single owned token revoked."""
        self.db.execute(
            update(RefreshTokenModel)
            .where(
                RefreshTokenModel.jti == jti,
                RefreshTokenModel.user_id == user_id,
                RefreshTokenModel.revoked_at.is_(None),
            )
            .values(revoked_at=utcnow())
        )
        self.db.commit()
