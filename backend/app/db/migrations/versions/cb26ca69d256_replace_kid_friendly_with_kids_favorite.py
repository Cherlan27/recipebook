"""replace kid_friendly with kids_favorite

Revision ID: cb26ca69d256
Revises: aee96801fd95
Create Date: 2026-11-18 21:41:27.044767
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'cb26ca69d256'
down_revision: Union[str, None] = 'aee96801fd95'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # The old values are not converted: there are no real recipes yet (#19), so the new column starts empty.
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.drop_constraint(op.f('ck_recipes_kid_friendly'), type_='check')
        batch_op.drop_column('kid_friendly')
        batch_op.add_column(sa.Column('kids_favorite', sa.Integer(), nullable=True))
        batch_op.create_check_constraint(op.f('ck_recipes_kids_favorite_range'), 'kids_favorite BETWEEN 0 AND 10')


def downgrade() -> None:
    # Restores an empty column: the ratings cannot be mapped back to the three old values.
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.drop_constraint(op.f('ck_recipes_kids_favorite_range'), type_='check')
        batch_op.drop_column('kids_favorite')
        batch_op.add_column(sa.Column('kid_friendly', sa.Enum('yes', 'with_adjustments', 'no', name='kid_friendly', native_enum=False, create_constraint=True), nullable=True))
        batch_op.create_check_constraint(op.f('ck_recipes_kid_friendly'), "kid_friendly IN ('yes', 'with_adjustments', 'no')")
