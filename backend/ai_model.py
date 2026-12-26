"""
The Claude model the backend uses, in one place. Anthropic retires old models:
check https://platform.claude.com/docs/en/about-claude/model-deprecations
"""
import os

CLAUDE_MODEL = os.getenv("CLAUDE_MODEL") or "claude-sonnet-4-6"   # retires no sooner than 17 Feb 2027
