"""Google and Microsoft sign-in (authorization code flow). Buttons appear only when keys are set."""
import hashlib, json, os, secrets, time, urllib.parse, urllib.request, uuid

from fastapi import HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

PROVIDERS = {
    "google": ("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
               "https://openidconnect.googleapis.com/v1/userinfo"),
    "microsoft": ("https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
                  "https://login.microsoftonline.com/common/oauth2/v2.0/token",
                  "https://graph.microsoft.com/oidc/userinfo"),
}


class Exchange(BaseModel):
    code: str


def _env(provider, name):
    return os.getenv(f"{provider.upper()}_{name}", "").strip()


def _digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def _site():
    return os.getenv("FRONTEND_URL", "https://thoughtbiography.site").strip().rstrip("/")


def _redirect_uri(provider):
    base = os.getenv("BACKEND_URL", "https://thoughtb-production.up.railway.app").rstrip("/")
    return f"{base}/auth/oauth/{provider}/callback"


def _call(url, data=None, token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    body = urllib.parse.urlencode(data).encode() if data else None
    with urllib.request.urlopen(urllib.request.Request(url, body, headers), timeout=10) as res:
        return json.load(res)


def register(router, driver, hash_password, create_user_node, access_token, refresh_token):
    def _enabled(p):
        return p in PROVIDERS and _env(p, "CLIENT_ID") and _env(p, "CLIENT_SECRET")

    def _account(provider, info):
        key, sub = f"{provider}_sub", info["sub"]
        email = (info.get("email") or "").strip().lower()
        with driver.session() as s:
            row = s.run(f"MATCH (u:User {{{key}: $sub}}) RETURN u.id AS id", sub=sub).single()
            if row:
                return row["id"], False, None
            if not email or (provider == "google" and not info.get("email_verified")):
                return None, False, "no_email"
            # Never attach to an existing account by email: registration does not verify it.
            if s.run("MATCH (u:User) WHERE toLower(u.email) = $e RETURN u.id", e=email).single():
                return None, False, "exists"
        uid = str(uuid.uuid4())
        create_user_node(uid, email, info.get("name") or email.split("@")[0],
                         hash_password(secrets.token_urlsafe(32)))
        with driver.session() as s:
            s.run(f"MATCH (u:User {{id: $id}}) SET u.{key} = $sub", id=uid, sub=sub)
        return uid, True, None

    @router.get("/oauth/providers")
    def providers():
        return {"providers": [p for p in PROVIDERS if _enabled(p)]}

    @router.get("/oauth/{provider}/start")
    def start(provider: str):
        if not _enabled(provider):
            raise HTTPException(404, "Sign-in method not available")
        state = secrets.token_urlsafe(24)
        query = urllib.parse.urlencode({
            "client_id": _env(provider, "CLIENT_ID"), "redirect_uri": _redirect_uri(provider),
            "response_type": "code", "scope": "openid email profile", "state": state,
            "prompt": "select_account"})
        res = RedirectResponse(f"{PROVIDERS[provider][0]}?{query}")
        res.set_cookie("oauth_state", state, max_age=600, httponly=True, secure=True, samesite="lax")
        return res

    @router.get("/oauth/{provider}/callback")
    def callback(provider: str, request: Request, code: str = "", state: str = ""):
        fail = lambda why: RedirectResponse(f"{_site()}/#oauth_error={why}")
        cookie = request.cookies.get("oauth_state", "")
        if not _enabled(provider) or not code or not cookie or not secrets.compare_digest(cookie, state):
            return fail("cancelled")
        try:
            token = _call(PROVIDERS[provider][1], {
                "client_id": _env(provider, "CLIENT_ID"), "client_secret": _env(provider, "CLIENT_SECRET"),
                "code": code, "grant_type": "authorization_code", "redirect_uri": _redirect_uri(provider)})
            info = _call(PROVIDERS[provider][2], token=token["access_token"])
            uid, is_new, problem = _account(provider, info)
        except Exception as error:
            print(f"[oauth] {provider} failed: {error}")
            return fail("failed")
        if problem:
            return fail(problem)
        once = secrets.token_urlsafe(32)
        with driver.session() as s:
            s.run("MATCH (u:User {id: $id}) SET u.oauth_code = $c, u.oauth_expires = $x, u.oauth_new = $n",
                  id=uid, c=_digest(once), x=int(time.time()) + 60, n=is_new)
        return RedirectResponse(f"{_site()}/#oauth={once}")

    @router.post("/oauth/exchange")
    def exchange(body: Exchange):
        with driver.session() as s:
            u = s.run(
                "MATCH (u:User {oauth_code: $c}) WHERE u.oauth_expires > $now "
                "WITH u, u.oauth_new AS is_new REMOVE u.oauth_code, u.oauth_expires, u.oauth_new "
                "RETURN u.id AS id, u.email AS email, u.display_name AS name, is_new",
                c=_digest(body.code), now=int(time.time())).single()
        if not u:
            raise HTTPException(400, "Sign-in expired. Please try again.")
        return {"access_token": access_token(u["id"], u["email"]), "refresh_token": refresh_token(u["id"]),
                "is_new": u["is_new"],
                "user": {"id": u["id"], "email": u["email"], "display_name": u["name"]}}
