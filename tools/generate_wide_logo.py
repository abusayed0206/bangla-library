import os
import sys
from playwright.sync_api import sync_playwright
from PIL import Image

def generate_logo():
    html_path = os.path.abspath(os.path.join(os.path.dirname(__file__), 'generate_wide_logo.html'))
    screenshot_path = os.path.abspath(os.path.join(os.path.dirname(__file__), 'wide_logo_full.png'))
    
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 3100, 'height': 1500}, device_scale_factor=1)
        page.goto(f'file://{html_path}')
        # Wait a bit for font to load
        page.wait_for_timeout(500)
        page.locator('.wide-logo').screenshot(path=screenshot_path)
        browser.close()

    # Now resize to various scales
    scales = {
        '': (310, 150),
        '.scale-100': (310, 150),
        '.scale-125': (388, 188),
        '.scale-150': (465, 225),
        '.scale-200': (620, 300),
        '.scale-400': (1240, 600)
    }

    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'src-tauri', 'gen', 'windows', 'Assets'))
    os.makedirs(base_dir, exist_ok=True)

    img = Image.open(screenshot_path)
    for suffix, size in scales.items():
        resized = img.resize(size, Image.Resampling.LANCZOS)
        out_path = os.path.join(base_dir, f'Wide310x150Logo{suffix}.png')
        resized.save(out_path)
        print(f"Saved {out_path}")

if __name__ == '__main__':
    generate_logo()
