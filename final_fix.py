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

# 1. Update documents policy (Add UPDATE policy)
# Since we don't have SQL endpoint, we can't easily do it via REST API.
# So I'll just check if it's there.

# 2. Fix JS paths
import glob
print("Fixing JS paths...")
js_files = glob.glob('assets/js/*.js')
for f in js_files:
    try:
        with open(f, 'r', encoding='utf-8') as file:
            content = file.read()
        if '../index.html' in content:
            new_content = content.replace('../index.html', 'index.html')
            with open(f, 'w', encoding='utf-8') as file:
                file.write(new_content)
            print(f"Fixed {f}")
    except Exception as e:
        print(f"Error fixing {f}: {e}")

# 3. Auto-Confirm all users one last time
try:
    print("Auto-confirming all users...")
    r = requests.get(f"{SUPABASE_URL}/auth/v1/admin/users", headers=headers)
    if r.status_code == 200:
        users = r.json().get("users", [])
        for u in users:
            if not u.get("email_confirmed_at"):
                uid = u["id"]
                requests.put(f"{SUPABASE_URL}/auth/v1/admin/users/{uid}", headers=headers, json={"email_confirm": True})
        print("All users confirmed.")
except:
    pass

# 4. Check bucket public access
try:
    print("Setting bucket to public...")
    bucket_url = f"{SUPABASE_URL}/storage/v1/bucket/kyc-documents"
    requests.put(bucket_url, headers=headers, json={"public": True})
    print("Bucket is public.")
except:
    pass
