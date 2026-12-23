from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.deps import require_user
from app.api.routes.auth import auth_router
from app.api.routes.auth import login_router as auth_login_router
from app.api.routes.health import router as health_router
from app.api.routes.plan import router as plan_router
from app.api.routes.photos import router as photos_router
from app.api.routes.recipes import router as recipes_router
from app.api.routes.tags import router as tags_router
from app.core.config import settings
from app.db.session import init_db
from app.middleware import SecurityHeadersMiddleware, unhandled_error


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


def create_app(docs: bool | None = None) -> FastAPI:
    """Build the app; the API documentation stays off unless switched on (task 5.2)."""
    use_docs = settings.api_docs if docs is None else docs
    app = FastAPI(
        lifespan=lifespan,
        docs_url="/docs" if use_docs else None,
        redoc_url="/redoc" if use_docs else None,
        openapi_url="/openapi.json" if use_docs else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    # Added after CORS, so it is the outer middleware of the app and also sees
    # the answers CORS builds (design D7).
    app.add_middleware(SecurityHeadersMiddleware, docs_enabled=use_docs)
    # The 500 of the outer server middleware never passes the middleware above,
    # so an unhandled error is answered from here instead (design D7).
    app.add_exception_handler(Exception, unhandled_error)

    # Everything except health and login sits behind one session dependency, so a
    # new route is protected without extra work (design D1).
    protected = APIRouter(dependencies=[Depends(require_user)])
    protected.include_router(auth_router)
    protected.include_router(recipes_router)
    protected.include_router(tags_router)
    protected.include_router(plan_router)
    protected.include_router(photos_router)

    app.include_router(health_router)
    app.include_router(auth_login_router)
    app.include_router(protected)

    # Mounted last and only if present, so API routes keep precedence and
    # `make backend` keeps working without a frontend build (see ADR-7).
    if settings.frontend_dist.is_dir():
        app.mount("/", StaticFiles(directory=settings.frontend_dist, html=True), name="frontend")

    return app


app = create_app()
