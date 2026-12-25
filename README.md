# PartiMánia

Helyi hálózatos partijáték Mario Party stílusban: a tévé (böngésző) a pálya, a telefonok a kontrollerek. 2–12 játékos, teljesen magyar felülettel.

A pálya fő szigete a **Csillagfény-erdő**: hatalmas, szeszélyes formájú zöld sziget központi tóval, tündérfényű csillaglámpás fával, vándorló szélmalommal, ősi romokkal, sátras-kempingezős pihenőhellyel, pislákoló mécsesekkel és sűrű, ringó fenyves-erdővel. A három elágazásból három hosszú, kifelé kanyarodó kalandút nyílik (+21–23 extra lépés a rövid úthoz képest), és **mindegyiknek saját témája van**: északnyugaton a **Fagyos csúcs** (hómező, jeges tó, fenyves, csillagvizsgáló, faház kéményfüsttel, hóemberek, hulló hó), északkeleten a **Sivatagi karaván** (homokdűnék, pálmák, kaktuszok, piramis, oázis, bazársátor, teve, szálló por), délen pedig a **Parázs szurdok** (sötét bazaltvidék, vulkáni kráter izzó lávatóval, elszenesedett fák, obszidiánkristályok, repkedő parazsak). Sok díszlet mozog is (ringó fák és pálmák, hulló hó, lebegő por és parázs, forgó szélmalom és távcső, lebegő felhők, pislákoló lámpások, füstfelhők, csőportálok). A pálya réteges, kiemelt 3D-s megjelenést kapott: a szigetek és a három kalandút vastag, sziklás oldalfallal, vetett árnyékkal és fény-árnyék rétegekkel emelkedik ki, a mezők domború, fényes felszínű korongok, a játékosbábuk pedig árnyékos, színes 3D-s figurák (aktív körben enyhén lebegnek). Minden minigame saját témájú, animált, 3D-s TV-s színpadot kap a játéktér mögé (pl. neon arcade-terem, órásműhely, viharos labor, koncertszínpad, napos kert, dojo, csillagvizsgáló, buborékfürdő, kincsesbarlang, kísértetkastély, rakétapálya, stadion, banktrezor). A kör előtti visszaszámlálás alatt minden minigame saját rövid, animált tutorial-jelenetét mutatja a TV (hogyan kell játszani, milyen vezérlés kell), a minigame után pedig a TV teljes pályaképpel tér vissza, és látványosan felvillantja a csillagmezőt egy rövid hangjelzéssel. A játék rengeteg hangeffektet és részecske-FX-et kapott: érmék, csillagok, porfelhők, konfetti, tűzijátékok a TV-n, valamint tapintás-visszajelzők, szikrák és hangok a telefonon.

## Képernyőképek

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/board-3d-map.jpg" alt="A teljes 3D-s pálya"><br><sub>A teljes 3D-s pálya: Csillagfény-erdő, Fagyos csúcs, Sivatagi karaván és Parázs szurdok</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/board-3d-pawns.jpg" alt="3D-s játékosbábuk"><br><sub>3D-s játékosbábuk árnyékkal, fénnyel és aktív körben lebegő animációval</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/tv-board.jpg" alt="TV-s játéktér"><br><sub>A TV-s játéktér: domború mezők, 3D-s bábuk és a téli kalandút</sub></td>
  </tr>
</table>

### TV minigame színpadok

<table>
  <tr>
    <td width="33%" align="center"><img src="docs/screenshots/mg-timing.jpg" alt="Időzítés"><br><sub>Időzítés – órásműhely</sub></td>
    <td width="33%" align="center"><img src="docs/screenshots/mg-tug.jpg" alt="Kötélhúzás"><br><sub>Kötélhúzás – kikötő naplementében</sub></td>
    <td width="33%" align="center"><img src="docs/screenshots/mg-rocket.jpg" alt="Rakétaroham"><br><sub>Rakétaroham – űrállomás</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mg-relay.jpg" alt="Csapatstaféta"><br><sub>Csapatstaféta – stadion</sub></td>
    <td align="center"><img src="docs/screenshots/mg-heist.jpg" alt="Bankrabló"><br><sub>Bankrabló – trezor és lézersugarak</sub></td>
    <td align="center"><img src="docs/screenshots/mg-gesture.jpg" alt="Ujjtorna"><br><sub>Ujjtorna – dojo</sub></td>
  </tr>
</table>

### Telefon és kártyák

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/phone-dice.jpg" width="210" alt="3D d10 kocka"><br><sub>3D d10 kocka a telefonon – a számok a lapokon</sub></td>
    <td align="center"><img src="docs/screenshots/phone-ghost.jpg" width="210" alt="Kísértetjárás telefon"><br><sub>Kísértetjárás – Szellem</sub></td>
    <td align="center"><img src="docs/screenshots/phone-heist.jpg" width="210" alt="Bankrabló telefon"><br><sub>Bankrabló – Tolvaj</sub></td>
    <td align="center"><img src="docs/screenshots/tv-cards.jpg" width="360" alt="Eseménykártyák"><br><sub>Eseménykártya-választás a TV-n</sub></td>
  </tr>
</table>

## Letöltés (házigazda csomag)

A legfrissebb csomagok a GitHub **Releases** oldaláról tölthetők le. A platformos zip-ek **tartalmazzák a Node.js futtatókörnyezetet és a függőségeket is**, így semmit nem kell telepíteni – csak kicsomagolni (a zip egy `partijatek/` mappát tartalmaz) és elindítani:

| Csomag | Rendszer |
| --- | --- |
| `partijatek-host-v1.17.5-win-x64.zip` | Windows (64 bit) |
| `partijatek-host-v1.17.5-linux-x64.zip` | Linux (x86_64) |
| `partijatek-host-v1.17.5-linux-arm64.zip` | Linux ARM (Raspberry Pi stb.) |
| `partijatek-host-v1.17.5-macos-arm64.zip` | macOS Apple Silicon (M1/M2/M3…) |
| `partijatek-host-v1.17.5-macos-x64.zip` | macOS Intel |
| `partijatek-host-v1.17.5.zip` | Kisméretű csomag Node.js nélkül (ha már van Node.js 18+) |

1. Töltsd le a rendszeredhez illő zip-et, és csomagold ki egy mappába.
2. Indítás:
   - **Windows:** kattints duplán a `start.bat` fájlra
   - **Linux / macOS:** `./start.sh` (ha nem futtatható: `sh start.sh`)
   - **Termux:** `./start.sh` a Node nélküli csomaggal (a Termux saját Node.js-ét használja)

macOS-en a `start.sh` automatikusan feloldja a letöltött futtatókörnyezet karanténját; ha a rendszer mégis figyelmeztet, engedélyezd a futtatást (Rendszerbeállítások → Adatvédelem és biztonság).

Utána a szerver kiírja a címeket:

- **TV (házigazda):** `https://192.168.0.105:3000/`
- **Telefonok:** `https://192.168.0.105:3000/play`

A tévén nyisd meg a házigazda címet, a telefonokon (Chrome) a `/play` címet – vagy egyszerűen **olvasd be a TV-s lobbyban megjelenő QR-kódot** a telefonoddal. Minden eszköznek ugyanazon a Wi-Fi-n kell lennie.

A TV-s oldal és a telefonos kontroller is automatikusan teljes képernyőre vált (a böngészők csak felhasználói művelet – koppintás, kattintás vagy billentyű – után engedik, ezért az első érintésre lép érvénybe).

A TV-s oldal szintetizált hangeffekteket játszik (kockadobás, lépések, érmék, szerencsekártya, csillag, minijátékok, eredményhirdetés). A dobó telefon a saját dobásakor halk kockarázogató hangot játszik (rázás közben, majd a kocka megállásakor) – a többi telefon néma marad. A TV jobb alsó sarkában lévő **Hang: be / Hang: ki** gombbal bármikor némítható (a beállítás megjegyzésre kerül). Az első kattintásig a böngésző néma maradhat, mert csak felhasználói művelet után engedi a hangot (a telefonnál az első koppintás oldja fel).

Kézi indítás forráskódból (Node.js 18+ szükséges):

```bash
npm install
npm start
```

### Automatikus frissítés

A szerver induláskor ellenőrzi a GitHub legfrissebb kiadását (`BenJooYT/partijatek`), és kiírja az eredményt (jelenlegi verzió, legújabb kiadás, kiadás címe). Ha újabb verzió érhető el a rendszeredhez, lépésről lépésre tájékoztat a konzolon: letöltés százalékban, letöltött/össz méret, sebesség és hátralévő idő, majd ellenőrző összeg, kicsomagolás és fájlmásolás előrehaladása. Végül automatikusan újraindul az új verzióval, és kiírja a frissítés összegzését (pl. `v1.17.2 → v1.17.3`). Internet nélkül vagy ha már a legfrissebb verzió fut, azonnal indul.

A szerver **futás közben is** ellenőrzi a frissítéseket (alapból 5 percenként), így nem kell kézzel újraindítani: ha új verzió jelenik meg, háttérben letölti és telepíti a fájlokat, majd amint nincs aktív játék vagy nyitott szoba, automatikusan újraindul. Ha épp játék zajlik, a konzol jelzi, hogy az újraindítás vár a játék végére.

- Ellenőrzési időköz: `PARTIJATEK_UPDATE_INTERVAL_MS` (ms, alap `300000` = 5 perc; `0` kikapcsolja a háttér-ellenőrzést).
- Kikapcsolás: `PARTIJATEK_NO_UPDATE=1` környezeti változóval.
- Fejlesztői git-példányból (`.git` mappa) indítva az automatikus frissítés nem fut.

### A TV oldal automatikus megnyitása

Indításkor a szerver az alapértelmezett böngészőben automatikusan megnyitja a TV (házigazda) oldalt (`https://<szerver-ip>:3000/` vagy a `PUBLIC_URL`, ha be van állítva), így nem kell kézzel beírni a címet. Windows, macOS és asztali Linux (grafikus környezet) alatt működik; fej nélküli szerveren nem. Automatikus frissítés utáni újraindításnál is friss lapot nyit, és a már megnyitott TV/telefon oldalak verzióváltáskor maguktól újratöltődnek, így a frissített pálya, háttér és színpadok azonnal megjelennek.

- Kikapcsolás: `PARTIJATEK_NO_OPEN=1` környezeti változóval.

### Giroszkóp és mozgásérzékelő

A giroszkóp (dőléses minigame-ek) és a rázásos kockadobás csak **megbízható HTTPS** kapcsolaton működik. Ha az oldal nem megbízható kapcsolaton töltődik be, a telefon tetején piros figyelmeztető sáv jelenik meg, amely a tanúsítvány QR-kódjára irányít. iPhone/iPad esetén a giroszkóp engedélyét a minigame „Giroszkóp engedélyezése” gombjára koppintva (vagy a sáv megérintésével) kell megadni; a rázás engedélyét a „Rázás engedélyezése” gombbal. Ha az engedélyt elutasítod, a touch-es vezérlés (ujjhúzás a sávon) továbbra is működik.

### Tanúsítvány (első alkalommal, egyszeri)

A szerver HTTPS-t használ, hogy a telefonok mozgásérzékelője (giroszkóp) működjön – a Chrome csak HTTPS-en engedi. A tanúsítvány egy helyi gyökér-tanúsítvánnyal (**PartiMania Local CA**) van aláírva; ha ezt az eszközön egyszer megbízhatónak jelölöd, a böngésző **többé nem ír ki tanúsítvány-figyelmeztetést**.

A legegyszerűbb telepítés telefonon / TV-n:

1. A TV-s lobbyban olvasd be az **„1. Tanúsítvány”** QR-kódot (vagy nyisd meg a szerver által kiírt `http://<szerver-ip>:3001/trust` címet). Ez az oldal sima HTTP-n fut, tehát még figyelmeztetés nélkül nyílik meg.
2. Nyomd meg a **Tanúsítvány letöltése** gombot, és kövesd az oldalon megjelenő, eszközre szabott lépéseket:
   - **Android:** Beállítások → Biztonság → Titkosítás és hitelesítő adatok → Tanúsítvány telepítése → CA-tanúsítvány → a letöltött `partijatek-ca.crt` kiválasztása.
   - **iPhone / iPad:** a trust oldalon a „Tanúsítvány telepítése” gomb Safarihoz való `.mobileconfig` profilt tölt le → Beállítások → Letöltött profil → Telepítés → majd Általános → Névjegy → Tanúsítványok megbízhatósági beállításai → a „PartiMania Local CA” teljes megbízhatóságának bekapcsolása (ezt az iOS csak kézzel engedi).
   - **Windows:** futtasd a csomagban lévő `trust-ca.bat` fájlt (vagy dupla klikk a `certs\ca.crt` fájlra → telepítés a Megbízható legfelső szintű hitelesítésszolgáltatók közé).
   - **macOS:** futtasd a `./trust-ca.sh` szkriptet, vagy Kulcsfőzés → Rendszer → a „PartiMania Local CA” beállítása „Mindig megbízható”-ra.
   - **Linux / Chrome:** futtasd a `./trust-ca.sh` szkriptet (`certutil` / `libnss3-tools` szükséges).
3. Utána nyomd meg a **Játék megnyitása** gombot, vagy olvasd be a lobby **„2. Játék”** QR-kódját – az `https://<szerver-ip>:3000/play` oldal már figyelmeztetés nélkül töltődik be.

A TV/PC böngészőjén is érdemes egyszer telepíteni a CA-t (`trust-ca.bat` / `trust-ca.sh`), hogy a házigazda oldal is figyelmeztetés nélkül nyíljon. A tanúsítványok a `certs/` mappában vannak (`ca.pem` / `ca.crt` a helyi CA, `cert.pem` / `key.pem` a kiszolgáló tanúsítványa). A kiszolgáló tanúsítványa 397 napos, a helyi IP-cím változásakor vagy lejárat előtt automatikusan újragenerálódik; a régi, önállóan aláírt tanúsítvány első indításkor automatikusan lecserélődik. A tanúsítvány-oldal portja alapból `PORT + 1` (3001), a `TRUST_PORT` környezeti változóval módosítható (`TRUST_PORT=0` kikapcsolja).

### Megbízható nyilvános tanúsítvány (Let's Encrypt)

Ha nem akarsz helyi CA-t telepíteni (pl. iPhone Safarihoz), használhatsz nyilvános CA által aláírt tanúsítványt – ezt minden böngésző figyelmeztetés nélkül elfogadja:

- Tedd a tanúsítványt és a kulcsot a `certs/custom-cert.pem` és `certs/custom-key.pem` fájlokba (vagy add meg a `TLS_CERT` / `TLS_KEY` környezeti változókkal).
- Indítsd a szervert `PUBLIC_URL=https://partijatek.edr-mc.com:3000` környezeti változóval; a TV/telefon QR-kód és a kiírt cím ezt használja, a helyi CA-s trust oldal kikapcsol.
- A `cert-tool.js` segít a Let's Encrypt (DNS-01) tanúsítvány megszerzésében: manuális módban a `node cert-tool.js --begin` kiírja a GoDaddy DNS-be való TXT rekordot, majd a `node cert-tool.js --finish` befejezi és kiírja a `certs/custom-cert.pem` / `certs/custom-key.pem` fájlokat. GoDaddy API kulccsal (`GODADDY_API_KEY`, `GODADDY_API_SECRET`) automatikusan is működik: `node cert-tool.js --provider godaddy --zone edr-mc.com`.
- A `partijatek.edr-mc.com` A rekordjának a szerver LAN IP-jére kell mutatnia (vagy használj DHCP-foglalást / Cloudflare Tunnel-t).

## Játékmenet

1. A TV létrehoz egy 4 betűs szobakódot. A telefonokon írd be a kódot, válassz nevet és színt. Legfeljebb 12 játékos lehet, és mindenki csak szabad színt választhat (a foglalt színek letiltódnak).
2. A házigazda a TV-n kiválasztja a körök számát (5 / 8 / 10 / 15), majd elindítja a játékot.
3. Minden körben minden játékos dob egy **10 oldalú 3D kockával (d10, 1–10)**, és a pályán lépked. A saját körödben a kockát **felfelé húzva (swipe)** vagy a telefont **2 mp-ig rázva** dobhatsz – nincs külön DOBJ gomb. A kocka a telefonon valódi 3D modellként pörög: rázás közben a mozgásérzékelőre reagálva tumblingol, közben a telefon kockarázogató hangot ad, és ha megtelt a csík (vagy elhúztad), elpattan. A dobás a telefonon dől el (kliens-autoritatív): a kocka állapotát a telefon 20 Hz-en streameli a TV-nek, ami interpolálva, 60 fps-ben simán jeleníti meg. Ha az eszköz nem támogatja a mozgásérzékelőt (vagy az engedélyt elutasítottad), a swipe mindig működik – iPhone-on az első koppintáskor a böngésző egyszer engedélyt kér a mozgásérzékeléshez. A 107 mezős pályán három elágazás van; mindegyiknél választhatsz egy rövid belső út és egy sokkal hosszabb, kifelé kanyarodó, saját témájú kalandút között (+21–23 extra lépés). Ha a dobás elágazáshoz ér, a játékos a telefonján választ irányt (9 mp; időtúllépésnél a rövid út érvényesül). A TV kamerája csak az aktuális játékos környékét mutatja, és követi a bábukat lépés közben.
   - **Kék mező:** +3 érme
   - **Piros mező:** −2 érme
   - **? Szerencsekártya:** véletlen hatás (érmék, csillag, csere, adóbeszedés…)
   - **☘ Szerencsés mező:** +4 érme és egy véletlen tárgy (ha van hely a tarsolyban; különben csak az érmék)
   - **☠ Balszerencse:** −4 érme
   - **BOLT:** a telefonon egy tárgyat vásárolhatsz (15 mp)
   - **VS:** Kő-Papír-Olló párbaj egy véletlen ellenféllel – 5 érme a tét, első a 2 győzelemig (max. 5 kör; 6 mp választás és 2,4 mp felfedés körönként, döntetlen esetén nincs éremcsere)
   - **Csillagmező** (arany ragyogás): 20 érméért csillagot vehetsz (csillagkuponnal 10 érme); **rá is lépsz vagy csak áthaladsz rajta**, a vásárlási kérdés megjelenik (ha megvan az ára), és a maradék lépéseid ezután folytatódnak; megvásárlás után a csillag új, szabad kék mezőre költözik
   - **⚠ Csapda:** válassz a telefonon: fizetsz 5 érmét, vagy kimarad a következő dobásod (9 mp; időtúllépésnél fizetsz, ha tudsz, különben kimaradsz)
   - **⇄ Csere:** helyet cserélsz egy véletlen másik játékossal
   - **CSŐ:** átcsúszol a páros cső másik kijáratára (a főkörön 4 ↔ 18, a két hosszú kalandúton 72 ↔ 97)
   - **KÁRTYA:** három felforduló eseménykártya közül választasz a telefonon (12 mp) – a kiválasztott módosító az egész társaságra érvényes, amíg egy másik kártyamezőre lépés le nem cseréli
4. A kör végén mindenki egyszerre játszik egy minijátékot. A játékok három formátumúak lehetnek:
   - **Mindenki mindenki ellen:** a helyezés érmei (2 játékosnál 6, 3; 3 játékosnál 6, 3, 2; 4 vagy több játékosnál 6, 5, 4, 3, 2, 1, majd 0).
   - **Csapat vs csapat:** a két csapatot a játék sorsolja (Piros csapat / Kék csapat); ha az egyik csapat nyer, minden tagja +10 érmét kap, döntetlennél mindkét csapat +5-öt.
   - **1 mindenki ellen:** egy játékos a többiek ellen játszik (pl. Szellem a Szellemvadászok ellen, Tolvaj az Őrök ellen). Ha a magányos játékos nyer, +10 érme jár; ha a többiek nyernek, mindenki +5 érmét kap (egyetlen ellenfél esetén +10).
5. A játék végén a legtöbb csillaggal (majd a legtöbb érmével) rendelkező játékos nyer. A TV-n az „Új játék” gombbal a csatlakozott játékosokkal újrakezdhető.

### Tárgyak (tarsoly, legfeljebb 3)

| Tárgy | Ár | Hatás |
| --- | --- | --- |
| **Szélfúvó** | 5 érme | A következő dobásnál +2 lépés (a saját köröd elején, dobás előtt használható) |
| **Tolvajkesztyű** | 7 érme | Ellopsz 3 érmét a leggazdagabb ellenféltől (a saját köröd elején használható) |
| **Csillagkupon** | 10 érme | Passzív: a következő csillagvásárlás csak 10 érmébe kerül, a kupon felhasználódik |

A tárgyakat a **BOLT** mezőn lehet megvenni, a szerencsés mezők pedig véletlen tárgyat adnak. A telefon pályaképernyőjén a „Tárgyaid” panel mutatja őket, és a saját körödben a használható tárgyak mellett **Használ** gomb jelenik meg.

### Eseménykártyák (kör-módosítók)

A **KÁRTYA** mezőre lépő játékos a telefonján – és a tévén is látványosan – három felforduló kártya közül választ egyet. A kiválasztott kártya mindenkire egyszerre érvényes, amíg valaki más kártyamezőre nem lép és le nem cseréli (a felkínált lapok között az aktív kártya nem szerepel):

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

| Minijáték | Leírás | Vezérlés |
| --- | --- | --- |
| **Gombnyomás** | Nyomkodd a gombot, amilyen gyorsan csak tudod – 25 másodperc | érintés |
| **Időzítés** | 12 kör: állítsd meg a csúszkát, amikor középen van – a pontosság a telefonon látott pozícióból számol (kliensoldali mérés) | érintés |
| **Színválasztás** | 15 kör: válaszd ki a kijelzett színt a lehető leggyorsabban – az átlagos tippelési idő számít, rossz tipp = maximális idő | érintés |
| **Akadálykerülés** | Döntsd a telefont balra-jobbra, és kerüld el a lehulló akadályokat – 55 mp, egyre gyorsuló akadályokkal | giroszkóp (vagy ujjal húzható sáv) |
| **Villámreakció** | Amikor zöldre vált, koppints a leggyorsabban – 10 kör, átlagos reakcióidő (korai koppintás = büntetés) | érintés |
| **Dobpergés** | Koppints a ritmusra – 120 ütés, átlagos eltérés ezredmásodpercben | érintés |
| **Vakondütés** | Üsd meg a felbukkanó vakondokat 55 másodperc alatt | érintés |
| **Ujjtorna** | Kövesd a nyilakat: húzd az ujjad a jelzett irányba, vagy koppints – 40 parancs, 90 mp-es időkeret, rossz mozdulat = +0,5 mp | érintés (húzás) |
| **Csillagfogó** | Döntsd a telefont, és kapd el a hulló csillagokat – kerüld a bombákat, 55 mp | giroszkóp (vagy ujjal húzható sáv) |
| **Buborékbunyó** | Lökd ki a többieket a ringből – a ring lassan szűkül, 52 mp-en át kell a porondon maradni | virtuális joystick |
| **Pörgős bunyó** | Töltsd fel a lökést, és zúdítsd a többiekre – 48 mp-en át maradj a ringben | joystick + tölthető lökés gomb |
| **Zászlóparancs** | Figyeld a tévét, és nyomd meg a zászló színét – 18 kör, aki hibázik vagy elkésik, életet veszít | érintés (4 színes gomb) |
| **Forró krumpli** | Add tovább a bombát, mielőtt rajtad robban – minden bomba véletlenszerűen 5–20 mp után robban, az életek elfogyásával kiestél, és addig megy, amíg csak egy játékos marad (2 fő: 3 élet, 3 fő: 2 élet, 4+ fő: 1 élet) | érintés (nagy TOVÁBB gomb) |
| **Billegő bajnokság** | Döntsd a keretet, görgesd a teknőst, és fedd fel az 5×5-ös táblát 4 körben elsőként | virtuális joystick |
| **Zsákmányfogó** | Vedd célba a többieket, lopj érmét, és rázd le, aki megfogott – 55 mp | joystick + MEGRAGAD / SZABADULJ |
| **Kötélhúzás** | **Csapat vs csapat:** 5 kör × 5 mp (összesen 25 mp) – húzd át a kötelet a saját oldaladra a csapatoddal, a legtöbb kört nyerő csapat győz | érintés (HÚZD! gomb) |
| **Rakétaroham** | **Csapat vs csapat:** nyomkodd a gombot, és töltsétek fel a csapatotok rakétáját elsőként 540 pontig (90 mp); a pontok a csapatlétszámmal normalizáltak | érintés (HAJTS! gomb) |
| **Csapatstaféta** | **Csapat vs csapat:** váltott váltásban csak az aktív futó nyomhat – 45 nyomásos váltásokkal 540 pontért versenyeztek (90 mp) | érintés (FUTOK! gomb) |
| **Kísértetjárás** | **1 mindenki ellen:** a Szellem 13 körön át szobát választ (2,6 mp választás + 2 mp felfedés), a Szellemvadászok közösen keresik – ki találja el többször? | érintés (szobagombok) |
| **Bankrabló** | **1 mindenki ellen:** a Tolvaj a zsákmányt, az Őrök a riasztást töltik – ki ér előbb 560 pontig? (90 mp) | érintés (LOPAKODJ! / RIASZTÁS!) |
| **Izzófutás** | Fuss az izzóval a szellemek elől 500 lépésen át a foglalatig – üss, ha Boo támad (90 mp) | érintés (FUTÁS! / ÜTÉS!) |

A csapat- és 1 mindenki elleni játékoknál a TV és a telefon is kiírja a csapatot/szerepet (pl. „Te vagy a Szellem”), és az eredményhirdetés csapatszintű érméket oszt.

A giroszkóp alapértéke a kör elején kalibrálódik – tartsd egyenesen a telefont, amíg a visszaszámlálás tart. Ha a mozgásérzékelő nem érhető el, az alsó sávon ujjal is lehet irányítani.

## Fájlok

- `server.js` – HTTPS szerver (helyi CA-val aláírt tanúsítvánnyal és a tanúsítvány-telepítő oldallal), szobák, Socket.IO események
- `trust-ca.sh`, `trust-ca.bat` – a helyi PartiMania Local CA megbízhatóvá tétele a házigazda gépén (macOS / Linux, illetve Windows)
- `game.js` – szoba-/körlogika, 107 mezős elágazó pálya (három hosszú, kifelé kanyarodó, saját témájú kalandúttal), mezőgimmickek (csapda, csere, cső, eseménykártyák), szerencsekártyák, tárgyak, bolt, párbaj, pontozás
- `public/board-scene.js`, `board-scene.css` – a többvilágú pályavilág (Csillagfény-erdő fő sziget + Fagyos csúcs, Sivatagi karaván és Parázs szurdok elágazó világok; görbe ösvények, tavak, épületek, díszletek és animációk) generálása; ugyanezt használja a TV és az előnézeti térkép
- `minigames.js` – a huszonegy minijáték szerveroldali logikája (mindenki mindenki ellen, csapat vs csapat és 1 mindenki ellen formátumokkal; a reakcióidős játékok mérése kliensoldali; a látványos közös-tévés játékok szerveroldali fizikával és 20 Hz-es, interpolált pillanatképekkel futnak)
- `public/host.html`, `host.js`, `host.css` – TV oldal
- `public/d10.js` – a 10 oldalú 3D kocka canvases modellje, szögkészlete és interpolálható pörgés-animációja
- `public/sfx.js` – hangeffektek (Web Audio szintézis, külső hangfájlok nélkül): TV-oldali effektek, valamint a dobó telefon kockarázogató és kocka-megállási hangjai
- `public/play.html`, `player.js`, `player.css` – telefon kontroller
- `public/common.css` – közös stílusok

## Tippek

- Ha a telefon nem éri el a szervert: ellenőrizd, hogy ugyanazon a Wi-Fi-n van-e, és hogy a router/Windows tűzfal engedi-e a 3000-es portot.
- A TV oldal és a telefonok is automatikusan újracsatlakoznak hálózati megszakadás esetén (telefonon a szobakód és a játékos azonosító a böngésző munkamenetében marad).
- Másik port: `PORT=4000 npm start`.
