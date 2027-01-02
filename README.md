# My Birding Life v6.5
Statische webapp: plaats index.html, app.js, worker.js, style.css, data/ en vendor/ in de hoofdmap van GitHub Pages. Er is geen Python of Streamlit nodig. Kies op de webpagina een eigen eBird-export (ZIP of CSV). Deze wordt lokaal in je browser verwerkt en wordt automatisch op hetzelfde apparaat bewaard.

Publiceer geen persoonlijke eBird-export of Life List in je repository. De app laadt nooit meer data/ebird.zip automatisch, ook niet als dat bestand in de repository staat.

Taxonomie: de meegeleverde eBird/Clements v2025 CSV (Cornell). Wereldkaart: vereenvoudigde kaartvlakken uit QGIS's world_map.gpkg; bronvermelding in data/MAP-BRON.txt.

Bij een update vanaf v6.0 wordt bestaande IndexedDB-opslag op dezelfde site en browser hergebruikt voor zover die nog aanwezig en leesbaar is. Vervang ook de map data met de nieuwe kaartbestanden. Landenfilter: selecteer en tik op Toepassen.

Nieuw in v6.2: jaargrafieken starten bij het laatste geselecteerde jaar, en apple-touch-icon.png is het nieuwe iPad-beginschermicoon.

Nieuw in v6.3: hiërarchische geografische selectie (continent/regio → land), multiselectie, gedeeltelijke selectie en zoeken. Alle bestaande dashboardberekeningen ontvangen de uiteindelijke combinatie van landcodes.

Nieuw in v6.4: automatisch bewaren en verifiëren van bestandsnaam plus bytes, migratie van oude File/Blob-opslag en nooit terugvallen op een oude GitHub-export. Voor de update vanaf v6.3 zijn alleen index.html, app.js en worker.js nodig.

Nieuw in v6.5: echte kaartcontouren voor BQ, GF, GP, MQ, RE en YT met onafhankelijke soortenrijkdom; geen kunstmatige cirkels voor ontbrekende kaartvlakken. Update index.html, app.js, data/world-detail.json, data/world.json en data/MAP-BRON.txt.
