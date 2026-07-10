import sqlite3, os
path = os.path.expandvars('%APPDATA%/bangla-library/bangla-library.sqlite3')
if not os.path.exists(path):
    print("No DB")
    exit()
conn = sqlite3.connect(path)
c = conn.cursor()
c.execute("SELECT id, sha256 FROM books LIMIT 5")
print("First 5:", c.fetchall())

c.execute("SELECT count(1) FROM books WHERE sha256 IS NULL OR sha256 = ''")
print("Empty hashes:", c.fetchone()[0])
