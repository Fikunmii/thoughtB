"""
testers.py: people who know the user pick which of two answers is really theirs.

A tester has no account and sees only the question and answers A and B. The link's token
is 256 random bits; only its hash is stored, and it travels in request bodies, never in a
URL the server sees, so it stays out of access logs.
"""
import hashlib
import json
import secrets
import time
import uuid
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

EXPIRY_SECONDS = 14 * 24 * 3600
LIMIT, WINDOW = 30, 600      # requests per address and per link
_hits = defaultdict(deque)   # in memory: assumes one API instance


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def allow(key: str, now: float | None = None) -> bool:
    now = time.time() if now is None else now
    if len(_hits) > 5000:
        for stale in [k for k, q in _hits.items() if not q or q[-1] <= now - WINDOW]:
            del _hits[stale]
    q = _hits[key]
    while q and q[0] <= now - WINDOW:
        q.popleft()
    if len(q) >= LIMIT:
        return False
    q.append(now)
    return True


def assign(pair_ids: list, rand=secrets.randbelow) -> list:
    """Decide once, on the server, which side holds the real answer."""
    ids = list(pair_ids)
    for i in range(len(ids) - 1, 0, -1):
        j = rand(i + 1)
        ids[i], ids[j] = ids[j], ids[i]
    return [{"pair_id": pid, "real": "AB"[rand(2)]} for pid in ids]


def state(invite: dict, now: float | None = None) -> str:
    now = time.time() if now is None else now
    if invite.get("revoked"):
        return "revoked"
    if invite["expires_at"] <= now:
        return "expired"
    return "open"


def public_item(n: int, item: dict, pair: dict) -> dict:
    """Everything a tester is given. Answers are passed through untouched."""
    real, draft = pair["real_answer"], pair["draft"]
    a, b = (real, draft) if item["real"] == "A" else (draft, real)
    return {"n": n, "question": pair["question"], "a": a, "b": b}


class Share(BaseModel):
    approved: bool


class InviteRequest(BaseModel):
    pair_ids: list[str] = Field(min_length=1, max_length=50)


class TokenBody(BaseModel):
    token: str = Field(min_length=20, max_length=100)


class Pick(BaseModel):
    n: int
    pick: str = Field(pattern="^[AB]$")
    neither: bool = False


class Submission(TokenBody):
    first_name: str = Field(default="", max_length=40)
    picks: list[Pick] = Field(min_length=1, max_length=50)


def _open_invite(runner, token: str) -> dict:
    row = runner.run("MATCH (i:TesterInvite {token_hash: $hash}) RETURN properties(i) AS p",
                     hash=hash_token(token)).single()   # the token itself names the owner
    if not row:
        raise HTTPException(status_code=404, detail="This link doesn't work.")
    invite = row["p"]
    if state(invite) != "open":
        raise HTTPException(status_code=410, detail="This link has expired or was withdrawn.")
    return invite


def _remaining(runner, invite: dict) -> list:
    """(n, item, pair) still to be judged: approved, and not yet picked through this link."""
    uid = invite["user_id"]
    items = json.loads(invite["items"])
    pairs = {r["p"]["id"]: r["p"] for r in runner.run("""
        MATCH (p:BlindPair {user_id: $uid}) WHERE p.id IN $ids AND p.approved = true
        RETURN properties(p) AS p
    """, uid=uid, ids=[i["pair_id"] for i in items]).data()}
    done = {r["id"] for r in runner.run(
        "MATCH (t:TesterPick {user_id: $uid, invite_id: $invite}) RETURN t.pair_id AS id",
        uid=uid, invite=invite["id"]).data()}
    return [(n, item, pairs[item["pair_id"]]) for n, item in enumerate(items)
            if item["pair_id"] in pairs and item["pair_id"] not in done]


def _submit(tx, req: Submission) -> int:
    invite = _open_invite(tx, req.token)
    uid = invite["user_id"]
    tx.run("MATCH (i:TesterInvite {id: $id, user_id: $uid}) SET i._lock = true REMOVE i._lock",
           id=invite["id"], uid=uid)       # one submission at a time per link
    open_items = {n: item for n, item, _ in _remaining(tx, invite)}
    wanted = [p.n for p in req.picks]
    if len(set(wanted)) != len(wanted) or not set(wanted) <= set(open_items):
        raise HTTPException(status_code=409, detail="These answers were already sent.")
    for p in req.picks:
        item = open_items[p.n]
        tx.run("""
            CREATE (:TesterPick {id: $id, user_id: $uid, invite_id: $invite, pair_id: $pair, pick: $pick,
                    neither: $neither, real_picked: $real, first_name: $name, created_at: toString(datetime())})
        """, id=str(uuid.uuid4()), uid=uid, invite=invite["id"], pair=item["pair_id"], pick=p.pick,
            neither=p.neither, real=p.pick == item["real"], name=req.first_name.strip())
    return len(req.picks)


def register_tester_routes(app, driver):
    from auth import get_current_user, require_subscription

    def limit(request: Request, response: Response, token: str):
        # The last forwarded address is the one our own proxy added
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
        address = forwarded or (request.client.host if request.client else "unknown")
        if not (allow(f"ip:{address}") and allow(f"link:{hash_token(token)}")):
            raise HTTPException(status_code=429, detail="Too many tries. Wait a few minutes.")
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
        response.headers["Cache-Control"] = "no-store"

    @app.put("/fidelity/pairs/{pair_id}/share", tags=["fidelity"])
    def approve(pair_id: str, req: Share, current_user: dict = Depends(require_subscription)):
        with driver.session() as s:
            row = s.run("""
                MATCH (p:BlindPair {id: $id, user_id: $uid, status: 'scored'}) WHERE p.draft <> ''
                SET p.approved = $approved RETURN p.id AS id
            """, id=pair_id, uid=current_user["user_id"], approved=req.approved).single()
        if not row:
            raise HTTPException(status_code=409, detail="Only a scored question with a draft can be shared")
        return {"approved": req.approved}

    @app.post("/fidelity/invites", tags=["fidelity"])
    def invite(req: InviteRequest, current_user: dict = Depends(require_subscription)):
        uid, ids = current_user["user_id"], list(dict.fromkeys(req.pair_ids))
        with driver.session() as s:
            ok = s.run("""MATCH (p:BlindPair {user_id: $uid}) WHERE p.id IN $ids AND p.approved = true
                          RETURN count(p) AS n""", uid=uid, ids=ids).single()["n"]
            if ok != len(ids):
                raise HTTPException(status_code=409, detail="Approve each answer before sharing it")
            token, invite_id = secrets.token_urlsafe(32), str(uuid.uuid4())
            expires = time.time() + EXPIRY_SECONDS
            s.run("""CREATE (:TesterInvite {id: $id, user_id: $uid, token_hash: $hash, items: $items,
                             expires_at: $expires, revoked: false, created_at: toString(datetime())})""",
                  id=invite_id, uid=uid, hash=hash_token(token), items=json.dumps(assign(ids)), expires=expires)
        return {"id": invite_id, "token": token, "expires_at": expires}

    @app.get("/fidelity/invites", tags=["fidelity"])
    def invites(current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            rows = s.run("""
                MATCH (i:TesterInvite {user_id: $uid})
                OPTIONAL MATCH (t:TesterPick {user_id: $uid, invite_id: i.id})
                WITH i, count(t) AS picks, collect(DISTINCT t.first_name) AS names
                RETURN i.id AS id, i.expires_at AS expires_at, i.revoked AS revoked, i.items AS items,
                       i.created_at AS created_at, picks, names
                ORDER BY created_at DESC
            """, uid=current_user["user_id"]).data()
        return {"invites": [{"id": r["id"], "state": state(r), "picks": r["picks"],
                             "total": len(json.loads(r["items"])), "name": next((n for n in r["names"] if n), ""),
                             "expires_at": r["expires_at"]} for r in rows]}

    @app.delete("/fidelity/invites/{invite_id}", tags=["fidelity"])
    def revoke(invite_id: str, current_user: dict = Depends(get_current_user)):
        with driver.session() as s:
            row = s.run("""MATCH (i:TesterInvite {id: $id, user_id: $uid})
                           SET i.revoked = true RETURN i.id AS id""",
                        id=invite_id, uid=current_user["user_id"]).single()
        if not row:
            raise HTTPException(status_code=404, detail="Link not found")
        return {"revoked": True}

    @app.post("/fidelity/tester/view", tags=["tester"])
    def view(req: TokenBody, request: Request, response: Response):
        limit(request, response, req.token)
        with driver.session() as s:
            left = _remaining(s, _open_invite(s, req.token))
        if not left:
            raise HTTPException(status_code=410, detail="These answers were already sent. Thank you.")
        return {"items": [public_item(n, item, pair) for n, item, pair in left]}

    @app.post("/fidelity/tester/submit", tags=["tester"])
    def submit(req: Submission, request: Request, response: Response):
        limit(request, response, req.token)
        with driver.session() as s:
            return {"received": s.execute_write(_submit, req)}   # never says which was real
