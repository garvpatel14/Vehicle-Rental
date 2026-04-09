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

print(f"Checking storage bucket at: {SUPABASE_URL}")

# Create Bucket
bucket_url = f"{SUPABASE_URL}/storage/v1/bucket"
data = {
    "id": "kyc-documents",
    "name": "kyc-documents",
    "public": False
}

try:
    response = requests.post(bucket_url, headers=headers, json=data)
    print(f"Create bucket response: {response.status_code} - {response.text}")
except Exception as e:
    print(f"Error: {e}")
