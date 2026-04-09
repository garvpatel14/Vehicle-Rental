import os
import requests
from dotenv import load_dotenv

env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SERVICE_KEY:
    print("Error: Could not find SUPABASE_URL or SUPABASE_SERVICE_KEY in .env")
    exit(1)

headers = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json"
}

try:
    print("Fetching users to auto-confirm...")
    # Fetch all users using Admin API
    r = requests.get(f"{SUPABASE_URL}/auth/v1/admin/users", headers=headers)
    
    if r.status_code == 200:
        data = r.json()
        users = data.get("users", [])
        
        count = 0
        for u in users:
            if not u.get("email_confirmed_at"):
                uid = u["id"]
                email = u.get("email")
                # Confirm the user
                r_update = requests.put(
                    f"{SUPABASE_URL}/auth/v1/admin/users/{uid}",
                    headers=headers,
                    json={"email_confirm": True}
                )
                if r_update.status_code == 200:
                    print(f"✅ Successfully confirmed email for: {email}")
                    count += 1
                else:
                    print(f"❌ Failed to confirm {email}: {r_update.text}")
        
        if count == 0:
            print("No unconfirmed users found. Everyone is already confirmed!")
        else:
            print(f"Finished confirming {count} user(s). You can now log in!")
    else:
        print(f"Error fetching users: {r.status_code} - {r.text}")
except Exception as e:
    print(f"Script error: {e}")

input("\nPress Enter to exit...")
