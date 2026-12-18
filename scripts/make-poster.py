#!/usr/bin/env python3
"""
Save the still frames shown while the 3D shelves load (and as the social preview).
Usage:  python3 scripts/make-poster.py [site-url]     (default http://localhost:3000/)
Opens the home page in headless Chromium (desktop 1920x1080 and phone 390x844 at 2x), waits until
the scene is ready, copies the 3D canvas without any buttons or text, and writes
client/public/scene/poster-desktop.webp and client/public/scene/poster-mobile.webp.
Run it after you change the scene pictures or colours. Requires: pip install playwright pillow
and `playwright install chromium` (or set CHROMIUM=/path/to/chromium).
"""
import asyncio, base64, io, os, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "client" / "public" / "scene"
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/"
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]


async def grab(browser, name, viewport, scale, mobile):
    ctx = await browser.new_context(viewport=viewport, device_scale_factor=scale, is_mobile=mobile, has_touch=mobile)
    page = await ctx.new_page()
    await page.goto(URL)
    for _ in range(160):
        if await page.evaluate("document.documentElement.dataset.scene") == "ready":
            break
        await page.wait_for_timeout(250)
    await page.wait_for_timeout(6000)  # let the camera settle and the shadows finish
    data = await page.evaluate("[...document.querySelectorAll('canvas')].pop().toDataURL('image/png')")
    img = Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGB")
    img.save(OUT / f"poster-{name}.webp", "WEBP", quality=78, method=6)
    print(f"poster-{name}.webp", img.size)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        exe = os.environ.get("CHROMIUM")
        browser = await p.chromium.launch(executable_path=exe, args=ARGS) if exe else await p.chromium.launch(args=ARGS)
        await grab(browser, "desktop", {"width": 1920, "height": 1080}, 1, False)
        await grab(browser, "mobile", {"width": 390, "height": 844}, 2, True)
        await browser.close()


asyncio.run(main())
