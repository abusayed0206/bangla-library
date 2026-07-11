import os
import sys
from PIL import Image, ImageDraw, ImageFont

def generate_logo(font_path, out_path):
    size = 1024
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    bg_green = "#0B3624"  
    red_color = "#A72E27" 
    gold_color = "#C39A3A"
    white_color = "#FFFFFF"

    # 1. Dark Green Circle
    draw.ellipse([20, 20, size-20, size-20], fill=bg_green)

    # 2. Function to draw a rotated rounded rectangle
    def draw_rounded_rect(im_size, width, height, radius, fill, angle):
        temp = Image.new("RGBA", (im_size, im_size), (0,0,0,0))
        tdraw = ImageDraw.Draw(temp)
        x0 = (im_size - width) / 2
        y0 = (im_size - height) / 2
        tdraw.rounded_rectangle([x0, y0, x0 + width, y0 + height], radius=radius, fill=fill)
        return temp.rotate(angle, resample=Image.Resampling.BICUBIC)

    # Draw gold star (larger)
    w_gold = 680
    r_gold = 60
    gold_sq1 = draw_rounded_rect(size, w_gold, w_gold, r_gold, gold_color, 0)
    gold_sq2 = draw_rounded_rect(size, w_gold, w_gold, r_gold, gold_color, 45)
    img.alpha_composite(gold_sq1)
    img.alpha_composite(gold_sq2)

    # Draw red star (smaller)
    b_width = 16
    w_red = w_gold - b_width * 2
    r_red = r_gold - b_width
    red_sq1 = draw_rounded_rect(size, w_red, w_red, r_red, red_color, 0)
    red_sq2 = draw_rounded_rect(size, w_red, w_red, r_red, red_color, 45)
    img.alpha_composite(red_sq1)
    img.alpha_composite(red_sq2)

    # 3. White Circle Stroke
    draw = ImageDraw.Draw(img)
    stroke_radius = 280
    cx, cy = size/2, size/2
    draw.ellipse(
        [cx - stroke_radius, cy - stroke_radius, cx + stroke_radius, cy + stroke_radius],
        outline=white_color,
        width=8
    )

    # 4. Text
    try:
        font_large = ImageFont.truetype(font_path, 160)
        font_small = ImageFont.truetype(font_path, 160)
        
        text1 = "বাংলা"
        text2 = "লাইব্রেরি"

        bbox1 = draw.textbbox((0, 0), text1, font=font_large)
        w1, h1 = bbox1[2] - bbox1[0], bbox1[3] - bbox1[1]
        
        bbox2 = draw.textbbox((0, 0), text2, font=font_small)
        w2, h2 = bbox2[2] - bbox2[0], bbox2[3] - bbox2[1]

        # calculate positions to center both lines
        total_h = h1 + h2 + 40
        y1 = cy - total_h / 2 - 20
        y2 = y1 + h1 + 40

        draw.text((cx - w1/2, y1), text1, font=font_large, fill=gold_color)
        draw.text((cx - w2/2, y2), text2, font=font_small, fill=white_color)

    except Exception as e:
        print(f"Error drawing text: {e}")

    img.save(out_path)
    print(f"Saved logo to {out_path}")

if __name__ == "__main__":
    font = r"d:\Github\bangla-library\src\fonts\Ekush-Regular.ttf"
    out = r"d:\Github\bangla-library\assets\logo\logo_1024.png"
    generate_logo(font, out)
