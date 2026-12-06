# Run from the repo root: python3 scripts/fixtures/make-bog-lurker-pdf.py (needs Pillow, reportlab).
# Homebrew 2014-layout block as a "scanned" page with an invisible OCR text layer.
# The scan prints AC as "1A" (smudged); the text layer has the true 14 and a different
# swim speed, so the importer must fix one and ask about the other.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
src = open('tests/unit/fixtures/homebrew-bog-lurker-2014.txt').read().splitlines()
scan = [l.replace('Armor Class 14', 'Armor Class 1A') for l in src]
layer = [l.replace('swim 30 ft.', 'swim 20 ft.') for l in src]
DPI = 150; W, H = int(8.5 * DPI), int(11 * DPI)
img = Image.new('L', (W, H), 245); d = ImageDraw.Draw(img)
reg = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', 20)
bold = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 26)
x0, y0, lh = 150, 150, 30
d.rectangle([x0 - 30, y0 - 30, W - 120, y0 + lh * len(scan) + 30], outline=90, width=3)
for i, l in enumerate(scan):
    d.text((x0, y0 + i * lh), l, fill=30, font=bold if i == 0 else reg)
img = img.filter(ImageFilter.GaussianBlur(0.6))
img.save('/tmp/bog-lurker-page.png')
c = canvas.Canvas('tests/e2e/fixtures/bog-lurker-2014-scan.pdf', pagesize=letter)
c.drawImage('/tmp/bog-lurker-page.png', 0, 0, width=letter[0], height=letter[1])
t = c.beginText(); t.setTextRenderMode(3); t.setFont('Times-Roman', 9.6)
for i, l in enumerate(layer):
    y = letter[1] - (y0 + i * lh + 18) * 72 / DPI
    t.setTextOrigin(x0 * 72 / DPI, y); t.textLine(l)
c.drawText(t); c.save()
