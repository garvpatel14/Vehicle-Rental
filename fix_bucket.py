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

bucket_url = f"{SUPABASE_URL}/storage/v1/bucket/kyc-documents"
data = {
    "public": True
}

try:
    response = requests.put(bucket_url, headers=headers, json=data)
    print(f"Update bucket response: {response.status_code} - {response.text}")
except Exception as e:
    print(f"Error: {e}")
