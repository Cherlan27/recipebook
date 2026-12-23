"""add recipe name_key

Revision ID: 425451216f53
Revises: cb26ca69d256
Create Date: 2026-12-23 08:52:51.280569
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.models.normalize import search_key


revision: str = '425451216f53'
down_revision: Union[str, None] = 'cb26ca69d256'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Adds the column nullable, fills it from the name in Python (the normalization is
    # Unicode logic, not expressible in SQL), then sets it not null (design D4, ADR-12).
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.add_column(sa.Column('name_key', sa.Text(), nullable=True))

    connection = op.get_bind()
    for recipe_id, name in connection.execute(sa.text("SELECT id, name FROM recipes")):
        connection.execute(
            sa.text("UPDATE recipes SET name_key = :name_key WHERE id = :id"),
            {"name_key": search_key(name), "id": recipe_id},
        )

    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.alter_column('name_key', existing_type=sa.Text(), nullable=False)


def downgrade() -> None:
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.drop_column('name_key')