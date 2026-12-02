from pydantic import BaseModel

### --------------------------------------------------###

class TokenData(BaseModel):
    username: str | None = None #sub = Subject
    role: str | None = None

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
