import random
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .db import Base, engine, Session, Vehicle, Config
from .scheduler import simulate

Base.metadata.create_all(engine)
app = FastAPI(title="GridMarshal API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

def db():
    with Session() as s: yield s

class VehicleIn(BaseModel):
    owner: str = Field(min_length=1, max_length=60)
    bay: str = "B-00"
    battery: float = Field(ge=0, le=100)
    target: float = Field(ge=1, le=100)
    capacity: float = Field(gt=0, le=120)
    max_kw: float = Field(gt=0, le=22)
    arrive: float = Field(ge=17, lt=24)
    depart: float = Field(ge=0, lt=24)

class ConfigIn(BaseModel):
    transformer_kva: float = Field(ge=100, le=1000)

def cfg(s):
    c = s.get(Config, 1)
    if not c: c = Config(id=1, transformer_kva=250); s.add(c); s.commit()
    return c

@app.get("/api/state")
def state(s=Depends(db)):
    return simulate(s.query(Vehicle).all(), cfg(s).transformer_kva)

@app.post("/api/vehicles")
def add(v: VehicleIn, s=Depends(db)):
    s.add(Vehicle(**v.model_dump())); s.commit(); return state(s)

@app.delete("/api/vehicles/{vid}")
def remove(vid: int, s=Depends(db)):
    s.query(Vehicle).filter(Vehicle.id == vid).delete(); s.commit(); return state(s)

@app.put("/api/config")
def set_cfg(c: ConfigIn, s=Depends(db)):
    cfg(s).transformer_kva = c.transformer_kva; s.commit(); return state(s)

@app.post("/api/seed")
def seed(n: int = 40, s=Depends(db)):
    """Load a demo apartment complex: n EVs arriving 18:00-20:00."""
    s.query(Vehicle).delete(); r = random.Random(7)
    names = ["Anil","Priya","Subrat","Sneha","Rashmi","Deepak","Smita","Biswajit","Lipsa","Manas","Ipsita","Prasant","Jyoti","Sanjay"]
    for k in range(n):
        cap, kw = r.choice([(30, 7.4), (40, 7.4), (45, 7.4), (26, 3.3), (30, 3.3)])
        b = r.randint(8, 55)
        s.add(Vehicle(owner=f"{r.choice(names)} {chr(65 + k % 26)}.", bay=f"B-{k + 1:02d}", battery=b,
                      target=r.choice([80, 80, 90, 100]), capacity=cap, max_kw=kw,
                      arrive=round(r.uniform(18, 20) * 4) / 4,
                      depart=r.choice([5.5, 6.5, 7, 7, 7.5, 8, 6]) if r.random() > .2 else r.choice([22.5, 23.5, 0.5, 1.5])))
    s.commit(); return state(s)
