# AGENTS.md

Guidelines for agents (and people) working on ThoughtB.

ThoughtB is building a user's digital self (see `PRODUCT.md`). Today it extracts concepts, people, sources and tensions from journal entries into a Neo4j graph. Backend: FastAPI (Python). Frontend: React 19 + Vite + Tailwind 4 + shadcn/ui. AI: Anthropic Claude (extraction, chat, biography) and OpenAI Whisper (voice). Payments: Stripe.

## Read first

- `PRODUCT.md`: who it is for, purpose, anti-references, principles.
- `DESIGN.md`: tokens, components, and the do's and don'ts for UI work.
- `LAWS/`: required product behavior. Before planning, implementing or reviewing a behavior change, read `LAWS/README.md` and every law file relevant to the change. Laws outrank current code and tests. If they disagree, change the code, or propose a law change in the PR.

## Layout

- `backend/api.py`: app, auth wiring, entries, graph, contradictions, extraction (`EXTRACTION_PROMPT`, `extract_with_claude`, `write_extraction_to_graph`)
- `backend/*_api.py`: route modules (`search`, `chat`, `biography`, `export`, `team`, `stripe`, `folders`, `reminders_sharing`)
- `backend/memory.py`: monthly and per-concept summaries (`MemorySummary`); call `invalidate` from any new path that edits, deletes or re-attributes entries
- `backend/consolidate.py`: recurring ideas and user-confirmed concept merges (`ConceptMerge`); any new concept writer must call `apply_aliases`
- `backend/fidelity.py`: draft ratings and the label list for deleting and exporting fidelity data. None of it is evidence: never read it for extraction, embeddings, identity, biography, chat or drafting
- `backend/style.py`: wording-only profile; `memory.invalidate` also wipes it
- `backend/auth.py`: JWT auth and plan guards (`require_subscription`, `require_team`)
- `backend/tests/`: pytest suite (`pytest.ini` sets `testpaths = tests`)
- `backend/backfill_*.py`: one-off data scripts, run by a maintainer from a Codespace (the sandbox cannot reach Neo4j's Bolt port)
- `frontend/src/views/`: graph, drift, contradictions, influence, biography, journal
- `frontend/src/pages/`: billing, chat, team, settings-style pages
- `frontend/src/components/ui/`: shared shadcn primitives
- `frontend/src/index.css`: design tokens (`--tb-*`) mapped to shadcn tokens

## Common commands

- Backend syntax check: `python3 -m py_compile backend/*.py`
- Backend tests: `cd backend && pytest`
- Frontend lint: `cd frontend && npm run lint`
- Frontend build: `cd frontend && npm run build`
- Syntax check one JSX file without resolving imports: `npx esbuild <file> --bundle --loader:.jsx=jsx --external:react --external:"../*" --outfile=/tmp/out.js`

## When to validate

- Any backend change: `py_compile` on touched files, plus `pytest` if tests exist for that area.
- Any frontend change: `npm run lint` and `npm run build`.
- Any behavior change: name the affected laws in the PR description.
- Changes to extraction or the graph writer: confirm the Cypher runs against a real instance or say plainly that it was not run.

## Architectural rules

- Every graph query MUST be scoped by `user_id`. Never match a `Concept`, `Entry`, `Person` or `Source` without it.
- Use the single shared Neo4j `driver` from `api.py`. Do not open a second connection (the instance's connection pool is small).
- Reads of AI-inferred relationships MUST exclude `status = 'rejected'` (see `LAWS/TRUST.md`).
- Serialize Neo4j datetimes with `serialize_dt`. Raw Neo4j timestamps have nanoseconds that JavaScript's `Date` cannot parse.
- Backend and frontend field names are a contract. When changing a response shape, search the frontend for every consumer in the same PR. Mismatches fail silently as blank UI.
- AI output is validated before it is stored. Never write model output to the graph without checking that referenced concepts exist and quotes appear in the entry.
- Features that need judgment at runtime (contradiction analysis, folder naming, suggestions) call Claude at runtime. Folder suggestions need explicit user approval before a folder node is created.

## Environment gotchas

- The backend reads `NEO4J_USER`, not `NEO4J_USERNAME`. The mismatch has caused silent auth failures. On Aura the username is the instance id, not `neo4j`.
- Vite variables (`VITE_*`) are baked in at build time. Changing one requires a rebuild and redeploy (Netlify needs a manual trigger).
- A `.env` file tracked in git silently overrides dashboard variables. Check with `git ls-files`.
- A CORS error in the browser often hides a backend 500. Check the backend logs first.
- Service worker caches can serve an old frontend. Test in incognito or unregister the worker.
- Railway only rebuilds when files under its Watch Paths change; keep `backend/**` in them.
- Relationship types are chosen to avoid collisions, e.g. `IN_FOLDER` and `SUGGESTED_FOR` instead of the existing `BELONGS_TO` (Entry to User).

## Security

- Never put keys, tokens, passwords or connection strings in the repository, in commits, in PR text, or in chat. Use environment variables.
- If a credential appears anywhere it should not, treat it as compromised and revoke it immediately. GitHub personal access tokens have been pasted in plaintext repeatedly; revoke after each use.
- Do not commit `.env` files or `backend/venv/`.

## Conventions

- Use `@/` imports in the frontend and `cn()` from `@/lib/utils` to merge Tailwind classes.
- All `<button>` elements need `type="button"` unless intentionally submitting.
- Use shared primitives from `frontend/src/components/ui/` and semantic tokens before writing one-off styles (see `DESIGN.md`).
- Shape and elevation come from tokens: buttons `rounded-full`, inputs `rounded-input`, badges `rounded-xs`, cards `rounded-md`, overlays `rounded-overlay`/`rounded-modal`, shadows `shadow-card|popover|modal`. Never override a primitive's radius in feature code (see `DESIGN.md` sections 4 and 5).
- Backend file edits: assert the text you are replacing exists before replacing it.
- One concern per PR. Describe what changed, what was and was not tested, and any follow-up the reviewer must do (backfills, env vars, redeploys).

## Design

Read `DESIGN.md` before designing or changing any screen. Use its tokens and the `components/ui` primitives, and check the result at phone width.
