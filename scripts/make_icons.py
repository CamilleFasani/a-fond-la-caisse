"""Génère les icônes de l'appli (PNG) à partir des couleurs du logo Capello'Bulles.
Usage : python3 scripts/make_icons.py  (depuis la racine du projet)"""
from PIL import Image, ImageDraw

VERT, JAUNE, ROSE, BLEU, VIOLET, ORANGE = "#0c4739", "#dddc00", "#e585cf", "#4294e5", "#a7459f", "#ffb522"
S = 1024  # on dessine en grand puis on réduit : bords plus lisses


def dessin(arrondi):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, S - 1, S - 1), radius=arrondi, fill=VERT)
    # anse de la tasse, puis le bol (demi-ellipse blanche)
    d.ellipse((140, 575, 330, 765), outline="white", width=44)
    d.pieslice((220, 330, 840, 850), 0, 180, fill="white")
    d.rounded_rectangle((205, 570, 855, 600), radius=15, fill="white")
    # les bulles
    for x, y, r, c in [(610, 410, 95, JAUNE), (430, 330, 62, ROSE), (745, 260, 50, BLEU),
                       (560, 215, 36, VIOLET), (385, 470, 40, ORANGE), (800, 420, 32, JAUNE),
                       (660, 140, 26, ROSE), (470, 160, 20, BLEU), (300, 360, 18, VIOLET)]:
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    return img


arrondie = dessin(220)   # icône "classique"
pleine = dessin(0)       # icône "maskable" : Android découpe lui-même la forme
for taille in (512, 192):
    arrondie.resize((taille, taille), Image.LANCZOS).save(f"assets/icon-{taille}.png")
pleine.resize((512, 512), Image.LANCZOS).save("assets/icon-maskable-512.png")
pleine.resize((180, 180), Image.LANCZOS).convert("RGB").save("assets/apple-touch-icon.png")
arrondie.resize((48, 48), Image.LANCZOS).save("assets/favicon.png")

print("ok")
