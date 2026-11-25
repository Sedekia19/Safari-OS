"""Versioned initial schema migration (portable SQLAlchemy DDL)."""
from sqlalchemy import Table,Column,Integer,String,MetaData,select,text
from .db import engine,Base,now
from . import models


def migrate(target=engine):
    meta=MetaData()
    versions=Table('schema_versions',meta,Column('version',Integer,primary_key=True),Column('applied_at',String(40),nullable=False))
    meta.create_all(target)
    with target.begin() as connection:
        version=connection.scalar(select(versions.c.version).where(versions.c.version==1))
        if version is None:
            Base.metadata.create_all(connection)
            connection.execute(versions.insert().values(version=1,applied_at=now()))
        if target.dialect.name=='postgresql' and connection.scalar(select(versions.c.version).where(versions.c.version==2)) is None:
            # Backend uses the owner/service connection. Browser anon/authenticated
            # clients get no direct table access; all authorization stays in FastAPI.
            for table in Base.metadata.sorted_tables:
                connection.execute(text('ALTER TABLE "'+table.name+'" ENABLE ROW LEVEL SECURITY'))
                connection.execute(text('REVOKE ALL ON TABLE "'+table.name+'" FROM PUBLIC'))
            connection.execute(versions.insert().values(version=2,applied_at=now()))
        if target.dialect.name=='postgresql' and connection.scalar(select(versions.c.version).where(versions.c.version==3)) is None:
            for table in Base.metadata.sorted_tables:
                for column in table.columns:
                    if column.name.endswith('_minor'):
                        connection.execute(text('ALTER TABLE "'+table.name+'" ALTER COLUMN "'+column.name+'" TYPE BIGINT'))
            connection.execute(versions.insert().values(version=3,applied_at=now()))


if __name__=='__main__':
    migrate();print('Applied migration 001: SAFARI OS domain schema')
