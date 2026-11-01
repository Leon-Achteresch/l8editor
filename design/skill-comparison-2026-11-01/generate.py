"""Rebuild the standalone design study. Python standard library only."""

from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SCREENS = {"settings": "Einstellungen", "addons": "Add-ons", "projects": "Projekte", "login": "Login"}
CONCEPTS = [
    dict(id="studio", name="Studio", skill="impeccable", mode="dark",
         idea="Vertraute Desktop-Struktur. Präzise Zeilen, klare Gruppen und eine große Vorschau statt verschachtelter Karten.",
         tradeoff="Die stärkste Ausgangsbasis für den täglichen Editor. Bewusst wenig visuelle Inszenierung.",
         structure="Seitenleiste + Arbeitsfläche", recommendation=True),
    dict(id="cutroom", name="Cutroom", skill="design-taste-frontend", mode="black",
         idea="Ein digitaler Schneideraum. Projekte als Kontaktbogen, Einstellungen als Arbeitsblatt, Werkzeuge mit sichtbarem Schnittverlauf.",
         tradeoff="Stark für lange Schnittsessions. Die dunkle Oberfläche braucht einen gleichwertigen hellen Modus.",
         structure="Kontaktbogen + Filmstreifen", recommendation=True),
    dict(id="frame", name="Frame", skill="frontend-design", mode="light",
         idea="Die Arbeit ist das Interface. Große Kompositionsbilder, eine zurückhaltende Navigation und Details erst bei Auswahl.",
         tradeoff="Gut zum visuellen Wiederfinden. Bei vielen Projekten zusätzlich eine kompakte Liste anbieten.",
         structure="Bildbibliothek + Detailspalte", recommendation=False),
    dict(id="quiet", name="Quiet", skill="baseline-ui", mode="light",
         idea="Nur das Nötige. Ein kompakter Projektwechsler, ein Einstellungsfenster und ein Werkzeug ohne Katalog-Navigation.",
         tradeoff="Sehr schnell und leicht zu lernen. Bietet weniger Überblick bei umfangreichen Bibliotheken.",
         structure="Kompaktes Fenster + kurze Listen", recommendation=False),
    dict(id="workbench", name="Workbench", skill="ui-ux-pro-max", mode="dark",
         idea="Der Editor bleibt sichtbar. Einstellungen und Werkzeuge docken rechts an; Projekte öffnen sich in einer unteren Ablage.",
         tradeoff="Erhält den Arbeitskontext. Auf kleineren Fenstern muss der Inspector die Arbeitsfläche ersetzen.",
         structure="Angedockter Inspector + Ablage", recommendation=False),
    dict(id="index", name="Index", skill="web-design-guidelines", mode="light",
         idea="Finden vor Navigieren. Flache Listen, sauber ausgerichtete Metadaten und kurze Wege über die bestehende Befehlssuche.",
         tradeoff="Gut für Tastatur und große Bestände. Visuell weniger ausdrucksstark als Frame oder Cutroom.",
         structure="Suchbare Listen + Metadaten", recommendation=False),
    dict(id="folio", name="Folio", skill="visual-design-foundations", mode="paper",
         idea="Eine Arbeitsmappe für Motion Design. Klare Typohierarchie, breite Zeilen und Projekte nach Bearbeitungsdatum.",
         tradeoff="Ruhig und gut lesbar. Die größere Typografie zeigt weniger Einträge gleichzeitig.",
         structure="Chronologische Mappe + Abschnitte", recommendation=False),
    dict(id="flow", name="Flow", skill="interaction-design", mode="dark",
         idea="Ergebnis und Eingabe stehen nebeneinander. Ein fester Vorschauplatz verbindet Projekte, Werkzeug und Einstellungen.",
         tradeoff="Änderungen werden leichter nachvollziehbar. Eine große Vorschau ist nicht für jede Einstellung hilfreich.",
         structure="Stabile Vorschau + Kontextspalte", recommendation=True),
    dict(id="focus", name="Focus", skill="responsive-design", mode="light",
         idea="Eine Aufgabe pro Ansicht. Stapelbare Abschnitte und breite Zeilen funktionieren auch in schmalen Editorfenstern.",
         tradeoff="Am besten für kleine Fenster. Auf großen Displays lässt die reduzierte Breite Platz ungenutzt.",
         structure="Einspaltig + adaptive Navigation", recommendation=False),
    dict(id="precision", name="Precision", skill="design-system-patterns", mode="dark",
         idea="Ein durchgängiger Werkzeugkasten. Gleiche Raster, Felder und Statuszeilen in allen vier Ansichten.",
         tradeoff="Konsistent und erweiterbar. Die höhere Informationsdichte eignet sich eher für erfahrene Nutzer.",
         structure="Dichtes Raster + Eigenschaften", recommendation=False),
]

PALETTES = {
    "dark": dict(bg="#101112", panel="#191b1d", inset="#222528", ink="#f3f4f4", muted="#a6abb1", line="#34383d", accent="#e4f222", onaccent="#101112"),
    "black": dict(bg="#000000", panel="#111111", inset="#2a2a2a", ink="#f4f4f4", muted="#b4b4b4", line="#282828", accent="#e4f222", onaccent="#08090a"),
    "light": dict(bg="#ffffff", panel="#f4f5f6", inset="#e9ebee", ink="#151719", muted="#626971", line="#d9dde1", accent="#e4f222", onaccent="#101112"),
    "paper": dict(bg="#f6f6f2", panel="#eeefea", inset="#e2e4dd", ink="#20251e", muted="#61675d", line="#cfd3c9", accent="#e4f222", onaccent="#101112"),
}


def rect(x, y, w, h, fill, r=0, stroke=None):
    edge = f' stroke="{stroke}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{edge}/>'


def text(x, y, value, p, size=14, weight=400, color=None, anchor="start", serif=False):
    family = "Georgia,serif" if serif else "Inter,Arial,sans-serif"
    return f'<text x="{x}" y="{y}" fill="{color or p["ink"]}" font-size="{size}" font-weight="{weight}" font-family="{family}" text-anchor="{anchor}">{escape(str(value))}</text>'


def line(x1, y1, x2, y2, p, color=None):
    return f'<path d="M{x1} {y1}H{x2}" stroke="{color or p["line"]}"/>' if y1 == y2 else f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{color or p["line"]}"/>'


def icon(x, y, name, p, size=17, color=None):
    paths = {
        "grid": '<rect x="2" y="2" width="7" height="7" rx="1"/><rect x="13" y="2" width="7" height="7" rx="1"/><rect x="2" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
        "film": '<rect x="2" y="3" width="19" height="16" rx="2"/><path d="M7 3v16M17 3v16M2 8h5m-5 6h5m10-6h4m-4 6h4"/>',
        "settings": '<path d="M3 5h18M3 11h18M3 18h18"/><circle cx="8" cy="5" r="2"/><circle cx="16" cy="11" r="2"/><circle cx="10" cy="18" r="2"/>',
        "search": '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
        "folder": '<path d="M2 6h7l2 3h10l-3 11H2zM2 6V3h7l3 3h7v3"/>',
        "cut": '<circle cx="5" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><path d="m7 7 13 13M7 16 20 3"/>',
        "check": '<path d="m4 11 5 5L20 5"/>',
        "arrow": '<path d="M4 12h15m-5-5 5 5-5 5"/>',
        "plus": '<path d="M12 3v18M3 12h18"/>',
        "close": '<path d="m5 5 14 14M5 19 19 5"/>',
        "play": '<path d="m8 4 12 8-12 8z"/>',
    }
    return f'<g transform="translate({x} {y}) scale({size / 24})" fill="none" stroke="{color or p["muted"]}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">{paths[name]}</g>'


def control(x, y, w, label, p, primary=False, h=34):
    fill = p["accent"] if primary else p["panel"]
    return rect(x, y, w, h, fill, 6) + text(x+w/2, y+h/2+4.5, label, p, 13, 550, p["onaccent"] if primary else None, "middle")


def field(x, y, w, label, value, p):
    return text(x, y, label, p, 12, 500, p["muted"]) + rect(x, y+10, w, 36, p["panel"], 5, p["line"]) + text(x+12, y+33, value, p, 13)


def status(x, y, label, p):
    return icon(x, y-13, "check", p, 16) + text(x+23, y, label, p, 12, color=p["muted"])


def setting_rows(x, y, w, p, compact=False):
    pitch = 48 if compact else 58
    rows = [("Erscheinungsbild", "Dunkel" if p["bg"] in ["#101112", "#000000"] else "Hell"), ("App-Version", "0.8.0 · Beispiel"), ("Updates", "Beim Start prüfen"), ("Systemstatus", "Alle Dienste verfügbar")]
    out = ""
    for i, (label, value) in enumerate(rows):
        yy=y+i*pitch
        out += text(x, yy+23, label, p, 14, 500)
        out += text(x+w-12, yy+23, value, p, 12, color=p["muted"], anchor="end")
        out += line(x, yy+pitch-1, x+w, yy+pitch-1, p)
    return out


def theme_tiles(x, y, w, p):
    out=""
    for i, (label, bg, fg) in enumerate([("Hell", "#fafafa", "#35383b"), ("Dunkel", "#151719", "#c7cbcf"), ("System", p["panel"], p["ink"]) ]):
        tw=(w-24)/3; xx=x+i*(tw+12)
        out += rect(xx,y,tw,92,p["panel"],7,p["line"])
        out += rect(xx+9,y+9,tw-18,48,bg,3)
        out += rect(xx+15,y+15,14,35,fg,2)
        out += rect(xx+35,y+16,tw-56,7,fg,1)
        out += rect(xx+35,y+29,tw-56,20,fg,1)
        out += text(xx+tw/2,y+77,label,p,12,500,anchor="middle")
    return out


def movie(x, y, w, h, p, title="MOVE", variant=0):
    # Deliberately geometric motion-composition samples, not stock photographs.
    out=rect(x,y,w,h,p["inset"],4)
    if variant%3 == 0:
        out+=rect(x+w*.09,y+h*.13,w*.8,h*.74,p["bg"],0)
        out+=text(x+w*.15,y+h*.6,title,p,max(16,min(w*.17,h*.4)),650,color=p["ink"])
        out+=rect(x+w*.15,y+h*.73,w*.24,max(3,h*.025),p["accent"])
    elif variant%3 == 1:
        out+=f'<circle cx="{x+w*.5}" cy="{y+h*.47}" r="{min(w,h)*.31}" fill="none" stroke="{p["ink"]}" stroke-width="{max(2,h*.035)}"/>'
        out+=rect(x+w*.49,y+h*.19,w*.26,h*.54,p["accent"],2)
        out+=text(x+w*.12,y+h*.83,"Motion studies",p,max(11,w*.06),500)
    else:
        for i in range(4):out+=rect(x+w*(.12+i*.19),y+h*(.17+i*.1),w*.14,h*.44,p["ink"] if i<3 else p["accent"],1)
    return out


def timeline(x,y,w,p):
    out=text(x,y,"Text Match Cut",p,12,500)+text(x+w,y,"00:03.00",p,12,color=p["muted"],anchor="end")
    for i in range(7):
        ww=(w-24)/7
        out+=rect(x+i*(ww+4),y+14,ww,32,p["inset"],3)
        out+=text(x+i*(ww+4)+ww/2,y+35,"move",p,11,500,anchor="middle")
    out+=line(x+w*.32,y+9,x+w*.32,y+52,p,p["accent"])
    return out


def project_rows(x,y,w,p,large=False,meta=True,limit=3,offset=0):
    pitch=78 if large else 62
    out=""
    for i,(name,when,detail) in enumerate([("Motion Studies","Heute, 14:32","4 Kompositionen"),("Launch Film","Gestern","3 Kompositionen"),("Type Experiments","28. Oktober","6 Kompositionen")][offset:offset+limit]):
        yy=y+i*pitch
        out+=movie(x,yy+5,78 if large else 62,48 if large else 40,p,"MOVE",i+offset)
        out+=text(x+(94 if large else 78),yy+24,name,p,15 if large else 14,550)
        out+=text(x+(94 if large else 78),yy+44,detail,p,12,color=p["muted"])
        if meta:out+=text(x+w,yy+27,when,p,12,color=p["muted"],anchor="end")
        out+=line(x,yy+pitch-3,x+w,yy+pitch-3,p)
    return out


def addon_form(x,y,w,p,compact=False):
    out=field(x,y,w,"Text","we move forward",p)
    out+=field(x,y+67,w*.55-6,"Ankerwort","move",p)
    out+=field(x+w*.55+6,y+67,w*.45-6,"Schnitte","7",p)
    if not compact:
        out+=field(x,y+134,w*.55-6,"Dauer","3,0 s",p)
        out+=field(x+w*.55+6,y+134,w*.45-6,"Format","1920 × 1080",p)
    return out


def shell(p,screen):
    out=rect(0,0,960,620,p["bg"],10)
    out+=rect(0,0,960,42,p["panel"],0)
    out+=text(17,27,"l8",p,22,600)+text(57,26,"Arbeitsbereich",p,12,color=p["muted"])
    out+=text(165,26,"/",p,12,color=p["muted"])+text(183,26,SCREENS[screen],p,12,500)
    out+=rect(596,9,247,25,p["bg"],5)+icon(606,14,"search",p,15)+text(630,26,"Befehle suchen …",p,11,color=p["muted"])
    out+=text(820,26,"⌘ K",p,10,color=p["muted"])+icon(908,12,"settings",p,18)
    out+=line(0,42,960,42,p)+line(48,42,48,620,p)
    for i,name in enumerate(["grid","folder","film","settings"]):out+=icon(15,66+i*45,name,p,19,color=p["ink"] if i==0 else None)
    out+=f'<circle cx="24" cy="592" r="10" fill="{p["inset"]}"/>'+text(24,596,"L",p,10,500,anchor="middle")
    return out


def heading(x,y,title,subtitle,p,serif=False):
    return text(x,y,title,p,28,550,serif=serif)+text(x,y+27,subtitle,p,13,color=p["muted"])


def sidebar(p,screen,x=72,y=85):
    out=text(x,y,"Arbeitsbereich",p,12,500,color=p["muted"])
    for i,key in enumerate(["projects","addons","settings"]):
        yy=y+24+i*38
        if key==screen:out+=rect(x-8,yy-17,158,32,p["panel"],6)
        out+=text(x,yy+3,SCREENS[key],p,14,550 if key==screen else 400,color=p["ink"] if key==screen else p["muted"])
    return out


def login(c,p):
    kind=c["id"]; out=""
    if kind=="cutroom":
        for i in range(3):out+=movie(84+i*282,83,268,196,p,"MOVE",i)
        out+=text(84,341,"Anmelden",p,30,550)+text(84,372,"Dein Arbeitsbereich für Motion Design.",p,14,color=p["muted"])
        out+=field(84,419,528,"E-Mail","leon@studio.de",p)+control(634,429,282,"Mit E-Mail fortfahren",p,False,36)
        out+=text(84,526,"Konto erstellen",p,13)+text(916,526,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"],anchor="end")
        return out
    if kind=="workbench":
        out+=editor_background(p)+rect(550,65,362,520,p["bg"],6,p["line"])
        out+=text(574,111,"Anmelden",p,24,550)+text(574,146,"Deinen Arbeitsbereich verbinden.",p,13,color=p["muted"])
        out+=field(574,213,314,"E-Mail","leon@studio.de",p)+control(574,295,314,"Mit E-Mail fortfahren",p,True,40)
        out+=text(574,389,"Konto erstellen",p,13)+text(574,550,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"])
        return out
    if kind=="precision":
        out+=text(92,113,"Konto",p,24,550)+line(92,141,916,141,p)
        out+=text(92,213,"Arbeitsbereich",p,14,550)+text(92,241,"L8 Editor",p,13,color=p["muted"])
        out+=text(92,365,"Zugang",p,14,550)+text(92,393,"Mit deinem Konto fortfahren.",p,13,color=p["muted"])
        out+=text(426,213,"Anmelden",p,20,550)+field(426,268,444,"E-Mail","leon@studio.de",p)
        out+=control(426,340,444,"Mit E-Mail fortfahren",p,True,40)+line(426,418,870,418,p)
        out+=text(426,455,"Konto erstellen",p,13)+text(426,536,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"])
        return out
    if kind=="focus":
        out+=text(252,155,"Anmelden",p,28,550)+text(252,194,"Dein Arbeitsbereich für Motion Design.",p,14,color=p["muted"])
        out+=text(252,247,"Anmelden",p,14,550)+text(378,247,"Konto erstellen",p,14,color=p["muted"])+line(252,265,752,265,p)
        out+=field(252,313,500,"E-Mail","leon@studio.de",p)+control(252,389,500,"Mit E-Mail fortfahren",p,True,44)
        out+=text(252,510,"Datenschutz    Nutzungsbedingungen",p,12,color=p["muted"])
        return out
    if kind=="index":
        out+=heading(90,109,"Anmelden","Zugang zu deinem Arbeitsbereich",p)+line(90,166,912,166,p)
        out+=text(90,237,"Konto",p,14,550)+text(90,265,"Mit E-Mail fortfahren.",p,13,color=p["muted"])
        out+=field(410,235,502,"E-Mail","leon@studio.de",p)+control(410,314,502,"Mit E-Mail fortfahren",p,True,40)
        out+=line(90,410,912,410,p)+text(90,454,"Neu bei L8?",p,13,color=p["muted"])+text(410,454,"Konto erstellen",p,14,500)
        out+=text(90,552,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"])
        return out
    if kind=="folio":
        out+=text(92,180,"Dein Studio.",p,48,500,serif=True)+text(92,216,"L8 Editor für Motion Design.",p,15,color=p["muted"])
        out+=movie(92,278,363,206,p,"MOVE",2)+line(495,109,495,544,p)
        out+=text(541,180,"Anmelden",p,30,500,serif=True)+field(541,259,342,"E-Mail","leon@studio.de",p)
        out+=control(541,337,342,"Mit E-Mail fortfahren",p,True,40)+text(541,438,"Konto erstellen",p,13)
        out+=text(541,526,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"])
        return out
    if kind=="quiet":
        x,y,w=336,142,330
        if kind=="quiet":out+=rect(x-32,y-35,w+64,386,p["panel"],12)
        out+=text(x,y,"l8",p,38,600)+text(x,y+58,"Anmelden",p,26,550)
        out+=text(x,y+86,"Dein Arbeitsbereich wartet.",p,14,color=p["muted"])
        out+=field(x,y+132,w,"E-Mail","leon@studio.de",p)
        out+=control(x,y+204,w,"Mit E-Mail fortfahren",p,True,40)
        out+=text(x+w/2,y+274,"Konto erstellen",p,13,color=p["muted"],anchor="middle")
        out+=text(x+w/2,y+306,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"],anchor="middle")
        return out
    left=kind in ["studio","workbench","precision"]
    xx=94 if left else 570; artx=486 if left else 76
    out+=text(xx,154,"Anmelden",p,30,550,serif=kind=="folio")
    out+=text(xx,185,"Weiter an deiner nächsten Szene.",p,14,color=p["muted"])
    out+=field(xx,238,296,"E-Mail","leon@studio.de",p)
    out+=control(xx,315,296,"Mit E-Mail fortfahren",p,True,40)
    out+=text(xx,392,"Noch kein Konto? Konto erstellen",p,12,color=p["muted"])
    out+=text(xx,523,"Datenschutz    Nutzungsbedingungen",p,11,color=p["muted"])
    out+=movie(artx,95,394,340,p,"MOVE",1 if kind=="frame" else 0)
    out+=text(artx,464,"Motion Studies",p,17,550)+text(artx,490,"Eine Komposition. Viele Möglichkeiten.",p,13,color=p["muted"])
    return out


def studio(screen,p):
    out=sidebar(p,screen)+line(248,70,248,581,p)
    x,w=282,638
    if screen=="settings":
        out+=heading(x,105,"Einstellungen","Deine App. Dein Arbeitsfluss.",p)
        out+=text(x,185,"Darstellung",p,15,550)+theme_tiles(x,202,w,p)
        out+=text(x,338,"App & Updates",p,15,550)+setting_rows(x,353,w,p,True)
        out+=status(x,590,"Änderungen werden automatisch übernommen",p)
    elif screen=="addons":
        out+=heading(x,105,"Text Match Cut","Ein Wort als Anker. Neue Ausschnitte mit jedem Schnitt.",p)
        out+=movie(x,160,w,218,p,"move")+text(x,403,"Vorschau · 7 Schnitte in 3,0 s",p,12,color=p["muted"])
        out+=addon_form(x,437,w-190,p,True)+control(760,508,160,"Komposition erstellen",p,True)
    else:
        out+=heading(x,105,"Projekte","Zuletzt geöffnet",p)+control(782,82,138,"Neues Projekt",p,True)
        out+=movie(x,162,350,197,p,"MOVE")+text(657,192,"Motion Studies",p,22,550)
        out+=text(657,222,"4 Kompositionen",p,13,color=p["muted"])+status(657,252,"Zuletzt heute geöffnet",p)
        out+=control(657,305,150,"Projekt öffnen",p)
        out+=text(x,406,"Weitere Projekte",p,14,550)+project_rows(x,423,w,p,offset=1,limit=2)
    return out


def cutroom(screen,p):
    x,w=84,832
    out=heading(x,100,SCREENS[screen],"Motion Studies" if screen=="addons" else "Arbeitsbereich",p)
    if screen=="projects":
        out+=control(777,78,139,"Neues Projekt",p)
        for i,(name,detail) in enumerate([("Motion Studies","Heute · 4 Kompositionen"),("Launch Film","Gestern · 3 Kompositionen"),("Type Experiments","28. Okt. · 6 Kompositionen")]):
            xx=x+i*282
            out+=movie(xx,170,268,208,p,"MOVE",i)+text(xx,412,name,p,18,550)+text(xx,440,detail,p,12,color=p["muted"])
        out+=line(x,488,916,488,p)+text(x,528,"Öffnen …",p,14,500)+text(916,528,"Lokale Projekte",p,12,color=p["muted"],anchor="end")
    elif screen=="settings":
        out+=text(x,184,"Darstellung",p,18,550)+text(x,213,"Für lange Schnittsessions.",p,13,color=p["muted"])
        out+=theme_tiles(374,163,542,p)
        out+=line(x,292,916,292,p)+text(x,337,"App & Updates",p,18,550)
        out+=setting_rows(374,314,542,p)+status(x,588,"Automatisch gespeichert",p)
    else:
        out+=text(x,171,"Text Match Cut",p,21,550)+addon_form(x,217,290,p)
        out+=movie(405,163,511,291,p,"move")+timeline(405,483,511,p)
        out+=control(x,507,290,"Komposition erstellen",p)
    return out


def frame(screen,p):
    out=heading(84,102,SCREENS[screen],"Dein Studio im Überblick.",p)
    if screen=="projects":
        out+=control(770,79,146,"Neues Projekt",p,True)
        out+=movie(84,163,548,316,p,"MOVE",1)
        out+=text(84,520,"Motion Studies",p,24,550)+text(84,548,"Heute geöffnet · 4 Kompositionen",p,13,color=p["muted"])
        out+=text(664,181,"Weitere Projekte",p,14,550)
        out+=project_rows(664,201,250,p,meta=False,offset=1,limit=2)
        out+=text(664,459,"Aktuelles Projekt",p,12,color=p["muted"])+text(664,488,"Motion Studies",p,18,550)
        out+=control(664,518,250,"Projekt öffnen",p)
    elif screen=="settings":
        out+=theme_tiles(84,170,548,p)+text(84,314,"App & Updates",p,17,550)+setting_rows(84,334,548,p)
        out+=rect(665,163,251,387,p["panel"],10)+text(689,199,"Dein Arbeitsbereich",p,17,550)
        out+=movie(689,220,203,155,p,"MOVE",1)+text(689,411,"Vorschau",p,13,500)
        out+=text(689,437,"Erscheinungsbild: Hell",p,12,color=p["muted"])
    else:
        out+=movie(84,164,548,309,p,"move",0)+timeline(84,505,548,p)
        out+=text(664,184,"Text Match Cut",p,19,550)+addon_form(664,230,252,p)
        out+=control(664,527,252,"Komposition erstellen",p,True)
    return out


def editor_background(p):
    out=rect(72,65,190,322,p["panel"],6)+text(88,93,"Motion Studies",p,13,550)
    for i,name in enumerate(["Kompositionen","Main Sequence","Type Study","Lower Third"]):out+=text(88,134+i*36,name,p,12,color=p["muted"])
    out+=movie(279,65,633,322,p,"MOVE",0)
    out+=rect(72,405,840,180,p["panel"],6)+timeline(91,437,800,p)
    for i in range(2):out+=rect(92,506+i*26,600-i*90,19,p["inset"],3)
    return out


def quiet(screen,p):
    out='<g opacity="0.16">'+editor_background(p)+'</g>'+rect(220,86,568,460,p["panel"],12)
    out+=text(248,125,SCREENS[screen],p,21,550)+icon(747,107,"close",p,18)
    out+=line(220,146,788,146,p)
    if screen=="settings":
        out+=text(248,182,"Darstellung",p,13,550)+theme_tiles(248,198,512,p)
        out+=setting_rows(248,307,512,p,True)+text(248,527,"Automatisch gespeichert",p,11,color=p["muted"])
    elif screen=="projects":
        out+=rect(248,166,512,34,p["bg"],5)+icon(258,175,"search",p,16)+text(285,189,"Projekte suchen …",p,12,color=p["muted"])
        out+=project_rows(248,219,512,p)+control(248,465,181,"Projekt öffnen …",p)+control(579,465,181,"Neues Projekt",p,True)
    else:
        out+=text(248,180,"Text Match Cut",p,17,550)+movie(248,198,512,133,p,"move")
        out+=addon_form(248,360,320,p,True)+control(589,440,171,"Erstellen",p,True)
    return out


def workbench(screen,p):
    out=editor_background(p)
    if screen=="projects":
        out+=rect(72,304,840,281,p["bg"],9,p["line"])+text(94,340,"Projekte",p,20,550)+control(744,318,146,"Neues Projekt",p,True)
        out+=project_rows(94,365,796,p)
    else:
        out+=rect(550,65,362,520,p["bg"],6,p["line"])+text(574,100,SCREENS[screen],p,20,550)
        if screen=="settings":
            out+=theme_tiles(574,133,314,p)+setting_rows(574,246,314,p,True)
            out+=status(574,555,"Direkt übernommen",p)
        else:
            out+=text(574,144,"Text Match Cut",p,17,550)+addon_form(574,189,314,p)
            out+=timeline(574,418,314,p)+control(574,521,314,"Komposition erstellen",p,True)
    return out


def index(screen,p):
    out=heading(90,101,SCREENS[screen],"Arbeitsbereich",p)
    out+=rect(90,157,822,42,p["panel"],6)+icon(104,170,"search",p,17)
    query={"settings":"Einstellungen finden …","projects":"Projekte suchen …","addons":"Werkzeuge finden …"}[screen]
    out+=text(134,184,query,p,14,color=p["muted"])+text(892,184,"⌘ K",p,12,color=p["muted"],anchor="end")
    if screen=="projects":
        out+=control(768,78,144,"Neues Projekt",p,True)
        for x,label in [(90,"Projekt"),(484,"Kompositionen"),(682,"Geöffnet"),(842,"Datei")]:out+=text(x,245,label,p,12,color=p["muted"])
        for i,(name,count,when) in enumerate([("Motion Studies",4,"Heute, 14:32"),("Launch Film",3,"Gestern"),("Type Experiments",6,"28. Oktober")]):
            yy=278+i*77;out+=line(90,yy-18,912,yy-18,p)+icon(90,yy,"folder",p,20)
            out+=text(127,yy+15,name,p,15,550)+text(568,yy+15,count,p,14,anchor="end")+text(682,yy+15,when,p,13,color=p["muted"])+text(842,yy+15,".l8",p,13,color=p["muted"])
        out+=text(90,557,"3 lokale Projekte",p,12,color=p["muted"])
    elif screen=="settings":
        out+=text(90,250,"App & Updates",p,16,550)+setting_rows(90,270,822,p)
        out+=control(90,530,190,"Nach Updates suchen",p)+status(690,552,"Aktueller Stand",p)
    else:
        out+=text(90,246,"Verfügbares Werkzeug",p,12,color=p["muted"])+line(90,262,912,262,p)
        out+=icon(90,287,"cut",p,22)+text(131,302,"Text Match Cut",p,19,550)
        out+=text(131,330,"Ein Wort als Anker. Neue Ausschnitte mit jedem Schnitt.",p,13,color=p["muted"])
        out+=addon_form(131,384,411,p,True)+movie(578,287,334,188,p,"move")
        out+=control(578,503,334,"Komposition erstellen",p,True)
    return out


def folio(screen,p):
    out=heading(91,111,SCREENS[screen],"L8 Editor / Arbeitsbereich",p,True)
    out+=line(91,164,911,164,p)
    if screen=="projects":
        out+=control(765,88,146,"Neues Projekt",p,True)
        out+=text(91,213,"Heute",p,20,550,serif=True)+movie(289,190,275,170,p,"MOVE",0)
        out+=text(594,224,"Motion Studies",p,23,500,serif=True)+text(594,253,"4 Kompositionen",p,13,color=p["muted"])+text(594,282,"Zuletzt geöffnet um 14:32",p,12,color=p["muted"])
        out+=line(91,394,911,394,p)+text(91,439,"Diese Woche",p,20,550,serif=True)+project_rows(289,412,622,p,large=True,limit=2,offset=1)
    elif screen=="settings":
        out+=text(91,221,"Darstellung",p,21,500,serif=True)+theme_tiles(351,196,560,p)
        out+=line(91,323,911,323,p)+text(91,374,"App & Updates",p,21,500,serif=True)+setting_rows(351,346,560,p)
    else:
        out+=text(91,220,"Text Match Cut",p,26,500,serif=True)
        out+=text(91,250,"Ein Wort bleibt. Der Ausschnitt wechselt.",p,13,color=p["muted"])
        out+=addon_form(91,311,299,p)+control(91,534,299,"Komposition erstellen",p,True)
        out+=movie(429,194,482,271,p,"move")+timeline(429,506,482,p)
    return out


def flow(screen,p):
    out=movie(77,83,531,305,p,"move" if screen=="addons" else "MOVE")
    out+=text(77,426,"Text Match Cut" if screen=="addons" else "Motion Studies",p,21,550)
    out+=text(77,454,"Vorschau" if screen=="settings" else "1920 × 1080 · 30 fps",p,13,color=p["muted"])
    out+=timeline(77,501,531,p)+line(635,70,635,581,p)
    x,w=662,254
    out+=text(x,105,SCREENS[screen],p,23,550)
    if screen=="settings":
        out+=text(x,152,"Darstellung",p,14,550)+theme_tiles(x,171,w,p)
        out+=setting_rows(x,288,w,p,True)+status(x,558,"Direkt übernommen",p)
    elif screen=="addons":
        out+=text(x,153,"Text Match Cut",p,16,550)+addon_form(x,201,w,p)
        out+=text(x,447,"7 Schnitte · 3,0 s",p,13,color=p["muted"])+control(x,518,w,"Komposition erstellen",p,True)
    else:
        out+=text(x,155,"Zuletzt geöffnet",p,12,color=p["muted"])+project_rows(x,177,w,p,meta=False)
        out+=control(x,440,w,"Projekt öffnen …",p)+control(x,492,w,"Neues Projekt",p,True)
    return out


def focus(screen,p):
    x,w=232,560
    out=heading(x,109,SCREENS[screen],"Arbeitsbereich",p)
    out+=text(x,172,"Projekte",p,13,550 if screen=="projects" else 400,color=p["ink"] if screen=="projects" else p["muted"])
    out+=text(x+100,172,"Add-ons",p,13,550 if screen=="addons" else 400,color=p["ink"] if screen=="addons" else p["muted"])
    out+=text(x+194,172,"Einstellungen",p,13,550 if screen=="settings" else 400,color=p["ink"] if screen=="settings" else p["muted"])
    out+=line(x,191,x+w,191,p)
    if screen=="projects":
        out+=project_rows(x,217,w,p,large=True)+control(x,507,267,"Projekt öffnen …",p)+control(x+283,507,277,"Neues Projekt",p,True,40)
    elif screen=="settings":
        out+=text(x,232,"Darstellung",p,16,550)+theme_tiles(x,248,w,p)
        out+=setting_rows(x,358,w,p,True)
    else:
        out+=text(x,232,"Text Match Cut",p,19,550)+movie(x+305,214,255,144,p,"move")
        out+=addon_form(x,278,275,p)+control(x,527,w,"Komposition erstellen",p,True,40)
    return out


def precision(screen,p):
    out=sidebar(p,screen)+line(248,67,248,583,p)+text(276,99,SCREENS[screen],p,21,550)
    out+=line(276,122,918,122,p)
    if screen=="projects":
        out+=control(776,76,142,"Neues Projekt",p,True)
        out+=text(276,159,"Projekt",p,12,color=p["muted"])+text(653,159,"Geöffnet",p,12,color=p["muted"],anchor="end")
        out+=project_rows(276,176,378,p,meta=False)
        out+=line(679,142,679,580,p)+movie(701,150,217,144,p,"MOVE")
        for i,(label,value) in enumerate([("Name","Motion Studies"),("Kompositionen","4"),("Format","1920 × 1080"),("Framerate","30 fps")]):
            out+=text(701,330+i*49,label,p,12,color=p["muted"])+text(701,350+i*49,value,p,13,500)
        out+=control(701,536,217,"Projekt öffnen",p)
    elif screen=="settings":
        out+=text(276,162,"Darstellung",p,14,550)+theme_tiles(276,179,642,p)
        out+=text(276,315,"App & Updates",p,14,550)+setting_rows(276,330,642,p,True)
        out+=status(276,573,"Keine ungespeicherten Änderungen",p)
    else:
        out+=text(276,162,"Text Match Cut",p,18,550)+addon_form(276,209,280,p)
        out+=movie(583,150,335,224,p,"move")+timeline(583,409,335,p)
        out+=control(276,526,642,"Komposition erstellen",p,True)
    return out


LAYOUTS = dict(studio=studio,cutroom=cutroom,frame=frame,quiet=quiet,workbench=workbench,index=index,folio=folio,flow=flow,focus=focus,precision=precision)


def render_svg(concept,screen):
    p=PALETTES[concept["mode"]]
    content=login(concept,p) if screen=="login" else LAYOUTS[concept["id"]](screen,p)
    title=escape(f'{concept["name"]} · {SCREENS[screen]}')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 620" role="img" aria-label="{title}"><title>{title}</title>{shell(p,screen)}{content}</svg>'


def gallery(concepts,svgs):
    css=(ROOT/'gallery.css').read_text()
    js=(ROOT/'gallery.js').read_text()
    data=json.dumps(dict(concepts=concepts,svgs=svgs,screens=SCREENS),ensure_ascii=False).replace('</','<\/')
    links=''.join(f'<a href="#{c["id"]}-settings" class="choice" data-choice="{c["id"]}"><span>{i+1:02d}</span><strong>{c["name"]}</strong><small>{c["structure"]}</small></a>' for i,c in enumerate(concepts))
    return f'''<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>L8 · Zehn Designrichtungen</title><style>{css}</style></head>
<body><div id="design-study">
<nav class="choices" aria-label="Designrichtung">{links}</nav>
<section class="selected" aria-labelledby="concept-title"><div class="concept-heading"><div><h1 id="concept-title">Studio</h1><a id="skill-source" target="_blank" rel="noopener noreferrer"></a></div><span id="recommendation"></span></div>
<p id="idea"></p><nav id="screen-nav" aria-label="Ansicht"></nav>
<div id="stage"></div><p class="prototype-note">Designstudie · Statische UI mit Beispieldaten. Navigation zwischen den 40 Ansichten ist aktiv; Formulare und Editoraktionen sind nicht implementiert.</p>
<div class="details"><p id="tradeoff"></p><div class="pager"><a id="previous">Vorige Richtung</a><a id="next">Nächste Richtung</a></div></div>
</section>
<details class="research"><summary>Skills, Quellen & Bewertung</summary><div id="research"></div><p>Installationen messen Verbreitung, GitHub-Sterne die Popularität des gesamten Repositories. Beides sind keine Nutzerbewertungen der Designqualität. Stand: 1. November 2026. Die Varianten sind eigene Interpretationen der Skill-Prinzipien, kein kontrollierter Modellvergleich.</p></details>
<noscript>Die 40 SVG-Ansichten stehen zusätzlich im Ordner screens. Für die Vergleichsnavigation JavaScript aktivieren.</noscript>
</div><script id="study-data" type="application/json">{data}</script><script>{js}</script></body></html>'''


def main():
    sources=json.loads((ROOT/'sources.json').read_text())
    by_name={x['installed_name']:x for x in sources}
    for c in CONCEPTS:c['source']=by_name[c['skill']]
    svgs={}
    (ROOT/'screens').mkdir(exist_ok=True)
    for c in CONCEPTS:
        for screen in SCREENS:
            key=c['id']+'-'+screen
            svg=render_svg(c,screen)
            svgs[key]=svg
            (ROOT/'screens'/(key+'.svg')).write_text(svg)
    (ROOT/'index.html').write_text(gallery(CONCEPTS,svgs))
    (ROOT/'concepts.json').write_text(json.dumps(CONCEPTS,ensure_ascii=False,indent=2)+'\n')
    print(f'Generated {len(svgs)} screens and index.html')


if __name__=='__main__':main()
