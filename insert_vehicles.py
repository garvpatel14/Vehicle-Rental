import os
import requests

URL = "https://sjvvgimtvdpcnmiggmtn.supabase.co/rest/v1/vehicles"
KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdnZnaW10dmRwY25taWdnbXRuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTIxNTA4NCwiZXhwIjoyMDkwNzkxMDg0fQ.IySbWRcJJg-_BX4j3Vs_RNEXu3ULmPlzkpShHPWW2yg"

headers = {
    "apikey": KEY,
    "Authorization": f"Bearer {KEY}",
    "Content-Type": "application/json",
    "Prefer": "return=representation"
}

vehicles = [
    {"name": "Honda Activa 6G", "type": "bike", "fuel": "petrol", "hourly_rate": 39, "security_deposit": 500, "status": "available", "description": "Smooth city commuter, perfect for daily use."},
    {"name": "TVS iQube Electric", "type": "bike", "fuel": "ev", "hourly_rate": 49, "security_deposit": 1000, "status": "available", "description": "Zero emissions, silent & powerful electric scooter."},
    {"name": "Royal Enfield Bullet 350", "type": "bike", "fuel": "petrol", "hourly_rate": 79, "security_deposit": 2000, "status": "available", "description": "Classic cruiser for long rides & weekend getaways."},
    {"name": "Maruti Suzuki Swift", "type": "car", "fuel": "petrol", "hourly_rate": 129, "security_deposit": 3000, "status": "available", "description": "Compact hatchback, great for city and highways."},
    {"name": "Tata Nexon EV", "type": "car", "fuel": "ev", "hourly_rate": 199, "security_deposit": 5000, "status": "available", "description": "Premium electric SUV with 300km+ range."},
    {"name": "Honda City", "type": "car", "fuel": "petrol", "hourly_rate": 159, "security_deposit": 4000, "status": "available", "description": "Comfortable sedan for business and leisure travel."},
    {"name": "Hyundai Creta", "type": "car", "fuel": "petrol", "hourly_rate": 179, "security_deposit": 4500, "status": "available", "description": "Popular SUV with excellent ride quality."},
    {"name": "Ather 450X", "type": "bike", "fuel": "ev", "hourly_rate": 59, "security_deposit": 1500, "status": "available", "description": "Performance electric scooter with smartphone connectivity."}
]

# Check existing vehicles
try:
    check_response = requests.get(URL, headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"})
    if check_response.status_code == 200:
        if len(check_response.json()) == 0:
            print("No vehicles found. Inserting...")
            res = requests.post(URL, headers=headers, json=vehicles)
            print(f"Insert response: {res.status_code}")
        else:
            print("Vehicles already exist.")
except Exception as e:
    print(f"Error: {e}")
