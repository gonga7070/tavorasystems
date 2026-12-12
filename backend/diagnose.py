import re

HOW = "In Supabase click Connect, choose Transaction pooler, and copy the string that starts with postgresql:// and ends with :6543/postgres."


def explain(e: Exception) -> str:
    name = type(e).__name__
    text = str(e)
    if isinstance(e, KeyError):
        return f"Backend is missing the setting {e.args[0]}."
    if "placeholder password" in text:
        return "DATABASE_URL still contains the placeholder [YOUR-PASSWORD]. Replace it, brackets included, with your Supabase database password."
    if "DATABASE_URL is not" in text or name in ("ArgumentError", "ClientConfigurationError"):
        return "DATABASE_URL is not a valid Supabase connection string. " + HOW
    if name == "InvalidPasswordError" or "password authentication failed" in text:
        return "Supabase rejected the database password in DATABASE_URL."
    if "Tenant or user not found" in text:
        return "Supabase did not recognise the project in DATABASE_URL. " + HOW
    if name == "UndefinedTableError" or "does not exist" in text:
        return "The Supabase database has no tables yet. The database setup has not been run."
    if name in ("gaierror", "TimeoutError", "ConnectionRefusedError", "OSError", "ConnectionDoesNotExistError"):
        return "Backend cannot reach the Supabase database. " + HOW
    if name == "ValueError" and "Fernet" in text:
        return "PASSWORD_ENC_KEY is not a valid key. It must be the same key used where the accounts were created."
    msg = re.sub(r"\S+://\S+", "[address hidden]", text)[:200]
    return f"Backend failed to start ({name}): {msg}"
