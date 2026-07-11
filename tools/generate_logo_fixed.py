import os
import sys
from playwright.sync_api import sync_playwright
from PIL import Image

def generate_logo():
    html_path = os.path.abspath(os.path.join(os.path.dirname(__file__), 'generate_logo_fixed.html'))
    screenshot_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'logo.png'))
    
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={'width': 1024, 'height': 1024}, device_scale_factor=1)
        page.goto(f'file://{html_path}')
        page.wait_for_timeout(500)
        page.locator('.logo').screenshot(path=screenshot_path, omit_background=True)
        browser.close()

    print(f"Saved {screenshot_path}")

    # Now generate standard Windows Assets from it except Wide
    img = Image.open(screenshot_path)
    
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'src-tauri', 'gen', 'windows', 'Assets'))
    os.makedirs(base_dir, exist_ok=True)
    
    # Required square assets for MSIX
    msix_squares = {
        'StoreLogo.png': 50,
        'StoreLogo.scale-100.png': 50,
        'StoreLogo.scale-125.png': 63,
        'StoreLogo.scale-150.png': 75,
        'StoreLogo.scale-200.png': 100,
        'StoreLogo.scale-400.png': 200,

        'Square150x150Logo.png': 150,
        'Square150x150Logo.scale-100.png': 150,
        'Square150x150Logo.scale-125.png': 188,
        'Square150x150Logo.scale-150.png': 225,
        'Square150x150Logo.scale-200.png': 300,
        'Square150x150Logo.scale-400.png': 600,

        'Square44x44Logo.png': 44,
        'Square44x44Logo.scale-100.png': 44,
        'Square44x44Logo.scale-125.png': 55,
        'Square44x44Logo.scale-150.png': 66,
        'Square44x44Logo.scale-200.png': 88,
        'Square44x44Logo.scale-400.png': 176,

        'Square44x44Logo.targetsize-16.png': 16,
        'Square44x44Logo.targetsize-24.png': 24,
        'Square44x44Logo.targetsize-32.png': 32,
        'Square44x44Logo.targetsize-48.png': 48,
        'Square44x44Logo.targetsize-256.png': 256,
        
        'Square44x44Logo.targetsize-16_altform-unplated.png': 16,
        'Square44x44Logo.targetsize-24_altform-unplated.png': 24,
        'Square44x44Logo.targetsize-32_altform-unplated.png': 32,
        'Square44x44Logo.targetsize-48_altform-unplated.png': 48,
        'Square44x44Logo.targetsize-256_altform-unplated.png': 256,

        'Square44x44Logo.targetsize-16_altform-lightunplated.png': 16,
        'Square44x44Logo.targetsize-24_altform-lightunplated.png': 24,
        'Square44x44Logo.targetsize-32_altform-lightunplated.png': 32,
        'Square44x44Logo.targetsize-48_altform-lightunplated.png': 48,
        'Square44x44Logo.targetsize-256_altform-lightunplated.png': 256,
    }

    for name, size in msix_squares.items():
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        out_path = os.path.join(base_dir, name)
        resized.save(out_path)
        print(f"Saved {out_path}")

if __name__ == '__main__':
    generate_logo()
