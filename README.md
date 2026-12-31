# My Birding Life v6.3
Statische webapp: plaats index.html, app.js, worker.js, style.css, data/ en vendor/ in de hoofdmap van GitHub Pages. Er is geen Python of Streamlit nodig. Kies op de webpagina een eigen eBird-export (ZIP of CSV). Deze wordt lokaal in je browser verwerkt en kan op hetzelfde apparaat bewaard worden.

Publiceer geen persoonlijke eBird-export of Life List in je repository. De app kan voor strikt lokaal gebruik een optioneel bestand data/ebird.zip automatisch laden, maar dit hoort niet in openbare Pages-hosting.

Taxonomie: de meegeleverde eBird/Clements v2025 CSV (Cornell). Wereldkaart: vereenvoudigde kaartvlakken uit QGIS's world_map.gpkg; bronvermelding in data/MAP-BRON.txt.

Bij een update vanaf v6.0 blijft de IndexedDB-opslag op dezelfde site en browser behouden. Vervang ook de map data met de nieuwe kaartbestanden. Landenfilter: selecteer en tik op Toepassen.

Nieuw in v6.2: jaargrafieken starten bij het laatste geselecteerde jaar, en apple-touch-icon.png is het nieuwe iPad-beginschermicoon.

Nieuw in v6.3: hiërarchische geografische selectie (continent/regio → land), multiselectie, gedeeltelijke selectie en zoeken. Alle bestaande dashboardberekeningen ontvangen de uiteindelijke combinatie van landcodes.
