import os
import sys
from PIL import Image, ImageDraw, ImageFont

def generate_logos(font_path):
    if not os.path.exists(font_path):
        print(f"Error: Font file not found at {font_path}")
        sys.exit(1)
        
    out_dir = os.path.join(os.path.dirname(__file__), "..", "assets", "logo", "generated")
    os.makedirs(out_dir, exist_ok=True)
    
    sizes = [32, 128, 256, 512]
    bg_color = "#006A4E"
    accent_color = "#F42A41"
    text_color = "#FFF8F0"
    
    images = []
    
    for size in sizes:
        img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)
        
        # Draw background circle
        draw.ellipse([0, 0, size, size], fill=bg_color)
        
        # Draw accent arc
        arc_bbox = [size*0.1, size*0.1, size*0.9, size*0.9]
        draw.arc(arc_bbox, start=135, end=225, fill=accent_color, width=max(1, int(size*0.05)))
        
        # Draw text "বাং"
        try:
            # Render two lines of text
            font = ImageFont.truetype(font_path, int(size * 0.2))
            text = "বাংলা\nলাইব্রেরি"
            # Get bounding box for multiline text
            bbox = draw.multiline_textbbox((0, 0), text, font=font, align="center")
            w = bbox[2] - bbox[0]
            h = bbox[3] - bbox[1]
            
            x = (size - w) / 2
            y = (size - h) / 2
            draw.multiline_text((x, y), text, font=font, fill=text_color, align="center")
        except Exception as e:
            print(f"Warning: Could not render text for size {size}: {e}")
            
        img_path = os.path.join(out_dir, f"icon_{size}x{size}.png")
        img.save(img_path)
        print(f"Saved {img_path}")
        images.append(img)
        
        if size == 512:
            img.save(os.path.join(out_dir, "icon.png"))
            
    # Save .ico file
    ico_path = os.path.join(out_dir, "icon.ico")
    images[2].save(ico_path, format="ICO", sizes=[(s, s) for s in sizes])
    print(f"Saved {ico_path}")
    
if __name__ == "__main__":
    default_font = r"C:\Windows\Fonts\kalpurush.ttf"
    if len(sys.argv) > 1:
        default_font = sys.argv[1]
    
    print(f"Using font: {default_font}")
    generate_logos(default_font)
