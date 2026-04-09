import requests

url = "http://localhost:8000/php/register-admin.php"
data = {
    "full_name": "Test Runner",
    "email": "tester_vehicle_pro9901@gmail.com",
    "phone": "123",
    "password": "password123"
}

try:
    r = requests.post(url, data=data)
    print(f"Status: {r.status_code}")
    print(f"Response: {r.text}")
except Exception as e:
    print(f"Error: {e}")
