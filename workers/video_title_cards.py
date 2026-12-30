"""Tarjetas tipográficas locales para apertura y dedicatoria de un homenaje."""
from pathlib import Path
import textwrap


def wrap_card_text(draw, text: str, font, max_width: int) -> str:
    """Ajusta por ancho real, incluso cuando una palabra es muy larga."""
    lines = []
    line = ""
    for word in " ".join(text.split()).split(" "):
        if not word:
            continue
        candidate = f"{line} {word}".strip()
        if draw.textlength(candidate, font=font) <= max_width:
            line = candidate
            continue
        if line:
            lines.append(line)
            line = ""
        for char in word:
            if line and draw.textlength(line + char, font=font) > max_width:
                lines.append(line)
                line = ""
            line += char
    if line:
        lines.append(line)
    return "\n".join(lines)


def dedication_pages(text: str) -> list[str]:
    """Divide dedicatorias largas en tarjetas legibles, conservando todo el texto."""
    clean = " ".join(text.split())
    return textwrap.wrap(clean, width=180, break_long_words=True, break_on_hyphens=False)


def write_title_card(text: str, destination: Path, *, dedication: bool = False) -> None:
    from PIL import Image, ImageDraw, ImageFont

    clean = " ".join(text.split())
    if not clean:
        raise ValueError("La tarjeta necesita texto.")
    canvas = Image.new("RGB", (1280, 720), "#182923")
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((42, 38, 1238, 682), radius=24, outline="#A98A60", width=2)
    small = ImageFont.truetype("DejaVuSans.ttf", 23)
    label = ImageFont.truetype("DejaVuSans.ttf", 26)
    draw.text((640, 105), "INMEMORI", font=small, fill="#E8C99F", anchor="mm")
    draw.text((640, 185), "Dedicatoria" if dedication else "Una historia de", font=label,
              fill="#E8C99F", anchor="mm")
    draw.line((545, 595, 735, 595), fill="#A98A60", width=2)

    for size in range(62 if not dedication else 48, 23, -2):
        font = ImageFont.truetype("DejaVuSerif.ttf", size)
        wrapped = wrap_card_text(draw, clean, font, 1040)
        box = draw.multiline_textbbox((0, 0), wrapped, font=font, spacing=12, align="center")
        if box[3] - box[1] <= 320:
            break
    else:
        # Conserva la tarjeta legible incluso si el texto recibido es excepcionalmente largo.
        font = ImageFont.truetype("DejaVuSerif.ttf", 24)
        wrapped = wrap_card_text(draw, clean, font, 1040)
        box = draw.multiline_textbbox((0, 0), wrapped, font=font, spacing=12, align="center")
    y = 385 - (box[3] - box[1]) / 2 - box[1]
    draw.multiline_text((640, y), wrapped, font=font, fill="#F6F1E8", anchor="ma", spacing=12, align="center")
    canvas.save(destination, "PNG")
