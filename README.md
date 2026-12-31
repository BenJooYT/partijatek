# PartiMánia

Helyi hálózatos partijáték Mario Party stílusban: a TV (böngésző) a pálya, a telefonok a kontrollerek. 2-12 játékos játszhat, magyar felülettel.

A pálya fő szigete a **Csillagfény-erdő**, központi tóval, csillaglámpás fával, szélmalommal, romokkal, kempingezős pihenőhellyel és fenyves erdővel. A három elágazásból három hosszabb, saját témájú kalandút nyílik (+21-23 extra lépés a rövid úthoz képest): északnyugaton a **Fagyos csúcs**, északkeleten a **Sivatagi karaván**, délen pedig a **Parázs szurdok**. A díszletek egy része mozog (hulló hó, lengő fák és pálmák, szélmalom, füst, csőportálok).

A pálya réteges, 3D-s megjelenést kapott: a szigetek és utak vastag oldalfallal, árnyékkal emelkednek ki, a mezők domború korongok, a bábuk árnyékos 3D-s figurák. Minden minijáték mögött saját témájú, animált TV-s háttér fut, a visszaszámlálás alatt pedig rövid tutorial mutatja be, hogyan kell játszani. Minijáték után a TV teljes pályaképpel tér vissza, és felvillantja a csillagmezőt egy rövid hangjelzéssel. A játék bőven kapott hangeffekteket és részecske-FX-et is: érmék, csillagok, por, konfetti és tűzijáték a TV-n, valamint tapintás-visszajelzés és szikrák a telefonon.

## Képernyőképek

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/board-3d-map.jpg" alt="A teljes 3D-s pálya"><br><sub>A teljes 3D-s pálya: Csillagfény-erdő, Fagyos csúcs, Sivatagi karaván és Parázs szurdok</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/board-3d-pawns.jpg" alt="3D-s játékosbábuk"><br><sub>3D-s játékosbábuk árnyékkal, fénnyel és lebegő animációval az aktív körben</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/tv-board.jpg" alt="Teljes képernyős TV-s játéktér"><br><sub>Teljes képernyős TV-s játéktér: a pálya kitölti a képernyőt, a HUD és a játékoskártyák fölötte lebegnek</sub></td>
  </tr>
</table>

### TV-s tutorialok

<table>
  <tr>
    <td width="33%" align="center"><img src="docs/screenshots/mg-timing.jpg" alt="Időzítés tutorial"><br><sub>Időzítés, órásműhely</sub></td>
    <td width="33%" align="center"><img src="docs/screenshots/mg-tug.jpg" alt="Kötélhúzás tutorial"><br><sub>Kötélhúzás, kikötő naplementében</sub></td>
    <td width="33%" align="center"><img src="docs/screenshots/mg-rocket.jpg" alt="Rakétaroham tutorial"><br><sub>Rakétaroham, űrállomás</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mg-relay.jpg" alt="Csapatstaféta tutorial"><br><sub>Csapatstaféta, stadion</sub></td>
    <td align="center"><img src="docs/screenshots/mg-heist.jpg" alt="Bankrabló tutorial"><br><sub>Bankrabló, trezor és lézersugarak</sub></td>
    <td align="center"><img src="docs/screenshots/mg-gesture.jpg" alt="Ujjtorna tutorial"><br><sub>Ujjtorna, dojo</sub></td>
  </tr>
</table>

### Telefon

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/phone-dice.jpg" width="230" alt="3D d10 kocka"><br><sub>3D d10 kocka a telefonon, a számok a lapokon</sub></td>
    <td align="center"><img src="docs/screenshots/phone-colors.jpg" width="230" alt="Színválasztás foglalt színekkel"><br><sub>Színválasztás: a foglalt színek zárolva</sub></td>
  </tr>
</table>

## Letöltés (host csomag)

A legfrissebb csomagok a GitHub **Releases** oldaláról tölthetők le. A platformos zip-ek tartalmazzák a Node.js futtatókörnyezetet és a függőségeket is, így csak ki kell csomagolni őket (a zip egy `partijatek/` mappát tartalmaz) és elindítani:

| Csomag | Rendszer |
| --- | --- |
| `partijatek-host-v1.17.10-win-x64.zip` | Windows (64 bit) |
| `partijatek-host-v1.17.10-linux-x64.zip` | Linux (x86_64) |
| `partijatek-host-v1.17.10-linux-arm64.zip` | Linux ARM (Raspberry Pi stb.) |
| `partijatek-host-v1.17.10-macos-arm64.zip` | macOS Apple Silicon (M1/M2/M3…) |
| `partijatek-host-v1.17.10-macos-x64.zip` | macOS Intel |
| `partijatek-host.zip` | Kis csomag Node.js nélkül (ha már van Node.js 18+) |

1. Töltsd le a rendszeredhez illő zip-et, és csomagold ki egy mappába.
2. Indítás:
   - **Windows:** dupla klikk a `start.bat` fájlon
   - **Linux / macOS:** `./start.sh` (ha nem futtatható: `sh start.sh`)
   - **Termux:** `./start.sh` a Node nélküli csomaggal (a Termux saját Node.js-ét használja)

macOS-en a `start.sh` automatikusan feloldja a letöltött futtatókörnyezet karanténját. Ha a rendszer mégis figyelmeztet, engedélyezd a futtatást a Rendszerbeállítások → Adatvédelem és biztonság menüben.

Indulás után a szerver kiírja a címeket:

- **TV (host):** `https://192.168.0.105:3000/`
- **Telefonok:** `https://192.168.0.105:3000/play`

A TV-n nyisd meg a host címet, a telefonokon pedig a `/play` címet, vagy egyszerűen olvasd be a TV-s lobbyban látható QR-kódot. Minden eszköznek ugyanazon a Wi-Fi-n kell lennie.

A TV-s oldal és a telefonos kontroller is automatikusan teljes képernyőre vált, amint először koppintasz, kattintasz vagy lenyomsz egy billentyűt (a böngészők csak felhasználói művelet után engedik).

A TV szintetizált hangeffekteket játszik (kocka, lépések, érmék, csillag, minijátékok, eredményhirdetés). A kocka hangja a TV-n és a telefonon is csak akkor szól, amikor a kocka a földhöz ér és gurul. A TV jobb alsó sarkában a **Hang: be / Hang: ki** gombbal bármikor némíthatsz (a beállítás megjegyzésre kerül). Az első kattintásig a böngésző csendben maradhat, mert csak felhasználói művelet után engedi a hangot; a telefonnál az első koppintás oldja fel.

Kézi indítás forráskódból (Node.js 18+):

```bash
npm install
npm start
```

### Automatikus frissítés

A szerver induláskor ellenőrzi a GitHub legfrissebb kiadását (`BenJooYT/partijatek`), és kiírja az eredményt. Ha van újabb verzió a rendszeredhez, a konzolon végigkövetheted: letöltési százalék, sebesség, hátralévő idő, ellenőrző összeg, kicsomagolás és fájlmásolás. Utána automatikusan újraindul az új verzióval, és kiírja az összegzést (pl. `v1.17.2 → v1.17.3`). Ha már a legfrissebb verzió fut, vagy nincs internet, azonnal indul.

Futás közben is figyeli a frissítéseket (alapból 5 percenként), így nem kell kézzel újraindítanod: új verzió esetén letölti és telepíti a fájlokat, majd amint nincs aktív játék vagy nyitott szoba, magától újraindul. Ha épp játék zajlik, a konzol jelzi, hogy az újraindítás a játék végére vár.

- Ellenőrzési időköz: `PARTIJATEK_UPDATE_INTERVAL_MS` (ms, alap `300000`, azaz 5 perc; `0` kikapcsolja a háttér-ellenőrzést).
- Kikapcsolás: `PARTIJATEK_NO_UPDATE=1`.
- Fejlesztői git-példányból (`.git` mappa) indítva nem fut automatikus frissítés.

### A TV oldal automatikus megnyitása

Indításkor a szerver az alapértelmezett böngészőben automatikusan megnyitja a TV-s oldalt (`https://<szerver-ip>:3000/`, vagy a `PUBLIC_URL`, ha be van állítva). Ez Windows, macOS és grafikus Linux alatt működik, fej nélküli szerveren nem. Frissítés utáni újraindításnál is friss lapot nyit, a már nyitott TV-s és telefonos oldalak pedig verzióváltáskor maguktól újratöltődnek.

- Kikapcsolás: `PARTIJATEK_NO_OPEN=1`.

### Giroszkóp és mozgásérzékelő

A giroszkópos minijátékok és a rázásos kockadobás csak **megbízható HTTPS** kapcsolaton működnek. Ha az oldal nem megbízható kapcsolaton töltődik be, a telefon tetején piros figyelmeztető sáv jelenik meg, amely a tanúsítvány QR-kódjára irányít. iPhone/iPad esetén a giroszkóp engedélyét a minijáték „Giroszkóp engedélyezése” gombjával vagy a sáv megérintésével kell megadni; a rázás engedélyét a „Rázás engedélyezése” gombbal. Ha az engedélyt elutasítod, a giroszkóp nélkül is játszhatsz: használd az ujjad a sávon.

### Tanúsítvány (első alkalommal, egyszeri)

A szerver HTTPS-t használ, hogy a telefonok mozgásérzékelője működjön, mert a Chrome csak HTTPS-en engedi. A tanúsítványt egy helyi CA (**PartiMania Local CA**) írja alá; ha ezt egyszer megbízhatónak jelölöd az eszközön, a böngésző többé nem ír ki tanúsítvány-figyelmeztetést.

A legegyszerűbb telepítés telefonon vagy TV-n:

1. A TV-s lobbyban olvasd be az **„1. Tanúsítvány”** QR-kódot, vagy nyisd meg a szerver által kiírt `http://<szerver-ip>:3001/trust` címet. Ez az oldal sima HTTP-n fut, így figyelmeztetés nélkül megnyílik.
2. Nyomd meg a **Tanúsítvány letöltése** gombot, majd kövesd az eszközre szabott lépéseket:
   - **Android:** Beállítások → Biztonság → Titkosítás és hitelesítő adatok → Tanúsítvány telepítése → CA-tanúsítvány → a letöltött `partijatek-ca.crt` kiválasztása.
   - **iPhone / iPad:** a tanúsítvány-oldalon a „Tanúsítvány telepítése” gomb Safarihoz való `.mobileconfig` profilt tölt le. Ezután: Beállítások → Letöltött profil → Telepítés, majd Általános → Névjegy → Tanúsítványok megbízhatósági beállításai → a „PartiMania Local CA” teljes megbízhatóságának bekapcsolása (ezt az iOS csak kézzel engedi).
   - **Windows:** futtasd a csomagban lévő `trust-ca.bat` fájlt (vagy dupla klikk a `certs\ca.crt` fájlon, majd telepítés a Megbízható legfelső szintű hitelesítésszolgáltatók közé).
   - **macOS:** futtasd a `./trust-ca.sh` szkriptet, vagy Kulcskarikák → Rendszer → a „PartiMania Local CA” beállítása „Mindig megbízható”-ra.
   - **Linux / Chrome:** futtasd a `./trust-ca.sh` szkriptet (`certutil` / `libnss3-tools` szükséges).
3. Utána nyomd meg a **Játék megnyitása** gombot, vagy olvasd be a lobby **„2. Játék”** QR-kódját. Az `https://<szerver-ip>:3000/play` oldal már figyelmeztetés nélkül töltődik be.

A TV/PC böngészőjén is érdemes egyszer telepíteni a CA-t (`trust-ca.bat` / `trust-ca.sh`), hogy a host oldal is figyelmeztetés nélkül nyíljon. A tanúsítványok a `certs/` mappában vannak: `ca.pem` / `ca.crt` a helyi CA, `cert.pem` / `key.pem` a szerver tanúsítványa. A szerver tanúsítványa 397 napos, és automatikusan újragenerálódik, ha a helyi IP-cím változik vagy lejár. A régi, önállóan aláírt tanúsítvány első indításkor lecserélődik. A tanúsítvány-oldal portja alapból `PORT + 1` (3001), a `TRUST_PORT` környezeti változóval módosítható (`TRUST_PORT=0` kikapcsolja).

### Megbízható nyilvános tanúsítvány (Let's Encrypt)

Ha nem akarsz helyi CA-t telepíteni (például iPhone Safarihoz), használhatsz nyilvános CA által aláírt tanúsítványt, amit minden böngésző figyelmeztetés nélkül elfogad:

- Tedd a tanúsítványt és a kulcsot a `certs/custom-cert.pem` és a `certs/custom-key.pem` fájlba, vagy add meg a `TLS_CERT` / `TLS_KEY` környezeti változókkal.
- Indítsd a szervert `PUBLIC_URL=https://partijatek.edr-mc.com:3000` környezeti változóval. A TV/telefon QR-kód és a kiírt cím ezt használja, a helyi CA-s tanúsítvány-oldal pedig kikapcsol.
- A `cert-tool.js` segít Let's Encrypt (DNS-01) tanúsítvány kérésében. Manuális módban a `node cert-tool.js --begin` kiírja a GoDaddy DNS-be való TXT rekordot, a `node cert-tool.js --finish` pedig befejezi és kiírja a `certs/custom-cert.pem` / `certs/custom-key.pem` fájlokat. GoDaddy API kulccsal (`GODADDY_API_KEY`, `GODADDY_API_SECRET`) automatikusan is működik: `node cert-tool.js --provider godaddy --zone edr-mc.com`.
- A `partijatek.edr-mc.com` A rekordjának a szerver LAN IP-jére kell mutatnia (vagy használj DHCP-foglalást / Cloudflare Tunnel-t).

## Játékmenet

1. A TV létrehoz egy 4 betűs szobakódot. A telefonokon írd be a kódot, válassz nevet és színt. Legfeljebb 12 játékos lehet, és a már foglalt színek zárolva vannak.
2. A host a TV-n kiválasztja a játék végét: vagy a körök számát (5 / 8 / 10 / 15), vagy a csillagcélt (5 / 10 / 15 / 20 / 30). Csak a kiválasztott feltétel zárja le a játékot.
3. Minden körben minden játékos dob egy **10 oldalú 3D kockával (d10, 1-10)**, és továbblép a pályán. A saját körödben a kockát **felfelé húzva (swipe)** vagy a telefont **0,5 mp-ig rázva** dobhatod, nincs külön dobás gomb. A kocka valódi 3D modellként pörög a telefonon és a TV-n is. A telefonon a képernyőn belül pattog, majd megáll, és nagybetűkkel kiírja a dobott értéket. A TV-n a kocka elgurul, majd a középső kocka és a „Dobott: N” felirat mutatja az eredményt. A kocka hangja csak akkor szól, amikor a földhöz ér és gurul. A dobás a telefonon dől el: a kocka állapotát a telefon 20 Hz-en streameli a TV-nek, ami interpolálva, 60 fps-ben simán jeleníti meg. Ha az eszköz nem támogatja a mozgásérzékelőt, vagy az engedélyt elutasítottad, a swipe mindig működik. A 107 mezős pályán három elágazás van, mindegyiknél választhatsz egy rövid belső út és egy hosszabb, saját témájú kalandút között (+21-23 extra lépés). Ha a bábú elágazáshoz ér, a játékos a telefonján választ irányt (18 mp; időtúllépésnél a rövid út érvényesül). A bábú előbb a megfelelő mezőre lép, aztán jelenik meg a választás. A TV kamerája simán mozog, követi az aktuális játékost, és alapból kicsit távolabbról mutatja a pályát.
   - **Kék mező:** +3 érme
   - **Piros mező:** −2 érme
   - **? Szerencsekártya:** véletlen hatás (érmék, csillag, csere, adóbeszedés…)
   - **☘ Szerencsés mező:** +4 érme és egy véletlen tárgy (ha van hely a tarsolyban; különben csak az érmék)
   - **☠ Balszerencse:** −4 érme
   - **BOLT:** a telefonon egy tárgyat vásárolhatsz (45 mp)
   - **VS:** Kő-Papír-Olló párbaj egy véletlen ellenféllel. A tét 5 érme, az nyer, aki előbb szerez 2 győzelmet (max. 5 kör; 18 mp választás és 2,4 mp felfedés körönként; döntetlennél nincs éremcsere).
   - **Csillagmező** (arany ragyogás): 20 érméért csillagot vehetsz (csillagkuponnal 10 érméért). Ha rálépsz vagy áthaladsz rajta, megjelenik a vásárlási kérdés, ha van elég érméd, és utána folytatódnak a maradék lépéseid. Vásárlás után a csillag új, szabad kék mezőre költözik.
   - **⚠ Csapda:** válassz a telefonon: fizetsz 5 érmét, vagy kimarad a következő dobásod (27 mp; időtúllépésnél fizetsz, ha tudsz, különben kimaradsz).
   - **⇄ Csere:** helyet cserélsz egy véletlen másik játékossal.
   - **CSŐ:** átcsúszol a páros cső másik kijáratára (a főkörön 4 ↔ 18, a két hosszú kalandúton 72 ↔ 97).
   - **KÁRTYA:** három eseménykártya közül választasz a telefonon (36 mp). A kiválasztott módosító az egész társaságra érvényes, amíg valaki más kártyamezőre nem lép és le nem cseréli.
4. A kör végén mindenki egyszerre játszik egy minijátékot. Három formátum létezik:
   - **Mindenki mindenki ellen:** a helyezés érmei (2 játékosnál 6, 3; 3 játékosnál 6, 3, 2; 4 vagy több játékosnál 6, 5, 4, 3, 2, 1, majd 0).
   - **Csapat vs csapat:** a két csapatot a játék sorsolja (Piros csapat / Kék csapat), és a betöltő képernyőn minden játékos látja, melyik csapatba került. Ha az egyik csapat nyer, minden tagja +10 érmét kap; döntetlennél mindkét csapat +5-öt.
   - **1 mindenki ellen:** egy játékos a többiek ellen játszik (pl. Tolvaj az Őrök ellen). Ha a magányos játékos nyer, +10 érme jár; ha a többiek nyernek, mindenki +5 érmét kap (egyetlen ellenfél esetén +10).
5. A játék végén a legtöbb csillaggal, majd a legtöbb érmével rendelkező játékos nyer. A TV-n az „Új játék” gombbal a csatlakozott játékosokkal újrakezdhető.

### Tárgyak (tarsoly, legfeljebb 3)

| Tárgy | Ár | Hatás |
| --- | --- | --- |
| **Szélfúvó** | 5 érme | A következő dobásnál +2 lépés (a saját köröd elején, dobás előtt használható) |
| **Tolvajkesztyű** | 7 érme | Ellopsz 3 érmét a leggazdagabb ellenféltől (a saját köröd elején használható) |
| **Csillagkupon** | 5 érme | Passzív: a következő csillagvásárlás csak 10 érmébe kerül, a kupon felhasználódik |

A tárgyakat a **BOLT** mezőn lehet megvenni, a szerencsés mezők pedig véletlen tárgyat adnak. A telefon pályaképernyőjén a „Tárgyaid” panel mutatja őket, és a saját körödben a használható tárgyak mellett **Használ** gomb jelenik meg.

### Eseménykártyák (kör-módosítók)

A **KÁRTYA** mezőre lépő játékos a telefonján és a TV-n is három eseménykártya közül választ egyet. A kiválasztott kártya mindenkire egyszerre érvényes, amíg valaki más kártyamezőre nem lép és le nem cseréli (a felkínált lapok között az aktív kártya nem szerepel):

| Kártya | Hatás |
| --- | --- |
| **Aranyóra** | Kék mezők +5 érmét adnak (+3 helyett) |
| **Vásári láz** | A boltban minden tárgy 3 érme olcsóbb (min. 1) |
| **Párbajláz** | A párbajok tétje 10 érme (5 helyett) |
| **Szerencsevadászat** | A szerencsés mezők +2 érme bónuszt adnak |
| **Csillagünnep** | A csillag 15 érmébe kerül (kuponnal továbbra is 10) |
| **Csendes zóna** | Piros mezők −1, balszerencse −2 érmét vesz el |

Az aktív kártya a TV fejlécében és a telefon pályaképernyőjén is látható.

## Minijátékok

A telefonokon minden játékos lát egy saját játéktérképet: a TV-s aréna rá szabott részét (a saját sávod, karaktered, csapatod vagy szereped).

| Minijáték | Leírás | Vezérlés |
| --- | --- | --- |
| **Gombnyomás** | Nyomkodd a gombot, amilyen gyorsan csak tudod, 25 másodpercig | érintés |
| **Időzítés** | 12 kör: állítsd meg a csúszkát a zöld zónában. A pontosság a telefonon látott pozíció alapján számolódik | érintés |
| **Színválasztás** | 15 kör: koppints a kijelzett színre. Az átlagos reakcióidő számít, a rossz tipp maximális idő | érintés |
| **Akadálykerülés** | Döntsd a telefont balra-jobbra, és kerüld el a lehulló akadályokat 55 mp-en át; az akadályok egyre gyorsabbak | giroszkóp (vagy használd az ujjad) |
| **Villámreakció** | A zöld fény 2-4 mp között véletlenszerűen gyullad ki; amikor zöldre vált, koppints a leggyorsabban. 10 kör, az átlagos reakcióidő számít, a korai koppintás büntetés | érintés |
| **Dobpergés** | Koppints a ritmusra, 120 ütés, az átlagos eltérés ezredmásodpercben számít | érintés |
| **Vakondütés** | Üsd meg a felbukkanó vakondokat 55 másodperc alatt | érintés |
| **Ujjtorna** | Kövesd a nyilakat: húzd az ujjad a jelzett irányba, vagy koppints. 40 parancs, 90 mp-es időkeret, rossz mozdulatnál +0,5 mp | érintés (húzás) |
| **Csillagfogó** | Döntsd a telefont, kapd el a hulló csillagokat, és kerüld a bombákat 55 mp-en át | giroszkóp (vagy használd az ujjad) |
| **Pörgős bunyó** | Töltsd fel a lökést, és lökd ki a többieket a ringből. Ha már csak egy játékos maradt, a kör azonnal véget ér (48 mp) | joystick + tölthető lökés gomb |
| **Zászlóparancs** | Figyeld a TV-t, és nyomd meg a zászló színét. 18 kör, aki hibázik vagy elkésik, életet veszít | érintés (4 színes gomb) |
| **Forró krumpli** | Add tovább a bombát, mielőtt rajtad robban. Minden bomba véletlenszerűen 5-20 mp után robban, és az időzítő félidő után eltűnik. Az életek elfogyásával kiestél, és addig megy, amíg csak egy játékos marad (2 fő: 3 élet, 3 fő: 2 élet, 4+ fő: 1 élet) | érintés (nagy TOVÁBB gomb) |
| **Billegő bajnokság** | Döntsd a keretet, gurítsd a teknőst, és fedd fel az 5×5-ös táblát 4 körben elsőként | virtuális joystick |
| **Zsákmányfogó** | Vedd célba a többieket, lopj érmét, és szabadulj ki, ha megfognak (55 mp) | joystick + MEGRAGAD / SZABADULJ |
| **Kötélhúzás** | **Csapat vs csapat:** 5 kör × 5 mp (összesen 25 mp). Húzd át a kötelet a saját oldaladra a csapatoddal; a legtöbb kört nyerő csapat győz | érintés (HÚZD! gomb) |
| **Rakétaroham** | **Csapat vs csapat:** nyomkodd a gombot, és töltsétek fel a rakétát elsőként 540 pontig (90 mp); a pontok a csapatlétszámmal vannak normalizálva | érintés (HAJTS! gomb) |
| **Csapatstaféta** | **Csapat vs csapat:** váltva csak az aktív futó nyomhat, 45 nyomásos váltásokkal 540 pontért versenyeztek (90 mp) | érintés (FUTOK! gomb) |
| **Toronyépítő** | Hosszabb túlélőjáték: a blokk automatikusan mozog ide-oda; a LERAK! megállítja, és a torony valódi fizikával dől. Ha 5 mozgó blokk van a tornyon, a legutóbbi kettő kivételével minden blokk megszilárdul. Aki ledönti a tornyot, veszít; mindenki más +3 érme (max 180 mp) | érintés (LERAK!) |
| **Bankrabló** | **1 mindenki ellen:** a Tolvaj a zsákmányt, az Őrök a riasztást töltik; ki ér előbb 560 pontig? (90 mp) | érintés (LOPAKODJ! / RIASZTÁS!) |
| **Izzófutás** | Fuss az izzóval a foglalatig, és üss, ha Boo támad (90 mp) | érintés (FUTÁS! / ÜTÉS!) |

A csapatos és az 1 mindenki elleni játékoknál a TV és a telefon is kiírja a csapatot vagy a szerepet (pl. „Tolvaj vagy”), az eredményhirdetés pedig csapatszintű érméket oszt.

A giroszkóp a kör elején kalibrálódik: tartsd egyenesen a telefont a visszaszámlálás alatt. Ha nincs giroszkóp, a sávon ujjal is irányíthatsz.

## Fájlok

- `server.js`: HTTPS szerver (helyi CA-val aláírt tanúsítvánnyal és tanúsítvány-telepítő oldallal), szobák, Socket.IO események
- `trust-ca.sh`, `trust-ca.bat`: a PartiMania Local CA megbízhatóvá tétele a host gépen (macOS / Linux, illetve Windows)
- `game.js`: szoba- és körlogika, 107 mezős elágazó pálya három hosszú kalandúttal, mezőgimmickek (csapda, csere, cső, eseménykártyák), szerencsekártyák, tárgyak, bolt, párbaj, pontozás
- `public/board-scene.js`, `board-scene.css`: a pálya világa (Csillagfény-erdő fő sziget, valamint a Fagyos csúcs, Sivatagi karaván és Parázs szurdok; görbe ösvények, tavak, épületek, díszletek és animációk)
- `minigames.js`: a huszonegy minijáték szerveroldali logikája (mindenki mindenki ellen, csapat vs csapat és 1 mindenki ellen formátumok; a reakcióidős játékok mérése kliensoldali; a közös TV-s játékok szerveroldali fizikával és 20 Hz-es, interpolált snapshotokkal futnak)
- `public/interp.js`: snapshot-interpoláció a sima mozgásért a TV-n
- `public/host.html`, `host.js`, `host.css`: TV oldal
- `public/d10.js`: a 10 oldalú 3D kocka canvas-modellje és pörgés-animációja
- `public/sfx.js`: hangeffektek Web Audio szintézissel, külső hangfájlok nélkül, a kocka földet érésének és gurulásának hangjaival
- `public/play.html`, `player.js`, `player.css`: telefon kontroller
- `public/common.css`: közös stílusok

## Tippek

- Ha a telefon nem éri el a szervert, ellenőrizd, hogy ugyanazon a Wi-Fi-n van-e, és hogy a router vagy a Windows tűzfal engedi-e a 3000-es portot.
- A TV és a telefonok hálózati megszakadás után automatikusan újracsatlakoznak; telefonon a szobakód és a játékos azonosító a böngésző munkamenetében marad.
- Másik port: `PORT=4000 npm start`.
