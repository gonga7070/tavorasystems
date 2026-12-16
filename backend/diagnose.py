import re

def explain(e: Exception) -> str:
    name = type(e).__name__
    text = str(e)
    if isinstance(e, KeyError):
        return f"Backend is missing the setting {e.args[0]}."
    if name == "InvalidPasswordError" or "password authentication failed" in text:
        return "Supabase rejected the database password in SUPABASE_DB_PASSWORD."
    if name == "UndefinedTableError" or "does not exist" in text:
        return "The Supabase database has no tables yet. The database setup has not been run."
    if name in ("gaierror", "TimeoutError", "ConnectionRefusedError", "OSError", "ConnectionDoesNotExistError"):
        return "Backend cannot reach the Supabase database."
    if name == "ValueError" and "Fernet" in text:
        return "PASSWORD_ENC_KEY is not a valid key. It must be the same key used where the accounts were created."
    msg = re.sub(r"\S+://\S+", "[address hidden]", text)[:200]
    return f"Backend failed to start ({name}): {msg}"
