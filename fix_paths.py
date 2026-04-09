import os
import requests
from dotenv import load_dotenv

env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

headers = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json"
}

# Run SQL via the REST API is not directly possible, but we can call a function or try to update a specific policy if we have a function for it.
# Supabase doesn't expose a raw SQL endpoint via REST (except for the PG Admin in the dashboard).
# However, we can try to find if there's any other issue in the JS code.

print("Checking JS code for errors again...")
# I already checked node -c. It's clean.

# Let's fix the requireAuth('index.html') in all files just in case.
# Because if redirectTo is '../index.html' and we are at root, it's safer to use 'index.html'.

import glob

js_files = glob.glob('assets/js/*.js')
for f in js_files:
    with open(f, 'r') as file:
        content = file.read()
    if '../index.html' in content:
        new_content = content.replace('../index.html', 'index.html')
        with open(f, 'w') as file:
            file.write(new_content)
        print(f"Fixed paths in {f}")
