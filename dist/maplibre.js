/* MapLibre GL JS v6 (nur ES-Modul). Lädt die Bibliothek als Modul und stellt sie
   den übrigen (klassischen, defer) Skripten als globales maplibregl bereit.
   Module und defer-Skripte laufen in Dokumentreihenfolge, daher vor web.js. */
import * as maplibregl from './maplibre-gl.js'
maplibregl.setWorkerUrl(new URL('maplibre-gl-worker.js',import.meta.url).href)
self.maplibregl=maplibregl
