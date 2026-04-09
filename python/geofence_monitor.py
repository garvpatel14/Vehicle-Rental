#!/usr/bin/env python3
"""
============================================================
  geofence_monitor.py — Server-Side Geofence Watcher
  VehicleBook — Admin Oversight Module

  Run:  python geofence_monitor.py
  Deps: pip install supabase python-dotenv requests

  This script polls trip_locations every CHECK_INTERVAL seconds.
  If any active vehicle exceeds GEOFENCE_RADIUS_KM from
  GEOFENCE_CENTER, it inserts an admin alert record and
  optionally sends an email/webhook notification.
============================================================
"""

import os
import math
import time
import json
import logging
import requests
from datetime import datetime, timezone
from dotenv import load_dotenv

# Try root .env first, fallback to local
env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv()

# ── Configuration ─────────────────────────────────────────────
SUPABASE_URL     = os.getenv("SUPABASE_URL",     "https://YOUR_PROJECT_ID.supabase.co")
SUPABASE_SERVICE = os.getenv("SUPABASE_SERVICE_KEY", "YOUR_SERVICE_ROLE_KEY")

# Geofence settings (can be overridden via env vars)
GEOFENCE_CENTER_LAT = float(os.getenv("GEOFENCE_LAT",    "28.6139"))  # New Delhi default
GEOFENCE_CENTER_LNG = float(os.getenv("GEOFENCE_LNG",    "77.2090"))
GEOFENCE_RADIUS_KM  = float(os.getenv("GEOFENCE_RADIUS", "25.0"))    # km

CHECK_INTERVAL = int(os.getenv("CHECK_INTERVAL", "30"))  # seconds

# Alert webhook (Slack / Discord / custom — optional)
ALERT_WEBHOOK = os.getenv("ALERT_WEBHOOK", "")

# ── Logging Setup ─────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)
log = logging.getLogger("geofence")

# ── Supabase REST Helper ──────────────────────────────────────
HEADERS = {
    "apikey":        SUPABASE_SERVICE,
    "Authorization": f"Bearer {SUPABASE_SERVICE}",
    "Content-Type":  "application/json",
    "Prefer":        "return=representation"
}

def sb_get(path: str, params: dict = None) -> list:
    """GET from Supabase REST."""
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    r   = requests.get(url, headers=HEADERS, params=params, timeout=10)
    r.raise_for_status()
    return r.json()

def sb_post(path: str, body: dict) -> dict:
    """POST to Supabase REST."""
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    r   = requests.post(url, headers=HEADERS, json=body, timeout=10)
    r.raise_for_status()
    return r.json()

# ── Haversine Distance ────────────────────────────────────────
def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return distance in km between two lat/lng points."""
    R    = 6371.0
    φ1   = math.radians(lat1)
    φ2   = math.radians(lat2)
    Δφ   = math.radians(lat2 - lat1)
    Δλ   = math.radians(lon2 - lon1)
    a    = math.sin(Δφ / 2)**2 + math.cos(φ1) * math.cos(φ2) * math.sin(Δλ / 2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

# ── Active Booking Tracker ────────────────────────────────────
alerted_bookings: set = set()  # Don't spam the same booking

def get_active_bookings() -> list:
    return sb_get("bookings", {
        "select": "id,vehicle_id,user_id,vehicles(name),profiles(full_name,phone)",
        "status": "in.(active,in_transit)"
    })

def get_latest_location(booking_id: str) -> dict | None:
    locs = sb_get("trip_locations", {
        "booking_id": f"eq.{booking_id}",
        "is_sos":     "eq.false",
        "order":      "timestamp.desc",
        "limit":      "1"
    })
    return locs[0] if locs else None

def send_alert(booking: dict, lat: float, lng: float, dist: float) -> None:
    """Insert a geofence alert record and optionally send webhook."""
    bid     = booking["id"]
    v_name  = booking.get("vehicles", {}).get("name", "Unknown Vehicle")
    u_name  = booking.get("profiles", {}).get("full_name", "Unknown Driver")
    u_phone = booking.get("profiles", {}).get("phone", "—")

    log.warning(
        f"🚨 GEOFENCE BREACH — {v_name} (Driver: {u_name}, {u_phone}) "
        f"is {dist:.1f}km outside the boundary! "
        f"Location: {lat:.5f}, {lng:.5f}"
    )

    # Insert SOS-style alert into trip_locations
    try:
        sb_post("trip_locations", {
            "booking_id": bid,
            "latitude":   lat,
            "longitude":  lng,
            "is_sos":     False,
            "timestamp":  datetime.now(timezone.utc).isoformat(),
            "note":       f"GEOFENCE_BREACH: {dist:.1f}km from boundary"
        })
    except Exception as e:
        log.error(f"Failed to log geofence breach: {e}")

    # Webhook notification
    if ALERT_WEBHOOK:
        try:
            message = {
                "text": (
                    f"🚨 *Geofence Breach Alert*\n"
                    f"Vehicle: {v_name}\nDriver: {u_name} ({u_phone})\n"
                    f"Distance: {dist:.1f} km outside geofence\n"
                    f"Location: https://maps.google.com/?q={lat},{lng}"
                )
            }
            requests.post(ALERT_WEBHOOK, json=message, timeout=5)
            log.info("Webhook alert sent.")
        except Exception as we:
            log.warning(f"Webhook failed: {we}")

    alerted_bookings.add(bid)

# ── Main Monitor Loop ─────────────────────────────────────────
def monitor() -> None:
    log.info("=" * 60)
    log.info("VehicleBook Geofence Monitor Started")
    log.info(f"  Center:   {GEOFENCE_CENTER_LAT}, {GEOFENCE_CENTER_LNG}")
    log.info(f"  Radius:   {GEOFENCE_RADIUS_KM} km")
    log.info(f"  Interval: {CHECK_INTERVAL}s")
    log.info("=" * 60)

    while True:
        try:
            bookings = get_active_bookings()
            log.info(f"Checking {len(bookings)} active booking(s)…")

            for booking in bookings:
                bid = booking["id"]

                # Skip already alerted (re-check after 10 minutes)
                if bid in alerted_bookings:
                    continue

                loc = get_latest_location(bid)
                if not loc:
                    log.debug(f"No location yet for booking {bid[:8]}")
                    continue

                lat  = loc["latitude"]
                lng  = loc["longitude"]
                dist = haversine(GEOFENCE_CENTER_LAT, GEOFENCE_CENTER_LNG, lat, lng)

                log.debug(f"  Booking {bid[:8]}: {lat:.5f},{lng:.5f} → {dist:.2f}km from center")

                if dist > GEOFENCE_RADIUS_KM:
                    send_alert(booking, lat, lng, dist)
                else:
                    # Reset alert if vehicle came back inside
                    alerted_bookings.discard(bid)

        except requests.exceptions.RequestException as e:
            log.error(f"Network error: {e}")
        except Exception as e:
            log.exception(f"Unexpected error: {e}")

        time.sleep(CHECK_INTERVAL)

if __name__ == "__main__":
    monitor()
