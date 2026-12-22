# Wiedergabe in Projekt-FPS: Aufbau und Messung

Die Vorschau rendert den Bereich zuerst in einen Cache und spielt ihn dann in der
Bildrate des Projekts ab. Die Wiedergabe beginnt, sobald der Rest nachweislich
schneller fertig wird, als er gebraucht wird. Ein grüner Balken im Zeitlineal zeigt
die fertigen Frames.

## Vorher (22. Dezember 2026, Commit 483266f)

Windows 11, WebView2 159, i9-12900 (24 Threads), Intel UHD 770, 32 GB RAM. Echte App,
Dev-Build, Demo mit 1920 × 1080, Auflösung „Voll“, 10 s Bereich in Schleife. Auf dem
Rechner liefen parallel andere Builds.

| Projekt | Phase | Bilder/s | P95 Abstand | Größter Abstand |
| --- | --- | ---: | ---: | ---: |
| Demo, 30 FPS | während des Renderns | 7,9 | 325 ms | 9.612 ms |
| Demo, 30 FPS | fertiger Cache | 20,0 | 197 ms | 343 ms |
| Demo, 60 FPS | fertiger Cache, ohne Taktbremse | 23,6 | 253 ms | 464 ms |
| 1080p-Video, 7 bewegte Ebenen, Bewegungsunschärfe | während des Renderns | 3,1 | 2.180 ms | 3.337 ms |
| wie oben, dazu Einstellungsebene mit Kurven, Glow, Unschärfe | während des Renderns | 2,7 | 2.421 ms | 2.800 ms |

Getrennt gemessen für die Demo:

| Anteil | Wert | Folge |
| --- | ---: | --- |
| Rendern, vier Worker | 13,5 bis 25,8 FPS | zu langsam für Echtzeit |
| IPC je Block mit acht Frames | 98 ms Befehl + 335 ms Channel-Abruf | höchstens rund 19 FPS, auch mit fertigem Cache |
| `putImageData` | 1,6 ms, höchstens 9 ms | kein Engpass |

Ziehen einer Ebene im Viewer: P95 Bildabstand 79 ms (Demo) und 83 ms (Video).
