import pytest

from app.models import Recipe, Tag

pytestmark = pytest.mark.anyio


async def test_tags_are_sorted_by_use(client, db_session):
    main = Tag(name="main")
    pasta = Tag(name="Pasta")
    fish = Tag(name="fish")
    db_session.add_all(
        [
            Recipe(nr=1, name="A", tags=[main]),
            Recipe(nr=2, name="B", tags=[main]),
            Recipe(nr=3, name="C", tags=[main, pasta]),
            Recipe(nr=4, name="D", tags=[main, pasta, fish]),
            Recipe(nr=5, name="E", tags=[fish]),
        ]
    )
    await db_session.commit()

    response = client.get("/api/tags")

    assert response.status_code == 200
    assert response.json() == [
        {"name": "main", "recipes": 4},
        {"name": "fish", "recipes": 2},
        {"name": "Pasta", "recipes": 2},
    ]


async def test_no_tags(client):
    response = client.get("/api/tags")

    assert response.status_code == 200
    assert response.json() == []