"""Render a three-day forecast card from retrieved, normalized data."""
import argparse
import json
import math
from datetime import date, datetime, timedelta
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

INK = "#182d42"
MUTED = "#516679"
LINE = "#dce4ec"
BLUE = "#175a9b"
RED = "#b3352a"
SUN = "#f9b835"
CLOUD = "#dce7ef"
ICONS = {"sunny", "partly-cloudy", "cloudy", "rain", "snow", "storm", "fog", "wind", "unknown"}


def validate(p):
    stamp = datetime.fromisoformat(p["as_of"])
    if stamp.utcoffset() is None:
        raise ValueError("as_of must include the forecast location's UTC offset")
    days = p["days"]
    if len(days) != 3:
        raise ValueError("Exactly three days are required")
    if p["units"] not in {"F", "C"} or not p["location"].strip() or not p["source"].strip():
        raise ValueError("Provide a location, source and F/C units")
    for i, item in enumerate(days):
        if date.fromisoformat(item["date"]) != stamp.date() + timedelta(days=i):
            raise ValueError("Dates must be consecutive and start today in the forecast location")
        for key in ("high", "low"):
            value = item[key]
            if value is not None and (type(value) not in (int, float) or not math.isfinite(value)):
                raise ValueError("Temperatures must be finite numbers or null")
        if not item["condition"].strip() or item.get("icon", "unknown") not in ICONS:
            raise ValueError("Provide a condition and a supported icon")
    return stamp


def font(size, bold=False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    try:
        return ImageFont.truetype(name, size)
    except OSError:
        return ImageFont.load_default(size=size)


def render(p):
    stamp = validate(p)
    img = Image.new("RGB", (780, 460), "#f4f7fb")
    d = ImageDraw.Draw(img)

    def label(x, y, value, size, color=INK, bold=False, anchor="mt", limit=None):
        f = font(size, bold)
        while limit and d.textlength(value, font=f) > limit and size > 14:
            size -= 1
            f = font(size, bold)
        d.text((x, y), value, fill=color, font=f, anchor=anchor)

    def sun(x, y):
        for i in range(8):
            a = math.tau * i / 8
            d.line((x + 30*math.cos(a), y + 30*math.sin(a),
                    x + 40*math.cos(a), y + 40*math.sin(a)), fill="#e78826", width=5)
        d.ellipse((x-23,y-23,x+23,y+23), fill=SUN, outline="#e78826", width=3)

    def cloud(x, y):
        for box in [(x-28,y-11,x-4,y+13),(x-15,y-24,x+18,y+11),
                    (x+6,y-14,x+31,y+13)]:
            d.ellipse(box, fill=CLOUD)
        d.rounded_rectangle((x-28,y-3,x+31,y+14), radius=8, fill=CLOUD)

    def icon(x, y, kind):
        if kind == "sunny":
            sun(x,y)
        elif kind == "wind" or kind == "fog":
            for i, offset in enumerate((-14, 0, 14)):
                d.rounded_rectangle((x-33+9*i,y+offset,x+30-3*i,y+offset+5),
                                    radius=2, fill="#8197aa")
        elif kind == "unknown":
            label(x,y-18,"—",38,MUTED)
        else:
            if kind == "partly-cloudy":
                sun(x+12,y-7)
            cloud(x-7 if kind == "partly-cloudy" else x,y+7 if kind == "partly-cloudy" else y-6)
            if kind in ("rain", "storm", "snow"):
                for offset in (-16, 0, 16):
                    if kind == "snow":
                        d.ellipse((x+offset-3,y+18,x+offset+3,y+24),fill=BLUE)
                    else:
                        d.line((x+offset+3,y+14,x+offset-3,y+26),fill=BLUE,width=4)
                if kind == "storm":
                    d.polygon([(x+16,y+4),(x+7,y+22),(x+15,y+22),
                               (x+9,y+37),(x+27,y+17),(x+19,y+17)],fill=SUN)

    d.rounded_rectangle((18,18,762,442),radius=24,fill="white",outline=LINE,width=2)
    label(42,42,p["location"],31,bold=True,anchor="lt",limit=695)
    label(42,81,"3-DAY FORECAST",15,MUTED,True,anchor="lt")
    d.line((40,111,740,111),fill=LINE,width=2)
    for i, cx in enumerate((154,390,626)):
        item = p["days"][i]
        dt = date.fromisoformat(item["date"])
        if i:
            d.line((cx-118,111,cx-118,383),fill=LINE,width=2)
        label(cx,132,("Today · " if not i else "")+f"{dt:%a} {dt.month}/{dt.day}",19,bold=True)
        t = lambda x: "—" if x is None else f"{x:g}°"
        label(cx-12,170,t(item["high"]),31,RED,True,anchor="rt")
        label(cx,173,"|",25,"#8798a9")
        label(cx+12,170,t(item["low"]),31,BLUE,True,anchor="lt")
        icon(cx,257,item.get("icon","unknown"))
        label(cx,311,item["condition"],21,bold=True,limit=213)
        label(cx,349,item.get("detail") or "—",15,MUTED,limit=213)
    d.line((40,383,740,383),fill=LINE,width=2)
    local = stamp.strftime("%b %d, %I:%M %p").replace(" 0", " ")
    label(42,403,f'{p["source"]}  •  Checked {local} local  •  °{p["units"]}',14,MUTED,anchor="lt",limit=696)
    return img


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8"))
    render(data).save(args.output, format="PNG")
