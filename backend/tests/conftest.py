import os
import sys
import tempfile

# Use a throwaway SQLite DB and keep tests offline.
_db = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_db}"
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("ADMIN_EMAIL", "admin@example.com")
os.environ.setdefault("ADMIN_PASSWORD", "admin")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
