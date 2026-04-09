import os
import requests

URL = "https://sjvvgimtvdpcnmiggmtn.supabase.co/rest/v1/vehicles?select=*"
KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnZnaW10dmRwY25taWdnbXRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyMTUwODQsImV4cCI6MjA5MDc5MTA4NH0.XfAHfdMCjv2dHRC6y6CwDtt0S8bf3Nbi9AWB4YxfpKc"

headers = {
    "apikey": KEY,
    "Authorization": f"Bearer {KEY}"
}

try:
    response = requests.get(URL, headers=headers)
    if response.status_code == 200:
        data = response.json()
        print(f"SUCCESS: Vehicles table exists. Found {len(data)} vehicles.")
        if len(data) > 0:
            print(f"First vehicle: {data[0]['name']}")
    else:
        print(f"ERROR: {response.status_code} - {response.text}")
except Exception as e:
    print(f"Failed to connect: {e}")
