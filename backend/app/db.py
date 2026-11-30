import os
from sqlalchemy import create_engine, Integer, Float, String
from sqlalchemy.orm import sessionmaker, DeclarativeBase, Mapped, mapped_column

URL = os.getenv("DATABASE_URL", "sqlite:///./gridmarshal.db")
connect_args = {"check_same_thread": False} if URL.startswith("sqlite") else {}
engine = create_engine(URL, pool_pre_ping=True, connect_args=connect_args)
Session = sessionmaker(engine, expire_on_commit=False)

class Base(DeclarativeBase): pass

class Vehicle(Base):
    __tablename__ = "vehicles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner: Mapped[str] = mapped_column(String(60))
    bay: Mapped[str] = mapped_column(String(12))
    battery: Mapped[float] = mapped_column(Float)      # % on arrival
    target: Mapped[float] = mapped_column(Float)       # % wanted
    capacity: Mapped[float] = mapped_column(Float)     # kWh
    max_kw: Mapped[float] = mapped_column(Float)       # charger rating
    arrive: Mapped[float] = mapped_column(Float)       # hour of day, e.g. 18.5
    depart: Mapped[float] = mapped_column(Float)       # hour of day, e.g. 7.0 (next morning)

class Config(Base):
    __tablename__ = "config"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    transformer_kva: Mapped[float] = mapped_column(Float, default=250)
