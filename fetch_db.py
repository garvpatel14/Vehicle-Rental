import os
import requests
import json
from dotenv import load_dotenv

env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")
ANON_KEY = os.getenv("SUPABASE_ANON_KEY")

headers = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json"
}
r = requests.get(f"{SUPABASE_URL}/rest/v1/profiles?limit=5", headers=headers)
print("PROFILES:")
print(json.dumps(r.json(), indent=2))

r2 = requests.post(
    f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
    headers={"apikey": ANON_KEY, "Content-Type": "application/json"},
    json={"email": "tester_vehicle_pro9901@gmail.com", "password": "Password_123!"}
)
print("LOGIN ATTEMPT:")
print(r2.status_code, r2.text)
