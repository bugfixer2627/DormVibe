from __future__ import annotations

from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import TypeAdapter, ValidationError
from sqlalchemy.orm import Session

from app.contexts.catalog.infrastructure.repository import ProductRepository
from app.contexts.projects.domain.project import Project
from app.contexts.projects.infrastructure.repository import ProjectRepository
from app.contexts.projects.interfaces.dto import (
    EditsRequest,
    ProjectCreate,
    ProjectList,
    ProjectOut,
    RecomposeRequest,
    RecomposeResponse,
    SceneUpdate,
)
from app.contexts.scene.application.composer import compose
from app.contexts.scene.application.edit_reducer import (
    SceneOpError,
    apply_all,
    validate_replacement,
)
from app.contexts.scene.domain.scene_graph import EditOp, Room, Scene
from app.contexts.style_profile.infrastructure.repository import StyleProfileRepository
from app.core.deps import CurrentUser, DbSession


class ProjectRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError as error:
                # JSON validation errors can contain NaN or Infinity from the input.
                return JSONResponse(
                    status_code=422,
                    content={"detail": [
                        {key: issue[key] for key in ("type", "loc", "msg")}
                        for issue in error.errors()
                    ]},
                )

        return handle


router = APIRouter(prefix="/projects", tags=["projects"], route_class=ProjectRoute)

_edit_op_adapter: TypeAdapter[EditOp] = TypeAdapter(EditOp)


def _default_scene(width: float, depth: float, height: float) -> dict[str, Any]:
    scene = Scene(
        room=Room(width_m=width, depth_m=depth, height_m=height),
        items=[],
    )
    return scene.model_dump(by_alias=True, mode="json")


@router.get("", response_model=ProjectList)
def list_projects(user: CurrentUser, db: DbSession) -> ProjectList:
    items = ProjectRepository(db).list_for_owner(user.id)
    return ProjectList(
        items=[ProjectOut.model_validate(p, from_attributes=True) for p in items]
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(body: ProjectCreate, user: CurrentUser, db: DbSession) -> ProjectOut:
    project = ProjectRepository(db).create(
        owner_id=user.id,
        name=body.name,
        room_width_m=body.room_width_m,
        room_depth_m=body.room_depth_m,
        room_height_m=body.room_height_m,
        scene=_default_scene(body.room_width_m, body.room_depth_m, body.room_height_m),
    )
    return ProjectOut.model_validate(project, from_attributes=True)


def _load_owned(project_id: str, user_id: str, db: Session) -> Project:
    p = ProjectRepository(db).get(project_id)
    if p is None:
        raise HTTPException(status_code=404, detail="Project not found")
    if p.owner_id != user_id:
        raise HTTPException(status_code=403, detail="Forbidden")
    return p


def _conflict(expected: int, actual: int) -> HTTPException:
    return HTTPException(status_code=409, detail={
        "code": "SCENE_VERSION_CONFLICT", "expected": expected, "actual": actual,
    })


def _working_scene(project: Project, expected: int) -> Scene:
    scene = Scene.model_validate(project.scene)
    if scene.version != expected:
        raise _conflict(expected, scene.version)
    return scene.model_copy(update={"room": Room(
        width_m=project.room_width_m, depth_m=project.room_depth_m, height_m=project.room_height_m,
    )})


def _persist(db: Session, project_id: str, expected: int, candidate: Scene) -> ProjectOut:
    repo = ProjectRepository(db)
    saved = repo.compare_and_set_scene(
        project_id, expected, candidate.model_dump(by_alias=True, mode="json"),
    )
    if saved is None:
        latest = repo.get(project_id)
        if latest is None:
            raise HTTPException(status_code=404, detail="Project not found")
        raise _conflict(expected, Scene.model_validate(latest.scene).version)
    return ProjectOut.model_validate(saved, from_attributes=True)


def _invalid_edit(error: SceneOpError) -> HTTPException:
    return HTTPException(status_code=400, detail={
        "code": type(error).__name__, "message": str(error),
    })


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, user: CurrentUser, db: DbSession) -> ProjectOut:
    p = _load_owned(project_id, user.id, db)
    return ProjectOut.model_validate(p, from_attributes=True)


@router.put("/{project_id}/scene", response_model=ProjectOut)
def update_scene(
    project_id: str, body: SceneUpdate, user: CurrentUser, db: DbSession
) -> ProjectOut:
    p = _load_owned(project_id, user.id, db)
    current = _working_scene(p, body.expected_version)
    if body.scene.room != current.room or body.scene.schema_version != current.schema_version:
        raise HTTPException(status_code=400, detail="Project room and schema must match")
    try:
        validate_replacement(current, body.scene, ProductRepository(db).get)
    except SceneOpError as error:
        raise _invalid_edit(error) from None
    return _persist(db, project_id, body.expected_version, body.scene)


@router.post("/{project_id}/scene/edits", response_model=ProjectOut)
def apply_edits(
    project_id: str, body: EditsRequest, user: CurrentUser, db: DbSession
) -> ProjectOut:
    p = _load_owned(project_id, user.id, db)
    scene = _working_scene(p, body.expected_version)

    try:
        ops = [_edit_op_adapter.validate_python(o) for o in body.ops]
    except ValidationError as e:
        raise HTTPException(
            status_code=422, detail=e.errors(include_input=False, include_context=False),
        ) from None

    try:
        new_scene = apply_all(scene, ops, ProductRepository(db).get)
    except SceneOpError as e:
        raise _invalid_edit(e) from None
    return _persist(db, project_id, body.expected_version, new_scene)


@router.post("/{project_id}/scene/recompose", response_model=RecomposeResponse)
def recompose_scene(
    project_id: str, body: RecomposeRequest, user: CurrentUser, db: DbSession
) -> RecomposeResponse:
    p = _load_owned(project_id, user.id, db)
    current = _working_scene(p, body.expected_version)
    profile_embedding: list[float] | None = None
    if body.profile_id:
        profile = StyleProfileRepository(db).get(body.profile_id)
        if profile is None:
            raise HTTPException(status_code=404, detail="Profile not found")
        if profile.owner_id != user.id:
            raise HTTPException(status_code=403, detail="Forbidden")
        profile_embedding = profile.embedding

    locked = [it for it in current.items if it.locked]
    if locked and not body.preserve_locked:
        raise HTTPException(status_code=400, detail="Unlock furniture before replacing it")
    proposed = compose(
        db=db,
        room=current.room,
        style=body.style,
        profile_embedding=profile_embedding,
        locked_items=locked,
    )

    return RecomposeResponse(
        project=_persist(db, project_id, body.expected_version, proposed.scene),
        warnings=proposed.warnings,
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, user: CurrentUser, db: DbSession) -> None:
    _load_owned(project_id, user.id, db)
    ProjectRepository(db).delete(project_id)
