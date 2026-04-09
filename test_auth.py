import os
import requests
from dotenv import load_dotenv

env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL")
ANON_KEY = os.getenv("SUPABASE_ANON_KEY")

headers = {
    "apikey": ANON_KEY,
    "Content-Type": "application/json"
}

SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

# Try registering a dummy user
test_email = "tester_vehicle_pro9901@gmail.com"
test_pass  = "Password_123!"

# 1. Sign Up
r_signup = requests.post(
    f"{SUPABASE_URL}/auth/v1/signup",
    headers={"apikey": ANON_KEY, "Content-Type": "application/json"},
    json={"email": test_email, "password": test_pass, "data": {"full_name": "Test User", "phone": "1234567890"}}
)
print(f"Signup: {r_signup.status_code} - {r_signup.text}")

user_id = r_signup.json().get("user", {}).get("id") if r_signup.status_code == 200 else None

# Check DB profile using service key
if user_id:
    r_db = requests.get(
        f"{SUPABASE_URL}/rest/v1/profiles?id=eq.{user_id}",
        headers={
            "apikey": SERVICE_KEY,
            "Authorization": f"Bearer {SERVICE_KEY}",
            "Content-Type": "application/json"
        }
    )
    print(f"Profile check DB: {r_db.status_code} - {r_db.text}")

