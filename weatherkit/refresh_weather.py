"""Fetch the NWS point forecast and atomically refresh a public PNG."""
import argparse, json, os, re, tempfile
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from render_card import render

POINT = "https://api.weather.gov/points/42.6923,-71.1106"
ZONE = ZoneInfo("America/New_York")


def fetch(url, agent):
    if urlsplit(url).scheme != "https" or urlsplit(url).netloc != "api.weather.gov":
        raise ValueError("Expected a National Weather Service HTTPS URL")
    req = Request(url, headers={"User-Agent": agent, "Accept": "application/geo+json"})
    with urlopen(req, timeout=12) as result:
        return json.load(result)


def weather_icon(s):
    s = s.lower()
    rules = [("storm", r"thunder"), ("snow", r"snow|sleet"),
             ("rain", r"rain|showers|drizzle"), ("fog", r"fog|haze"),
             ("wind", r"windy|breezy"), ("partly-cloudy", r"partly|mostly sunny|mostly clear"),
             ("cloudy", r"cloudy|overcast"), ("sunny", r"sunny|clear")]
    return next((key for key, pat in rules if re.search(pat, s)), "unknown")


def normalize(periods, stamp):
    today = stamp.date()
    output = []
    for i in range(3):
        day = today + timedelta(days=i)
        daytime, night = None, None
        for period in periods:
            start = datetime.fromisoformat(period["startTime"]).astimezone(ZONE)
            if start.date() != day:
                continue
            if period["isDaytime"]:
                daytime = daytime or period
            elif start.hour >= 12:
                night = night or period
        best = daytime or night
        if not best:
            raise ValueError(f"NWS has no day or evening forecast for {day}")
        if any(part and part["temperatureUnit"] != "F" for part in (daytime, night)):
            raise ValueError("Expected temperatures in Fahrenheit")
        condition = best.get("shortForecast") or "Unavailable"
        chance = (best.get("probabilityOfPrecipitation") or {}).get("value")
        detail = "" if chance is None else f'{"Daytime" if daytime else "Tonight"} precip: {chance}%'
        output.append({"date": day.isoformat(), "high": daytime["temperature"] if daytime else None,
                       "low": night["temperature"] if night else None, "condition": condition,
                       "icon": weather_icon(condition), "detail": detail})
    return dict(location="North Andover, MA", as_of=stamp.isoformat(), source="National Weather Service",
                units="F", days=output)


def publish(card, output):
    image = render(card)
    with tempfile.NamedTemporaryFile(dir=output.parent, suffix=".png", delete=False) as fh:
        temp = Path(fh.name)
        try:
            image.save(fh, format="PNG")
            fh.flush()
            os.fchmod(fh.fileno(), 0o644)
            temp.replace(output)
        finally:
            temp.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path, help="Stable path of the PNG served by the website")
    parser.add_argument("--user-agent", default=os.getenv("NWS_USER_AGENT"),
                        help="NWS app identifier and operator contact, e.g. (my-site.example, admin@my-site.example)")
    args = parser.parse_args()
    if not args.user_agent:
        parser.error("Set NWS_USER_AGENT or pass --user-agent")
    point = fetch(POINT, args.user_agent)
    periods = fetch(point["properties"]["forecast"], args.user_agent)["properties"]["periods"]
    publish(normalize(periods, datetime.now(ZONE)), args.output)
