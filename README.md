# Karteczki

Wspólna tablica karteczek dla domu. Tablet w salonie zostaje włączony jak korkowa tablica, a telefony dopisują i dorysowują. Tekst synchronizuje się litera po literze, rysunek kreska po kresce — bez przycisku „zapisz”. Pod spodem jest [Yjs](https://docs.yjs.dev/) (CRDT).

Interfejs jest po polsku.

## Tryb tabletu i tryb telefonu

Aplikacja sama wybiera tryb: szeroki poziomy ekran (od 1000 px) otwiera **tryb tabletu**, węższy — **tryb telefonu**. Można to wymusić:

| Jak | Tablet (ambient, krajobraz) | Telefon (pisanie i rysowanie) |
| --- | --- | --- |
| Przycisk na tablicy | „Tryb tabletu” | „Tryb telefonu” |
| Adres | `?tryb=tablet` | `?tryb=telefon` |
| Ekran powitalny | „Wejdź jako tablet” | „Wejdź na tablicę” |

Przykład zakładki na tablecie w salonie (domyślny pokój do sprawdzenia):

```text
https://krz4czy.github.io/karteczki/?pokoj=dom&pin=2580&tryb=tablet&imie=Tablet
```

Na telefonach ten sam `pokoj` i `pin`, bez `tryb=tablet` albo z `tryb=telefon`. Link „Kopiuj link” na tablicy zawiera PIN, więc otwiera ten sam pokój od razu.

Inny PIN to inna, pusta tablica. Domyślne dane demo: kod `dom`, PIN `2580`.

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

Aplikacja: [http://127.0.0.1:47321](http://127.0.0.1:47321)

Lokalnie przeglądarka łączy się z serwerem WebSocket na `ws://<host>:47322` (startuje razem z `npm run dev`). Telefon w tej samej sieci otwiera stronę pod `http://<adres-komputera>:47321`. Portu 47322 nie wpisuj w przeglądarce — aplikacja dobiera go sama.

```bash
npm run smoke:relay   # dwa klienty, litery i punkty przez publiczny przekaźnik
npm run test:e2e      # telefon + tablet w Chrome, lokalny WebSocket
npm run build         # statyczny dist/ pod GitHub Pages
npm run preview       # podgląd zbudowanej strony na :47321
```

## Synchronizacja

GitHub Pages serwuje tylko pliki. Nie utrzyma WebSocketa, więc klient ma dwie drogi:

1. **Domyślnie na Pages** — zaszyfrowany przekaźnik MQTT (HiveMQ, zapasowo EMQX i Mosquitto). Treść karteczki jest szyfrowana AES-GCM kluczem z kodu pokoju i PIN-u. Broker widzi szyfrogram, nie tekst. To działa od razu po wrzuceniu strony, bez konta. Pokój demo `dom` / `2580` jest publiczny z założenia — w domu wygeneruj własny kod i dłuższe hasło. Zostaw tablet włączony: trzyma tablicę i dogaduje się z telefonami. Każde urządzenie ma też kopię w IndexedDB, więc krótka utrata sieci nie kasuje karteczek; po powrocie CRDT się zbiega.
2. **Własny serwer** — Cloudflare Durable Object (darmowy plan Workers, SQLite). Wtedy stan leży u was, a nie na publicznym brokerze. Katalog `worker/`.

Na ekranie powitalnym jest pole „Mam własny serwer synchronizacji”. Wklejasz tam `wss://…` i nie trzeba przebudowywać strony. Można też wstawić adres na sztywno zmienną `VITE_SYNC_URL` (workflow Pages ją czyta).

### Własny serwer na Cloudflare

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

Wrangler wypisze adres w stylu `https://karteczki-sync.<konto>.workers.dev`. W aplikacji (albo w zmiennej repozytorium `VITE_SYNC_URL`) podaj ten sam adres ze `wss://` z przodu, bez ukośnika na końcu:

```text
wss://karteczki-sync.<konto>.workers.dev
```

Worker mówi protokołem [y-websocket](https://github.com/yjs/y-websocket): jeden Durable Object na pokój, hibernacja WebSocketów, stan Yjs w SQLite. Plan Workers Free obejmuje Durable Objects z backendem SQLite (limity dzienne są na stronie Cloudflare).

## GitHub Pages

Ta sesja jest szkicem w Origin i nie ma prawa wypchnąć repozytorium na GitHub. Strona jest gotowa do Pages: workflow `.github/workflows/pages.yml`, ścieżki zasobów biorą `base` z nazwy repozytorium (`/karteczki/`), routing jest w query (`?pokoj=`), więc nie potrzeba przekierowań SPA.

Żeby opublikować pod [https://krz4czy.github.io/karteczki/](https://krz4czy.github.io/karteczki/):

1. Na koncie **krz4czy** utwórz puste publiczne repozytorium `karteczki` (bez automatycznego README, żeby nie było konfliktu przy pierwszym pushu).
2. Z katalogu tego projektu:

```bash
git remote add github https://github.com/krz4czy/karteczki.git
git push -u github main
```

3. W repozytorium: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Workflow „GitHub Pages” zbuduje `dist/` i wystawi stronę. Adres pojawi się w zakładce Actions przy jobie `deploy`. Przy innej nazwie repozytorium będzie `https://krz4czy.github.io/<nazwa>/` — workflow sam ustawia base path.
5. Jeśli strona ma wisieć w korzeniu domeny (`https://coś.pl/`), dodaj zmienną repozytorium `VITE_BASE` równą `/` i puść workflow jeszcze raz.
6. Opcjonalnie, po `wrangler deploy`, dodaj zmienną `VITE_SYNC_URL` (`wss://…`) i przebuduj. Bez niej strona używa zaszyfrowanego przekaźnika publicznego.

Frontend nie jest i nie powinien być deployowany na Vercel.

## PWA i offline

Po zbudowaniu manifest i service worker pozwalają dodać tablicę do ekranu początkowego:

- iPhone, Safari: Udostępnij → Do ekranu początkowego.
- Android, Chrome: menu → Zainstaluj aplikację / Dodaj do ekranu głównego. Na tablecie w trybie tabletu strona prosi o blokadę wygaszania ekranu (Wake Lock), dopóki karta jest widoczna.

Bez sieci widać ostatnią lokalną kopię i da się pisać dalej. Napis „Offline” znika po powrocie połączenia, a zmiany doganiają resztę domu.
