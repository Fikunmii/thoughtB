"""
later.py: words for later. Messages the user writes to one person and keeps.

They are private to the user. Nothing sends them, and no AI reads or writes them:
they are not entries or profile lines, so search, suggestions and drafts never see them.
"""
import uuid

from fastapi import Depends, HTTPException
from pydantic import BaseModel

MAX_CHARS = 5000


class MessageIn(BaseModel):
    text: str


def register_later_routes(app, driver):
    from auth import get_current_user

    def cleaned(text: str) -> str:
        text = text.strip()
        if not text or len(text) > MAX_CHARS:
            raise HTTPException(status_code=422, detail=f"Write between 1 and {MAX_CHARS} characters")
        return text

    def one(session, query, **params):
        row = session.run(query, **params).single()
        if not row:
            raise HTTPException(status_code=404, detail="Not found")
        return row

    @app.get("/people/{person_id}/later", tags=["people"])
    def messages(person_id: str, user: dict = Depends(get_current_user)):
        with driver.session() as s:
            rows = s.run("""
                MATCH (m:LaterMessage {user_id: $uid})-[:FOR]->(:Person {id: $pid, user_id: $uid})
                RETURN m.id AS id, m.text AS text, toString(m.updated_at) AS updated_at
                ORDER BY m.created_at DESC
            """, uid=user["user_id"], pid=person_id).data()
        return {"messages": rows}

    @app.post("/people/{person_id}/later", tags=["people"])
    def create(person_id: str, req: MessageIn, user: dict = Depends(get_current_user)):
        text = cleaned(req.text)
        with driver.session() as s:
            row = one(s, """
                MATCH (p:Person {id: $pid, user_id: $uid})
                CREATE (m:LaterMessage {id: $id, user_id: $uid, text: $text,
                                        created_at: datetime(), updated_at: datetime()})-[:FOR]->(p)
                RETURN m.id AS id
            """, pid=person_id, uid=user["user_id"], id=str(uuid.uuid4()), text=text)
        return {"id": row["id"]}

    @app.put("/people/{person_id}/later/{message_id}", tags=["people"])
    def update(person_id: str, message_id: str, req: MessageIn, user: dict = Depends(get_current_user)):
        text = cleaned(req.text)
        with driver.session() as s:
            one(s, """
                MATCH (m:LaterMessage {id: $id, user_id: $uid})-[:FOR]->(:Person {id: $pid, user_id: $uid})
                SET m.text = $text, m.updated_at = datetime()
                RETURN m.id AS id
            """, id=message_id, pid=person_id, uid=user["user_id"], text=text)
        return {"status": "updated"}

    @app.delete("/people/{person_id}/later/{message_id}", tags=["people"])
    def delete(person_id: str, message_id: str, user: dict = Depends(get_current_user)):
        with driver.session() as s:
            one(s, """
                MATCH (m:LaterMessage {id: $id, user_id: $uid})-[:FOR]->(:Person {id: $pid, user_id: $uid})
                WITH m, m.id AS id DETACH DELETE m RETURN id
            """, id=message_id, pid=person_id, uid=user["user_id"])
        return {"status": "deleted"}
