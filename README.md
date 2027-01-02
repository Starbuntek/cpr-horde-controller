# CPR Horde Controller — 0.3.2

Pierwszy prototyp modułu do Foundry VTT **V12** z systemem Cyberpunk RED Core (`cyberpunk-red-core`). Działa na danych sceny jako pomoc MG: nie zastępuje systemu CPR, nie korzysta z zewnętrznego API AI, nie wysyła danych i nie wymaga dodatkowego modułu.

**Zgodność:** moduł nadal jest przeznaczona dla Cyberpunk RED Core na Foundry V12. Inne systemy, np. kampania WoW na D&D 5e, będą wymagać adaptera statystyk MOVE/PZ, osłon oraz testu API w używanej wersji Foundry. Sam interfejs nie jest zależny od CPR.

## Instalacja (najpierw w kopii/testowym świecie)

**Manifest instalacyjny / aktualizacyjny:**

`https://github.com/Starbuntek/cpr-horde-controller/releases/latest/download/module.json`

W Foundry lub Forge Bazaar wybierz instalację z adresu manifestu; nowsze wydania będą wykrywane przez standardowe sprawdzanie aktualizacji. Zatrzymaj lub przeładuj świat zgodnie z wymaganiami hostingu. 0.2.1 zawiera mechanikę 0.2.0, dodaje dystrybucję przez manifest. Nie publikujemy danych świata, map ani postaci.

- **Lokalnie**: rozpakuj ZIP, tak żeby `Data/modules/cpr-horde-controller/module.json` znajdował się w tej lokalizacji. Uruchom ponownie Foundry, włącz „CPR Horde Controller” w Manage Modules świata Cyberpunk RED.
- **The Forge**: w Game Configuration / Table Tools uruchom Import Wizard, wskaż ZIP lub wypakowany folder `cpr-horde-controller` i wybierz import jako moduł niestandardowy, jeśli opcja jest dostępna. Włącz go w świecie. Nie wgrywaj na produkcję bez kopii zapasowej.
- Potwierdź przed sesją, że świat nadal ma V12; ostatnie wydania CPR na V12 to seria 0.92.x (wg znaczników wydania ostatnie 0.92.4). Inna wersja Foundry wymaga osobnego dostosowania.
- Jeżeli przycisk na lewym pasku nie jest widoczny, stwórz makro typu Script z treścią: `game.modules.get('cpr-horde-controller').api.open();` i uruchom jako MG.

## Szybki test na scenie

1. Na kwadratowej siatce ustaw kilka przykładowych NPC z tokenami 1×1 i dwa cele. Tokeny hordy muszą być odkryte, aby nie poruszyć przypadkiem przygotowanych ukrytych jednostek.
2. Zaznacz NPC, otwórz ikonę grupy osób na narzędziach tokenów i kliknij **Dodaj NPC do hordy**. Zaznacz cel i kliknij **Dodaj cel / sojusznika graczy**, albo wskaż cele standardowym T Foundry. Domyślny tryb **Gracze + oznaczone NPC** wykrywa widoczne postacie przypisane graczom, łączy je z ręcznie oznaczonymi celami (np. pomocniczy NPC korposa) i nie zawęża grupy do pojedynczego T. Jeżeli chcesz rozliczać wyłącznie ręcznie wybrane cele, przełącz na **Tylko ręcznie wskazane (T)**. Przycisk **Wykryj graczy** zaznacza automatyczną grupę jako cele.
3. Opcjonalnie zaznacz tokeny osłon. Kliknij **Oznacz osłonę**. Tokeny utworzone przez Diwako jako Cover Helper są wykrywane po nazwie aktora. Osłony są nakładkami na planszę: planer pozwala przez nie przejść, również gdy mają 0 PZ. Jeśli jakiś obiekt ma naprawdę nie przepuszczać ruchu, ustaw zwykłą ścianę Foundry. Inne tokeny nadal blokują ruch. Osłona 0 PZ przestaje być brana pod uwagę jako ochrona. Jeśli chcesz świadomie pokazać osłonę graczom, zaznacz ją i kliknij **Pokaż zaznaczone osłony** (ustawia widoczność oraz paski HP). Obiekty muszą być tokenami z grafiką — moduł nie generuje grafiki stolika ani nie obsługuje tiles w tej wersji.
4. Wybierz profil **Wręcz — koordynacja** lub **Wręcz + osłony**. Domyślnie moduł odczytuje MOVE z karty każdego NPC i ustala bezpośrednio limit pól według MOVE (np. MOVE 5 daje 5 pól, niezależnie od skali dystansu ustawionej w Foundry). Wyłącz **MOVE z karty postaci**, aby ustawić wspólny ręczny limit. Ten limit jest też używany, jeśli NPC nie ma danych MOVE. Limit prototypu to 24 pola. Nie potwierdzono jeszcze wszystkich modyfikatorów aktywnych efektów i obrażeń: w razie różnicy użyj ręcznego limitu.
5. Wybierz **Koordynowany** rozdział celów, żeby horda nie skupiała się na jednym graczu. Ruch preferuje wolne sektory wokół celu zamiast kolejki za innym NPC; kontakt wręcz pozostaje priorytetem. Jeśli brak ruchu lub wolnego przejścia, NPC nie obchodzi przeszkód na siłę. Wybierz opcjonalny **Priorytet zagrożenia** — wybrana postać ma większą wagę oraz o jednego NPC większy limit przydziału, jeżeli jest osiągalna. Inni gracze nadal są brani pod uwagę. Tryb **Najbliższy** znosi limit rozdziału. Kliknij **Oblicz plan**. Sprawdź propozycję: liczba pól, wybrany cel, orientacyjny kontakt wręcz i ewentualna osłona. Dopiero **Wykonaj ruch** przesuwa tokeny. Ruch idzie po bokach pól, omija zajęte miejsca postaci i ściany przy pomocy API Foundry. Zamknięte i zablokowane drzwi są dodatkowo sprawdzane niezależnie od ustawień ruchu ścian; otwarte drzwi przepuszczają. Tokeny osłon nie blokują ruchu. Podgląd pokazuje liczbę NPC przydzielonych do każdego celu. Nie jest to pełny planer dowolnych map i pięter.
6. **Karta** przy gotowym NPC otwiera jego zwykły arkusz i zaznacza cel w Foundry. Atak, wynik, obrażenia, efekty i rozstrzygnięcie reguły osłony pozostają w CPR/MG. Moduł nie zmienia PZ, przedmiotów ani obrażeń.
7. Sprawdź **Cofnij ruch** (cofa tylko ostatnie pozycje, nie inne efekty/rzuty; zmiana pozycji przez kogoś innego blokuje cofnięcie). Jeżeli coś zmienisz między podglądem a wykonaniem, plan trzeba obliczyć ponownie.
8. Opcjonalnie: przed rozpoczęciem walki dodaj hordę do standardowego Combat Trackera; przycisk **Wspólna inicjatywa** wykonuje systemowy rzut pierwszego NPC i przypisuje ten sam wynik pozostałym. Nie zmienia wcześniejszych wyników i nie scala tur. Używaj tylko wtedy, gdy chcesz wspólnej inicjatywy.

## Trasy patroli (0.3.2)

- W sekcji **Patrole NPC** wpisz nazwę (np. Patrol A). Na warstwie Tiles zaznacz znacznik punktu i kliknij **Dodaj punkt Tile**. Numer 0 dodaje następny numer automatycznie. Powtórz dla pozostałych punktów; możesz oznaczyć większy Tile jako obszar docelowy kilku NPC. Trasa jest zapętlona.
- Zaznacz jeden lub kilka tokenów już oznaczonych jako horda i kliknij **Przypisz trasę NPC**. Profil **Patrol po trasie** planuje wyłącznie ich ruch. Wybierz Oblicz plan i Wykonaj ruch, jak wcześniej. Punkty patrolu i przypisania pozostają w tej scenie.
- Planowanie próbuje znaleźć trasę do punktu do 3 tur naprzód (minimalnie 12 pól, maks. 64) i wykonuje jedynie bieżący MOVE. Zamknięte drzwi respektowane. Odległe, niedostępne punkty mogą wymagać dodatkowego punktu pośredniego.
- Jeżeli wspólny wzrok wykryje cel, patrol zatrzyma się także w trakcie wykonywania ruchu. Podczas poszukiwania patrol jest wstrzymany; użyj profilu Poszukiwanie. Po uspokojeniu alarmu wznów patrol. Moduł nie wykonuje ataków samodzielnie. Cofnięcie ruchu przywraca również poprzedni punkt trasy.

## Pamięć, alarm i kamery (0.3.0)

- Rozwiń **Pamięć i alarm**, włącz **Zbieraj obserwacje** i zostaw włączony wspólny wzrok. Dane są zapisywane lokalnie w aktualnej scenie. Pozycja, rozmiar i nazwa są zapamiętywane tylko dla wykrytych tokenów; po utracie widzenia ostatni zapis nie podąża za graczem. Możesz określić liczbę kroków pamięci (domyślnie 3).
- **Krok obserwacji** przesuwa licznik o jeden. Pierwsze wykrycie to podejrzenie, utrzymany kontakt przez krok wywołuje alarm; po utracie kontaktu następuje poszukiwanie do wyczerpania zapisów lub sprawdzenia miejsc. Czas nie biegnie samoczynnie i nie zmienia tur walki.
- Profil **Poszukiwanie ostatniej pozycji** rozplanowuje ruch do zapisanych punktów (nie do ukrytych tokenów), wyłącznie w granicach MOVE. Bez rzutu i bez ataku. Po dotarciu do zapisanego punktu bez wykrycia, miejsce jest oznaczane jako sprawdzone.
- Zaznacz tokeny kamer z Vision, ustaw łuk i krok (domyślnie 180° i 45°), kliknij **Włącz obrót zaznaczonych**. Każdy krok obserwacji obraca je w zadanym łuku i aktualizuje wspólne widzenie. Kamery nieruchome pod względem położenia. Można zatrzymać obrót albo wyłączyć Vision, by przestały obserwować. Patrole NPC są dostępne od 0.3.2.

## Poprawka widoczności (0.2.2)

Wspólne widzenie i wycofanie sprawdzają środek oraz 16 punktów przy obrysie tokenu. Jeżeli fragment tokenu wystaje zza ściany, nie jest uznawany za całkowicie ukryty przed znanymi obserwatorami. Nadal jest to geometryczne przybliżenie, a niewykryty gracz może widzieć NPC.

## Kalkulacja ryzyka (0.2.0)

- W **Widoczność celów** przypisz ocenę zagrożenia każdej postaci (0–100; domyślnie 10). Zapisywana w ustawieniach świata dla identyfikatora aktora. Przykład Solo 20, Korpo 3. Wpływa na rozdział celów i ocenę stref, ręczny priorytet nadal działa.
- W **Kalkulacja ryzyka Aresa** ustaw znaną liczebność drużyny (np. 6; 0 pobiera liczbę kandydatów aktualnej sceny) i promień założenia, że drużyna trzyma się blisko (domyślnie 12 pól). Ares sumuje oceny wykrytych w Regionie, częściowo uwzględnia oceny wykrytych w pobliżu, a za niewykrytych nalicza szacunkową niepewność. Nie korzysta z rzeczywistych pozycji niewykrytych graczy.
- **Region tylko analizy** pozwala oznaczyć halę, korytarz albo pokój, którego nie chcesz traktować jak schronienie. Oceny wszystkich oznaczonych stref widzisz w kalkulacji. Odwrót wybiera najniższe ryzyko spośród osiągalnych miejsc; przy podobnym ryzyku preferuje wyjście. Gdy najkorzystniejszym miejscem pozostaje bieżące schronienie, NPC może nie ruszać się dalej. Nie zakłada, że region bez wykrytego gracza jest na pewno pusty.

## Oznaczone strefy odwrotu (0.1.9)

- Na warstwie Tiles zaznacz jeden lub kilka tile wskazujących miejsce wyjścia. W panelu **Przygotowanie sceny** kliknij **Tile odwrotu**. Na warstwie Regions narysuj obszar bezpiecznego pomieszczenia, zaznacz go i kliknij **Region schronienia**. To ręczna klasyfikacja MG; moduł jeszcze nie rozpoznaje automatycznie pokojów z układu ścian. Zaznaczenie nie zmienia wyglądu ani widoczności obiektów.
- Odwrót preferuje osiągalną strefę wyjścia, następnie oznaczone schronienie, następnie zwykłą kryjówkę. Strefa, w której znajduje się wykryty cel, jest pomijana. Nie zdradza położenia ukrytych graczy. Drzwi pozostają zgodne z blokadami ruchu, NPC nie otwierają ani nie zamykają ich automatycznie.
- Plan sprawdza trasę maksymalnie na dwie tury naprzód (do 64 pól), ale wykonuje tylko 2× MOVE bieżącej tury. Odwrót do oznaczonej strefy działa także po utracie kontaktu z graczami. Po osiągnięciu strefy NPC może pozostać na miejscu. W razie braku osiągalnej strefy stosuje zwykłe wycofanie, jeśli zna pozycję zagrożenia.

## Nowe profile ruchu (0.1.8)

- **Wycofanie — bieg (2× MOVE):** NPC wykorzystuje maksymalnie dwukrotność własnego MOVE. Priorytetem jest dotarcie poza linię wzroku wszystkich znanych celów (ściany typu sight), a jeśli to niemożliwe, zwiększenie dystansu. Zwykła osłona bez ściany blokującej wzrok nie oznacza niewidoczności. Profil nie proponuje ataku. Używa akcji biegu i ruchu w CPR.
- **Szarża — 2× MOVE + atak:** reguła własna kampanii, nie standardowa akcja CPR. Planer zbliża NPC do celu z podwójnym limitem ruchu. Po ruchu karta NPC + cel dostępna jest przy kontakcie wręcz, atak rozlicza MG. Nie rozlicza akcji ani obrażeń automatycznie.
- Ręczny limit oznacza bazowy MOVE, także podwajany w obu profilach. Maksymalny bazowy limit to 24, czyli 48 pól dla biegu lub szarży. Ruch nadal respektuje granice, inne NPC i zamknięte drzwi. Jeśli nie ma znanych celów, nie zgaduje ich położenia.

## Panel sterowania (0.1.7)

Panel ma trzy etapy: przygotowanie, ustawienia, plan i wykonanie. Szczegóły widoczności i lista NPC są zwijane, a NPC o tej samej nazwie dostają w panelu stabilne numery (bez zmiany nazw tokenów na mapie). Kliknięcie nazwy NPC w planie wskazuje jego token. Wskaźniki w nagłówku pokazują liczebność, widoczne cele, osłony i kamery.

## Wspólny wzrok Aresa (0.1.5)

- Na tokenach hordy włącz Vision, ustaw Sight Range oraz Vision Angle w zakładce Vision. Moduł domyślnie ma włączony **Wspólny wzrok grupy**.
- Zasięg jest w jednostkach dystansu sceny, tak jak konfiguracja Foundry: na siatce ustawionej na 5 jednostek/pole zasięg 15 oznacza 3 pola. To nie jest MOVE. Zasięg 0 oznacza normalny wzrok: obserwator wykrywa oświetlone cele, jeśli światło i ściany na to pozwalają. Dodatni zasięg to twardy limit Aresa, również w oświetlonych pomieszczeniach; null oznacza brak limitu.
- Widoczność jest obliczana dla każdego tokenu oddzielnie za pomocą poligonu typu sight Foundry, z uwzględnieniem ścian blokujących widzenie, kąta i obrotu. Nie zależy od tego, co globalnie widzi MG. Cel trafia do wspólnej puli, jeśli przynajmniej jedno oko go widzi. Jeśli żadne nie widzi żadnego celu, przycisk planu wstrzyma ruch zamiast znać pozycje z ukrycia. Widoczność jest ponownie sprawdzana przy każdym planie i otwarciu karty NPC + cel. Zaplanowany ruch wykorzystuje informacje z chwili rozpoczęcia zatwierdzonego planu.
- Dla zasięgu 0 używamy natywnego testu oświetlenia Foundry i zakresu Light Perception. Nie obsługujemy jeszcze specjalnych trybów detekcji ani efektów niewidzialności innych niż ukryty token. Można je dodać później. Oznaczenie tokenu jako hidden usuwa go z puli wroga.
- **Oznacz kamerę**: zaznacz osobny token ostrożnie rozmieszczony na scenie, włącz mu Vision i ustaw zasięg/kąt, po czym kliknij przycisk. Dostarcza obraz hordzie, ale nie porusza się i nie blokuje ruchu. Może być ukrytym znacznikiem MG. Aby wyłączyć kamerę, wyłącz jej Vision, usuń jej oznaczenie albo ustaw 0 HP, jeśli token ma HP. Kamerę można zostawić na dalszy etap — bez niej działa wzrok samych NPC.
- Panel pokazuje liczbę aktywnych oczu i które cele są widziane oraz przez ilu obserwatorów. Wyłącz **Wspólny wzrok grupy**, jeśli chcesz ręcznie zignorować ograniczenia na scenie testowej.

## Co jest działające w prototypie i co dopracowujemy później

- Trwałe nazwy/role tokenów, masowe zaznaczanie, wybór celu, panel MG i podgląd ruchu.
- Cztery zapisywane profile zachowania w świecie. W profilu z osłonami planer preferuje użyteczne położenie za obiektem, nie jest to model AI ani gwarancja osłony RAW.
- Odkrywanie istniejących osłon z paskiem HP, opcjonalna inicjatywa, cofanie ruchu.
- **Następne kroki**: sprawdzenie na prawdziwym świecie V12/CPR; integracja z konkretnym szybkim makrem osłon użytkownika, test dodatkowych modyfikatorów MOVE i ran, obsługa ruchomych grafik/tile, oświetlenia i specjalnych efektów percepcji, testy właściwych rzutów i rozszerzanie zachowań. Nie uruchamiaj automatycznie ruchu kilka razy w tej samej turze; wersja 0.1 nie blokuje wielokrotnej akcji w rundzie.

## Struktura kodu do nauki

- `module.json`: identyfikator, wersja, system, zgodność i pliki ładowane przez Foundry.
- `scripts/planner.mjs`: obliczanie położenia na planszy i rozdzielenie miejsc, bez zależności od Foundry; dobry pierwszy plik do samodzielnych zmian.
- `scripts/vision.mjs`: osobne pola widzenia i sumowanie obserwacji.
- `scripts/doors.mjs`: dodatkowa kontrola przejścia przez zamknięte drzwi.
- `scripts/panel.mjs`: szablony panelu i czytelne numery tokenów; zmiany wyłącznie wizualne.
- `scripts/main.mjs`: adapter Foundry, operacje na flagach i pozycjach, przyciski panelu, hooki i połączenie z planerem. Komentarze numerują główne sekcje.
- `styles/horde.css`: wygląd panelu.
- `tests/`: testy logiki planszy i symulacja części API Foundry. Uruchom `node --test tests/*.test.mjs` w katalogu modułu (Node.js 18+). Nie wymagają Foundry.

Uwaga: testy lokalne sprawdzają logikę oraz wybrane operacje przy użyciu atrap API, nie są testem na prawdziwym serwerze. Dopóki użytkownik nie potwierdzi załadowania w swoim świecie, to kandydat do testów, nie gotowa wersja produkcyjna.

## Źródła API
- https://foundryvtt.com/article/module-development/
- https://foundryvtt.com/api/v12/classes/client.Token.html
- https://foundryvtt.com/api/v12/classes/client.Combat.html
- https://foundryvtt.com/api/v12/classes/client.Dialog.html
- https://foundryvtt.com/api/v12/classes/client.User.html
- https://rtalsoriangames.com/wp-content/uploads/2024/07/RTG-CPR-DLC-Edgerunner-Folio.pdf
- https://forums.forge-vtt.com/t/how-to-upload-a-modified-version-of-a-module-system/10510

- https://foundryvtt.com/api/v12/classes/client.PointSourcePolygon.html
- https://foundryvtt.com/api/v12/interfaces/foundry.types.TokenSightData.html


### Wspólny krok Aresa (0.3.2)

Włącz wspólny wzrok oraz zbieranie obserwacji, przygotuj trasy i kliknij **Krok Aresa** w sekcji Pamięć i alarm. Przycisk obraca kamery, przesuwa zegar obserwacji o jeden krok i wybiera zachowanie sceny:
- Spokój: planuje dalszy patrol NPC z przypisaną trasą.
- Podejrzenie lub alarm: wstrzymuje automatyczny ruch; MG może wybrać dowolny profil ręczny.
- Poszukiwanie: planuje ruch do ostatniego zapamiętanego punktu, nie do ukrytej pozycji postaci. Po wykryciu przerywa ruch.
- Po sprawdzeniu lub wygaśnięciu ostatnich obserwacji wraca do patrolu.

Plan ruchu zatwierdza MG osobnym przyciskiem. Krok nie wykonuje ataków. Ręczne **Oblicz plan** w profilu Ares przelicza plan bez przesuwania zegara.

### Poszukiwania w Regionach (0.3.3)

Zaznacz każdy Region pomieszczenia w Foundry i użyj **Region analizy / poszukiwań** (lub istniejącego Regionu schronienia). Nie trzeba rysować dodatkowych obszarów. Region może być nieregularnym wielokątem; najlepiej, by Regiony sąsiadowały, a nie nakładały się. Przycisk **Krok Aresa** przeniesiono do głównej sekcji Plan i wykonanie; pozostałe profile są w zwijanych Ustawieniach i sterowaniu ręcznym.

Po dojściu do ostatniej obserwacji tryb Aresa ma dodatkowe maksymalnie sześć kroków na sprawdzanie Regionów do sześciu pól od zapamiętanego punktu. Wybiera osiągalny punkt w innym, jeszcze niesprawdzonym Regionie. Jeśli dojście blokują zwykłe zamknięte, ale nie zablokowane drzwi, proponuje podejście i otwarcie drzwi. Zatwierdzenie planu otworzy drzwi, a następny Krok Aresa sprawdzi nową widoczność i przygotuje wejście. Nie otwiera drzwi sekretnych ani zamkniętych na klucz; nie przechodzi przez ściany. Nie zna aktualnej pozycji niewidocznego gracza. Wejście do Regionu oznacza wstępne sprawdzenie, nie gwarancję pełnego przeszukania każdego zakamarka. Cofnij ruch cofa pozycje, nie zamyka drzwi i nie usuwa obserwacji. Brak kolejnego osiągalnego Regionu można zatwierdzić przyciskiem Wykonaj ruch, aby zakończyć etap i wrócić do patrolowania.

### Priorytety patroli i reakcja na alarm (0.3.4)

W głównej sekcji wybierz **Tryb Aresa**, jeśli chcesz automatycznie dobierać profil do stanu pamięci. **Krok wybranego profilu** teraz zachowuje profil wybrany przez MG i wykonuje krok obserwacji (jeżeli pamięć i wspólny wzrok są włączone), a następnie oblicza plan. Nie nadpisuje ręcznego wyboru. W głównej sekcji ustaw **Reakcję Aresa na alarm**; domyślnie czeka na decyzję MG, ale można wybrać istniejący profil ruchu. Rzuty i obrażenia nadal nie są wykonywane automatycznie.

W sekcji **Patrole NPC** wybierz strategię **Zmienne priorytety**. Dodawaj punkty Tile z wagą 1–5 albo zaznacz istniejące punkty i wybierz **Zmień wagę zaznaczonych**. Przypisz jednostki do tej samej nazwanej trasy, którą chcesz wykorzystywać jako pulę punktów. Moduł proponuje różne dostępne punkty na podstawie wagi, czasu od wizyty i niedawnych faktycznie zapisanych obserwacji z mapy RPG; wykonanie jest ograniczone zwykłym MOVE i sprawdzane przez Foundry. Sygnały zanikają po 12 krokach obserwacji, a wizyta jest zapisywana przy zatwierdzeniu planu. Cofnięcie ruchu przywraca historię wizyt, o ile nikt jej nie zmienił. Bez pamięci działa sama priorytetyzacja statyczna. Stara strategia **Stała kolejność** pozostaje dostępna.

### Poprawka widzenia na ukośnych ścianach (0.3.5)

W jednej płaszczyźnie mapy używamy dostosowanego przez Foundry V12 punktu widzenia tokenu. Dodatkowo, gdy środek obserwatora znajduje się przy granicy pełnej ściany blokującej wzrok (do 18% rozmiaru pola), jego obserwacje nie są przekazywane grupie. W panelu Widoczność celów zobaczysz, które tokeny pominięto z tego powodu. Promienie do próbek tokenu nie mogą przecinać zwykłych, dwukierunkowych pełnych ścian. Otwarte drzwi, ściany przezroczyste i kierunkowe nadal korzystają z natywnego widzenia. Pozostałe źródła widzenia pozostają aktywne. Plan ruchu unika też pól, których środek znajduje się zbyt blisko ściany blokującej ruch; token już stojący na granicy może się z niej odsunąć. Po aktualizacji wyczyść pamięć raz w scenie testowej, aby usunąć wcześniejsze błędne obserwacje.

### Widok Sesja i Debug (0.3.6)

Na górze panelu można wybrać **Sesja** (domyślnie, skrócony widok) lub **Debug / konfiguracja** (wszystkie dotychczasowe ustawienia i diagnostyka). Widok Sesja pokazuje stan pamięci, aktualny profil, reakcję na alarm, plan, Krok, Wykonaj ruch, Cofnij ruch oraz Przelicz bez kroku. W Debug znajdziesz oznaczenia NPC, Regiony, szersze ustawienia ruchu, widoczność, parametry pamięci, kamery, trasy i ryzyko. Widok jest indywidualnym ustawieniem klienta, a przełączenie nie zmienia profilu, ruchu, pamięci ani planu. Okno jest mniejsze w widoku sesji.

### Drzwi i szybkie tworzenie punktów (0.3.7)

Domyślna reguła **Odblokowane: bez otwierania** pozwala tokenom NPC przechodzić przez zwykłe zamknięte, ale nie zablokowane drzwi bez zmiany dokumentu i bez ujawniania widoku przez zamkniętą ścianę. Drzwi zamknięte na klucz, drzwi sekretne i zwykłe ściany nadal blokują ruch. W Debug → Zaawansowane ustawienia można wrócić do poprzedniego zachowania **Otwieraj przy poszukiwaniu**.

W Debug → Patrole NPC wpisz nazwę trasy i wagę, kliknij **Umieść punkty**, a następnie klikaj kolejne pola na mapie. Moduł tworzy Tile 1×1 ukryty dla graczy, automatycznie zapisuje trasę, wagę i kolejny numer. Ponowne kliknięcie przycisku lub Esc wyłącza dodawanie. Przycisk **Oznacz istniejący Tile** zachowuje dotychczasowe ręczne oznaczanie. Nie można przypadkiem dodać dwóch punktów tej samej trasy w tym samym polu narzędziem automatycznym.

### Edytor Tile Controls i automatyczny przydział (0.3.8)

Otwórz **Tiles Controls → Patrole Aresa** (ikona trasy) albo skrót w głównym panelu Debug. Osobne okno zawiera wszystkie dotychczasowe czynności tworzenia Tile, oznaczeń, wag, strategii oraz przydziałów. Główny panel pokazuje tylko podsumowanie tras.

Domyślnie włączony **automatyczny przydział podczas spokojnego kroku Aresa** przypisuje nieprzydzielone, dostępne tokeny hordy do istniejących tras; uwzględnia liczbę punktów i ich wagi. Zachowuje już przydzielone trasy. Pomija ukryte, nieaktywne, unieruchomione (MOVE 0) lub odpięte do rezerwy NPC oraz nie przydziela więcej nowych jednostek niż dostępnych punktów. Przycisk **Przydziel dostępnych** wykonuje sam przydział również bez kroku. Wybierz NPC w Token Controls, aby ręcznie przypisać, odpiąć do rezerwy lub przywrócić do automatycznego patrolu. Sam przydział nie przesuwa tokenu; ruch wymaga zatwierdzenia planu.

### Kontakt, agresja i punkty poszukiwań (0.3.9)

Widok Sesja pokazuje nazwy aktualnie wykrytych postaci oraz oddzielnie nazwy poszukiwanych z pamięci. Przy wyłączonym wspólnym wzroku pokazuje cele ręczne, nie faktyczne wykrycia.

Domyślny nowy wyzwalacz alarmu to **Zgłoszona agresja**. W trybie Aresa samo wykrycie rozpoczyna sprawdzanie kontaktu bez akcji ataku. Wybrane jednostki podejdą do znanych postaci, a jeżeli oczekiwana liczba celów przekracza liczbę wykrytych, pozostałe jednostki sprawdzą różne pobliskie oznaczone Regiony. Nie wykorzystują rzeczywistych współrzędnych niewidocznych postaci, tylko zapamiętane obserwacje i oczekiwaną liczbę. W zwykłym widoku MG może zgłosić **Agresję drużyny** (np. po ataku lub narracyjnej decyzji). To natychmiast ustawia wrogość na scenie i aktywuje wybraną reakcję alarmową przy znanym kontakcie. Nie przechwytuje automatycznie rzutów ani nie interpretuje intencji graczy; dostępne jest także API `reportAggression(true)`. **Zakończ wrogość** przywraca ocenę kontaktu bez kasowania pamięci. Poprzedni wyzwalacz utrzymanego kontaktu pozostaje dostępny w Debug.

W edytorze patrolu wybierz osobny przycisk **Umieść punkty poszukiwań** (fioletowy marker 0), lub nadaj istniejącym punktom wagę **0**: nie są używane podczas spokojnego patrolu ani do pojemności tras. Są preferowanymi miejscami sprawdzania w oznaczonych Regionach, jeśli mieszczą się w zasięgu poszukiwania. Wagi 1–5 zachowują poprzednie znaczenie. Wykonanie ruchu i wszelkie rzuty nadal wymagają decyzji MG.

W edytorze **Losowe pole wokół punktu (0–2)** ustawia promień wybierania dostępnych pól: domyślnie jedno pole, 0 oznacza dokładny punkt. Pole jest losowane podczas obliczania planu i nie zmienia się przy zatwierdzeniu. Dla punktu poszukiwania 0 wybrane pole musi nadal znajdować się we właściwym oznaczonym Regionie. Kolizje i budżet MOVE pozostają obowiązujące.

### Dojście do kontaktu przez właściwe przejście (0.3.10)

Pełna ściana blokująca ruch (w tym okno, które przepuszcza wzrok) nie jest dostępem bezpośrednim do postaci. Zamknięte drzwi też nie są bezpośrednim kontaktem, nawet gdy opcjonalna reguła gry pozwala przejść przez nie w trakcie ruchu. Jeśli zwykły plan zatrzymuje NPC przy przeszkodzie, wyszukiwanie i podejście wręcz mogą sprawdzić dłuższą drogę (ograniczoną do 48 pól przewidywanej ścieżki) do rzeczywiście dostępnego miejsca. Wykonanie nadal nie przekracza bieżącego budżetu MOVE. Status „przy celu” jest liczony na końcu obecnego ruchu, nie na końcu przewidywanej drogi. Okno musi mieć w Foundry włączone blokowanie ruchu, niezależnie od przepuszczania wzroku.

### Diagnostyka zablokowanego ruchu (0.3.11)

Gdy zwykły plan ruchu wręcz zatrzymuje się przy przeszkodzie, wyszukiwanie do 64 pól najpierw sprawdza wyłącznie miejsca prawdziwego kontaktu. Jeśli wszystkie takie pola są zajęte, może zaproponować osiągalne wolne pole w odległości do jednego pola od celu, bez oznaczania kontaktu lub wykonywania ataku. Rzeczywisty ruch nadal mieści się w MOVE. Przy zerowym ruchu panel rozróżnia „Brak wolnego pola” (żadnego dostępnego sąsiedniego pola) i „Brak dojścia” (lokalny ruch jest możliwy, ale brak sensownej dostępnej drogi). Nie zmienia zasad zamkniętych drzwi, okien ani kolizji tokenów.

### Dalsza droga i zajęte pola (0.3.12)

Przy zablokowanym lokalnym planie moduł sprawdza do 64 pól niezależnie od MOVE bieżącej tury. Na wąskiej planszy RPG inne tokeny mogą chwilowo blokować dostęp do pola kontaktu. Moduł może obliczyć dalszą trasę względem ścian i drzwi, ale wykonuje wyłącznie jej aktualnie osiągalny fragment, bez przechodzenia przez zajęte pola. W tabeli taki ruch nazywa się „Obejście / zajęte pola”. Dostępne pola kontaktu są oceniane według długości ścieżki, nie tylko odległości przez ściany. Rzeczywisty ruch nie przekracza MOVE.

### Wskaźnik stanu Aresa (0.3.13)

Cztery segmenty u góry panelu pokazują aktualny stan sceny RPG: zielony **Spokój**, żółte **Podejrzenie** przy pierwszej obserwacji, pomarańczowe **Poszukiwanie** przy utrzymanym lub utraconym kontakcie oraz czerwony stan **Eliminacja** po zgłoszeniu agresji (albo zgodnie z osobno wybranym wyzwalaczem alarmu). Wrogość pozostaje czerwona do zakończenia jej przez MG. Utrata widoczności nie ujawnia aktualnych pozycji graczy i nadal uruchamia poszukiwanie pamięci.

W pomarańczowym stanie automatycznym maksymalnie połowa ruchomych NPC może pilnować różnych dostępnych punktów Tile o wadze 5, a pozostali realizują dotychczasowe poszukiwania. Punkt 5 trzeba oznaczyć w edytorze patrolu; brak takich punktów zachowuje poprzednie zachowanie. Ręczne profile, zgłoszenie agresji, zatwierdzenie ruchu oraz ręczne rzuty i obrażenia pozostają pod kontrolą MG.

### Równoczesne kroki tokenów (0.3.14)

**Wykonaj ruch** przesyła grupowe aktualizacje tokenów: po jednym polu na NPC w każdej paczce. Pola chwilowo zajęte i pola zarezerwowane przez wcześniejszy plan są niedostępne dla kolejnego tokenu; w wąskim przejściu jednostki czekają, aż zostanie ono zwolnione. Kolizje ścian sprawdzane są przed każdym krokiem. Patrol i poszukiwanie mogą zostać przerwane po wspólnym kroku, gdy pojawi się nowy widoczny kontakt. Otwarcie drzwi w trybie MG pozostaje akcją wykonywaną kolejno, a cofnięcie ruchu nadal przywraca pozycje i zachowane kursory patrolu.

### Dywersja na planszy (0.3.15)

W panelu MG ustaw liczbę kroków (domyślnie 8), kliknij **Wskaż dywersję** i następnie pole na mapie. Zgłoszenie jest osobnym zdarzeniem gry w pamięci sceny, bez tworzenia tokenu gracza i bez automatycznego wywoływania wrogości. W trybie automatycznym, jeżeli nie ma widocznych ani nadal poszukiwanych postaci, Ares przechodzi do pomarańczowego stanu. Jeden dostępny NPC sprawdza oznaczone pole, a część może nadal pilnować punktów o wadze 5. Ruch wymaga zatwierdzenia. Sygnał wygasa po określonej liczbie kroków, po sprawdzeniu miejsca lub po kliknięciu **Anuluj sygnał**. Rzeczywista obserwacja ma pierwszeństwo, więc sygnał nie usuwa pamięci kontaktu. Nie jest to automatyczny system dźwięku: zdarzenie deklaruje MG. Dla makr dostępne jest API reportNoise({x,y},ttl) i clearNoise().

### Dywersja bez zatrzymywania patroli (0.3.16)

Sam punkt dywersji na mapie nie przerywa rutyny wszystkich NPC. Tylko jedna wyznaczona jednostka sprawdza zdarzenie; inni nadal korzystają z przypisanych tras (stałych lub zmiennych priorytetów). Jeśli weryfikacja wymaga kilku tur, zachowywany jest przydział tej jednostki, o ile nadal może dotrzeć do punktu. Nie zmieniamy kursora jej własnego patrolu. Wykrycie rzeczywistej postaci nadal ma pierwszeństwo i pozwala przejść do odpowiedniej reakcji Aresa.

### Przydział dywersji według MOVE (0.3.17)

Do nowego zgłoszenia na planszy wyznaczana jest dostępna jednostka z najwyższym efektywnym MOVE. Przy remisie wybierana jest najkrótsza osiągalna droga; niedostępne jednostki są pomijane. Już przydzielony NPC zachowuje zadanie do sprawdzenia zdarzenia, o ile może nadal do niego dotrzeć. Reszta kontynuuje swoje patrole.

### Zachowanie obsady ważnych punktów gry (0.3.18)

Przed przydzieleniem nowego punktu dywersji moduł zachowuje NPC znajdujących się przy Tile o wadze 5 lub odpowiedzialnych za dojście do nich. Każda obsadzona trasa zawierająca taki punkt zachowuje co najmniej jednego przypisanego patrolującego. Gdy nie ma wolnej jednostki, Ares nie odrywa patrolu od ważnego punktu; pozostałe trasy kontynuują ruch. Spośród wolnych jednostek nadal wybiera najwyższe MOVE, a następnie najkrótszą dostępną drogę.

### Ręczne sterowanie stanem Aresa (0.3.19)

Kliknięcie jednego z czterech segmentów ustawia ręczny stan zachowania na danej scenie i włącza profil Aresa. Przycisk **AUTO** usuwa to nadpisanie. Stan RĘCZNY jest widoczny nad paskiem. Wymuszenie nie kasuje obserwacji, nie zmienia deklaracji wrogości, nie przesuwa tokenów, nie obraca kamer ani nie rozlicza ataków. Unieważnia dotychczasowy plan ruchu.

1. Spokój: kontynuuj trasę nawet przy widocznym kontakcie.
2. Podejrzenie: sprawdzaj znane kontakty, ostatnie obserwacje lub zgłoszone zdarzenie, bez ataku.
3. Poszukiwanie: sprawdzaj znane kontakty i pilnuj punktów 5; jeśli nie ma żadnego kontaktu, pilnuj oznaczonych punktów i patroluj.
4. Eliminacja: używaj wybranej reakcji alarmowej przy rzeczywiście widocznym celu. Bez aktualnego kontaktu można sprawdzić pamięć, ale nie otrzymuje się pozycji niewidocznego gracza.

Powrót do AUTO wykorzystuje aktualną pamięć i widoczność. Oddzielne przyciski Agresja drużyny i Zakończ wrogość zmieniają fabularną wrogość i zwalniają ręczne nadpisanie. API: setAlertOverride(1–4), setAlertOverride(null).

### Wspólny stan scen Aresa (0.3.20)

Moduł automatycznie rozpoznaje sceny bieżącego świata Foundry, w których oznaczono co najmniej jednego NPC hordy albo kamerę. Wspólna sieć działa przy co najmniej dwóch scenach. Opcjonalnie w Debug → Pamięć i alarm → **Sieć scen Aresa** możesz nadać kilku scenom tę samą nazwę grupy lub wyłączyć z niej konkretną scenę. Puste pole nazwy przywraca wykrywanie automatyczne. Lista grupy pokazuje nazwy rozpoznanych scen, aktualnie oglądaną oraz aktywną scenę.

Lokalne rzeczywiste obserwacje mogą podnieść stan grupy (1–4). Lokalna dywersja sama w sobie nie podnosi poziomu grupy. Poziom sieci pozostaje do rozgłoszenia stanu lub osobnego resetu przez MG; reset nie usuwa pamięci, więc rzeczywista ponowna obserwacja może podnieść alarm. Ręczne nadpisanie paska dotyczy bieżącej sceny. Przycisk **Rozgłoś stan** jawnie przekazuje jej aktualny lokalny stan lub nadpisanie do grupy.

Sieć przekazuje jedynie liczbowy poziom alarmu, nigdy pozycje graczy, obserwacje, trasy ani kamery. Na innej scenie bez lokalnego kontaktu wyższy stan oznacza gotowość i ochronę oznaczonych punktów, nie atak na niewidocznego gracza. Moduł nie porusza NPC poza oglądaną sceną. API: setAlertGroup(nazwa), setAlertGroup('') dla trybu automatycznego, setAlertGroup(false) do odłączenia, resetAlertNetwork(), broadcastAlertNetwork().

### Etapy rozwoju Aresa (0.3.21)

W Debug → Zaawansowane ustawienia wybierz etap rozwoju fikcyjnego Aresa, niezależny od alarmu i deklarowanej przez MG wrogości. Domyślnie **4 – Strategia**, żeby zachować dotychczasowe zachowanie istniejących scen. Etap jest ustawieniem świata gry; zmiana nie wykonuje ruchu i nie zmienia pamięci.

1. **Instynkt:** podstawowe podejście wręcz do rzeczywiście wykrytej postaci, prosty przydział celów. Brak automatycznego patrolu, poszukiwania po utracie kontaktu, analizy ryzyka i kamer.
2. **Adaptacja:** koordynacja, osłony, wycofanie i opcjonalna kampanijna szarża. Nadal bez samodzielnych poszukiwań po utracie kontaktu.
3. **Analiza:** lokalne patrole, kamery, poszukiwania pamięci, Regions, punkty 5, oceny zagrożenia i dywersja.
4. **Strategia:** pełny zestaw, w tym wspólny alarm scen.

W trybie automatycznym wcześniejsze etapy nie wykorzystują jeszcze późniejszych zachowań. Obserwacje są nadal zapisywane, lecz wcześniejsze etapy nie uruchamiają na ich podstawie poszukiwań. MG może zawsze wybrać istniejący profil ręczny. API: setDevelopment(1–4).

### Osobna zakładka Rozwój i cztery dziedziny (0.3.22)

Zakładka **Rozwój** pozwala przechowywać cztery wartości od 0 do 10: **Strategia 0**, **Wiedza technologiczna 5**, **Adaptacja 0**, **Behawiorystyka 0**. Dotychczasowe cztery etapy pozostają aktywnym modelem domyślnym, więc istniejące testy scen nie zmienią się po aktualizacji. Kliknij **Użyj dziedzin**, żeby wykorzystać niezależne statystyki. Zmiany zapisują się w ustawieniach świata, nie zmieniają pamięci, relacji ani aktualnego położenia NPC; profile ręczne MG pozostają dostępne.

Początkowe progi gry: Strategia 1–4 stopniowo udostępnia koordynację, patrole/dywersję, ważne punkty i analizę. Technologia 2 udostępnia kamery, 5 wspólną sieć. Adaptacja 1 udostępnia osłony, 2 wycofanie i lokalne poszukiwania, 3 kampanijną szarżę. Behawiorystyka to wyłącznie fabularny pomiar rozumienia ludzi, nie zmienia automatycznie walki, wrogości ani zachowania drużyny.

### Jedyny model rozwoju: dziedziny (0.3.23)

Usunięto przełącznik i dotychczasowe liniowe etapy z zakładki Rozwój. Cztery niezależne dziedziny są jedynym aktywnym modelem; zachowują zapisane wartości i nie wymagają dodatkowej aktywacji. Ręczne profile MG, rzeczywiste wykrycia i pamięć scen pozostają niezależne. Wcześniejsze wersje opisywano powyżej wyłącznie jako historię zmian.

### Podstawy Strategii dostępne od zera (0.3.24)

Fikcyjny Ares od początku potrafi obliczać drogę, utrzymywać podstawową koordynację tokenów, patrolować stałe trasy oraz wyznaczać jedną jednostkę do sprawdzenia zdarzenia. Strategia 1 pozwala stosować w automatycznym profilu zmienne priorytety patroli (jeśli włączone przez MG), Strategia 2 wybiera dostępnego NPC według MOVE zamiast najkrótszej drogi, Strategia 3 zachowuje obsadę punktów 5 przed dywersją i uruchamia ochronę oznaczonych miejsc, a Strategia 4 dodaje analizę ryzyka i pomieszczeń. Progi dotyczą wyłącznie automatycznych zachowań tokenów gry, a ręczne profile pozostają dostępne. Adaptacja i Technologia nadal regulują własne możliwości.

### 0.3.25 – Dziennik doświadczeń
W zakładce Rozwój MG może zapisać nazwę sesji, dziedzinę i notatkę. Dziennik pozostaje w ustawieniach świata i pokazuje zapisany stan czterech dziedzin przy każdym wpisie. MG ręcznie zmienia poziomy w istniejących polach 0–10; notatki nie zmieniają reguł gry, zachowania NPC ani alarmu.

### 0.3.26 – Zwykły patrol bez blokowania
Przy Strategii 0 patrol nadal przestrzega kolejności punktów, ale omija punkty niedostępne lub już wybrane przez inny token w tym kroku, jeżeli istnieje następny osiągalny punkt. Nie zmienia wag i nie wymaga podwyższania Strategii.

### 0.3.27 – Dywersja na początkowym poziomie
Ręczny stan alarmu 1 nie blokuje już osobnego sygnału wskazanego przez MG. Przy Adaptacji 0–1 sygnał pozostaje dostępny także wtedy, gdy pamięć zawiera utracony kontakt, którego Ares nie umie jeszcze szukać. Gdy wybrano ręczny profil ruchu lub inny aktywny stan, panel opisuje, dlaczego sygnał czeka. Czas dywersji: 1–60 kroków.

### 0.3.28 – Odświeżenie wyglądu panelu
Spójniejsza paleta, mocniej wyróżniony aktywny stan alarmu, duże pola rozwoju, czytelniejsze przyciski i wpisy dziennika, lepszy kontrast formularzy oraz focus klawiatury. Zmiany dotyczą tylko prezentacji; nie zmieniają planowania ruchu, pamięci i zachowania NPC.

### 0.3.29 – Wyczyść ostatnie pozycje
W zakładce Sesja znajduje się osobny przycisk usuwający pozycje utraconych kontaktów oraz ich wcześniejsze sygnały na bieżącej scenie. Aktualnie widoczne postacie są nadal wykrywane. Nie czyści dywersji, wrogości, ręcznego poziomu alarmu, alarmu sieci ani rozwoju Aresa. Pełny reset pamięci nadal znajduje się w Debug.

### 0.3.30 – Ciągłość podstawowego zachowania
Jeśli Ares nie odblokował jeszcze poszukiwania (Adaptacja 0–1) i utracił kontakt, NPC z wyznaczoną rutynową trasą wracają do zwykłego patrolu zamiast bezczynnie czekać na wygaśnięcie pamięci. Zgłoszona dywersja jest nadal obsługiwana, a pamięć ostatniej pozycji nie jest kasowana. Adaptacja 2 nadal odblokowuje poszukiwanie. Test przechodzi pełny cykl fikcyjnej sceny od patrolu przez sygnał i kontakt po jego utratę.

### 0.3.31 – Raport decyzji Aresa
Debug / konfiguracja → Pamięć i alarm → Pobierz raport JSON. Jest to lokalny odczyt stanu gry, bez ruchu, zmiany pamięci i kroku obserwacji. Raport obejmuje dziedziny rozwoju, profil i powód decyzji, alarm, widoczność, liczby zapamiętanych kontaktów, dywersję, przypisania tras i zadania NPC. Nie eksportuje nazw postaci, kart aktorów, identyfikatorów kont ani współrzędnych mapy; przed wysłaniem można go przejrzeć. Makro MG może również wywołać `game.modules.get('cpr-horde-controller').api.decisionReport()`.

### 0.3.32 – Podgląd progów rozwoju
Każda z czterech dziedzin pokazuje pasek 0–10. Uzgodnione zdolności RPG są oznaczone jako odblokowane lub oczekujące, a najbliższy próg wskazany pod listą. Panel korzysta z bieżących możliwości zapisanych w systemie rozwoju. Nie dodano nowych progów ani zmian zachowania; Behawiorystyka pozostaje fabularna.

### 0.3.33 — fabularna ocena relacji

W widoku Sesja, w sekcji Ocena Aresa, MG może zapisać tylko faktycznie zaobserwowane zdarzenie: agresję, samoobronę, pokojowy kontakt lub pomoc. Notatka jest opcjonalna. Historia jest osobnym ustawieniem świata i nie znika przy czyszczeniu ostatnich pozycji.

Ocena RPG 0–10: agresja +2, samoobrona +2 przy Behawiorystyce 0 i proporcjonalnie mniej do 0 przy Behawiorystyce 10; pokojowy kontakt −1, pomoc −2. Wynik przeliczany z historii, z ograniczeniem 0–10 po każdym zdarzeniu. Przy wyniku 4+ sugerowana wrogość, 0–3.9 ostrożność lub przy 0 pokojowy kontakt. To początkowa, jawna mechanika fabularna do dalszego dostrojenia, nie automatyczna decyzja bojowa. Zatwierdzenie wywołuje dotychczasową funkcję wrogości na bieżącej scenie; nie wykonuje ruchu ani akcji ataku. Odrzucenie ukrywa przyciski do zmiany obserwacji lub Behawiorystyki. Stan wspólnego alarmu nadal podlega dotychczasowym regułom sieci.

### 0.3.34 — pamięć długoterminowa wyników

Rozwój → Pamięć długoterminowa: wyniki decyzji. MG ocenia powodzenie, częściowe powodzenie, niepowodzenie lub brak rozstrzygnięcia. Po wykonaniu planu można wybrać Ostatni wykonany plan; przechowuje on ogólną kategorię, tryb, liczbę NPC i stan rozwoju z chwili wykonania. Nie zawiera pozycji, nazw postaci, identyfikatorów ani ukrytej wiedzy. Kontekst ostatniego planu jest chwilowy (nowy plan wykonany, cofnięcie, ponowne wejście na scenę lub odświeżenie zastępuje/usuwają go); wynik zapisany przez MG jest trwały. Ręczna obserwacja wymaga opisu, np. przy częściowo wykonanej lub przerwanej decyzji. Dziennik osobny od ostatnich pozycji, relacji i doświadczeń; nie zmienia mechaniki automatycznie. Tabela podsumowuje wszystkie wpisy, a panel pokazuje 25 najnowszych, bez usuwania starszych.

### 0.3.35 — analiza wiedzy Aresa

Czwarta zakładka **Analiza**, wyłącznie do odczytu. Oddziela bieżącą decyzję i jej źródło (lokalna reakcja, sieć, wymuszenie alarmu lub profil MG), potwierdzone lokalne kontakty, ostatnie zapamiętane obserwacje, sygnały MG, jawne założenie o liczebności drużyny oraz fabularną ocenę relacji i wyników decyzji. Przy wyłączonym wspólnym wzroku, błędach widzenia lub braku obserwatorów nie wyświetla ręcznych celów MG jako wiedzy Aresa. Nie pokazuje pozycji, identyfikatorów ani liczby ukrytych tokenów. Liczebność niepotwierdzonych kontaktów jest oszacowaniem względem jawnego ustawienia MG, a nie odczytem ukrytych postaci. Zakładka nie wykonuje kroku, nie zmienia alarmu i planu ani nie rozwija statystyk.

## 0.3.36 — dlaczego ruch został przerwany?

Komunikat o przerwanym ruchu pokazuje imiona i liczbę kontaktów, których NPC nie widzieli przy zatwierdzaniu planu. Jeśli nie ma nowych kontaktów, opisuje aktualnie widoczne. MG otrzymuje jasną informację, że trzeba przeliczyć plan. Nie zmieniono zasad zatrzymania, widoczności ani ruchu.

## 0.3.37 - analiza doświadczeń

W zakładce Analiza znajduje się osobny odczyt ocen MG z dziennika wyników sesji RPG. Dla każdej zapisanej kategorii pokazuje liczebność, wyniki pełne, częściowe i niepowodzenia, a także nierozstrzygnięte. Odsetek pełnych powodzeń dotyczy tylko rozstrzygniętych ocen. Przy mniej niż trzech rozstrzygnięciach nie wyświetla procentu ani opisu większości; to prosta granica prezentacji, nie miara istotności statystycznej. Przy większej próbce opisuje wyłącznie większość historycznych wpisów lub brak większości. Nie zakłada porównywalności różnych sytuacji, nie prognozuje wyników, nie zmienia rozwoju, alarmu ani zachowania NPC. Nie odczytuje kart, map, tożsamości ani treści notatek.

## 0.3.38 - kolejka decyzji RPG do oceny

Rozwój → Pamięć długoterminowa: wyniki decyzji. Zamiast jednego chwilowego planu jest kolejka maksymalnie 50 ogólnych kontekstów, wspólna dla scen świata i zachowana po odświeżeniu. Obejmuje ukończone wykonanie, przerwanie wskutek kontaktu oraz nieukończone wykonanie po faktycznym ruchu. Nie zawiera pozycji, nazw NPC ani ukrytych informacji. Wynik nadal wybiera MG; przerwanie nie oznacza porażki. Można wybrać starszy plan i ocenić go bądź pominąć bez wpisu do dziennika. Pełna kolejka ostrzega, nie usuwa starszych pozycji. Cofnięcie ostatniego ruchu usuwa tylko odpowiadający mu nieoceniony kontekst; wcześniej zatwierdzone oceny pozostają. Bez zmian mechaniki gry i alarmu. Wcześniejsze wpisy dziennika są zachowane.

## 0.3.39 - całe zadanie zamiast pojedynczej tury

Pierwszy wykonany plan rozpoczyna aktywne zadanie RPG. Kolejne wykonania i przerwania zwiększają jego licznik, bez tworzenia kolejnych ocen. W Sesji oraz Rozwoju MG ma przycisk Zakończ zadanie do oceny. Używa go, kiedy uzna, że cel został rozstrzygnięty (np. zakończono obchód albo sprawdzono wskazany punkt); nie ma automatycznego sukcesu ani porażki. Zamknięcie przenosi jeden ogólny kontekst do dotychczasowej kolejki 50, bez utraty starszych planów. Aktywne zadanie jest wspólne dla scen i przetrwa przeładowanie. Jego rodzaj i stan rozwoju pochodzą z pierwszego planu, a kolejne profile mogą się różnić. Pokazywana jest liczba wykonań, przerwań i ostatni profil; brak pozycji lub danych postaci. Cofnięcie ostatniego ruchu odwraca jego krok w nadal otwartym zadaniu, jeśli nie było w międzyczasie zmienione; zamknięta lub oceniona historia pozostaje nienaruszona. Jeżeli kolejka jest pełna, aktywne zadanie pozostaje otwarte.

Analiza doświadczeń odróżnia zatwierdzone całe zadania i wpisy ręczne MG od starszych ocen pojedynczych planów: te drugie pozostają w dzienniku, ale nie są wliczane w odsetek powodzeń całych zadań.

## 0.3.40 - wzorce obserwacji RPG

Rozwój → Obserwacje zachowań w kampanii RPG. MG oznacza odrębne zdarzenie (np. S3-01), jawny podmiot (drużyna, nazwana fikcyjna postać lub nieznany podmiot), kategorię obserwacji oraz opcjonalny opis. Podwójne wpisanie tej samej kategorii dla tego samego podmiotu i incydentu jest odrzucane. Dwa odrębne zdarzenia opisujemy jako powtórzenie, trzy lub więcej jako wielokrotne zaobserwowanie; nie jest to dowód reguły ani prognoza. Analiza pokazuje tylko liczby i jawne etykiety, bez notatek, ukrytej wiedzy i wniosków o intencjach. Obserwacje jednej fikcyjnej postaci nie są automatycznie przypisywane drużynie. Dziennik osobny od oceny relacji i wyników zadań, zachowuje maksymalnie 1000 wpisów bez cichego usuwania. Nie modyfikuje statystyk, ruchu, alarmu ani wrogości. Na tym etapie wyłącznie wpisy potwierdzone przez MG; brak automatycznego odczytu rzutów lub interpretacji dialogu.

## Hipotezy fabularne Aresa (0.3.41)

W zakładce Analiza wyświetlane są propozycje interpretacji wybranych powtarzających się obserwacji fabularnych (co najmniej trzy odrębne zdarzenia dotyczące tego samego fikcyjnego podmiotu). Obserwacja nie wyjaśnia intencji; odmienne zachowania są sygnalizowane. MG może przyjąć lub odrzucić propozycję niezależnie od alarmu i mechaniki. Oceny zapisują się osobno w świecie; nowe zdarzenie umożliwia ponowną ocenę. Brak automatycznej zmiany statystyk, relacji, ruchu lub działań NPC.

### 0.3.42 — Propozycje obserwacji RPG
W **Rozwój → Propozycje obserwacji RPG** MG może włączyć opcjonalną kolejkę zmian widoczności. Wspólny wzrok i zbieranie obserwacji muszą być aktywne. Pierwsza poprawna próbka ustanawia punkt odniesienia; kolejne mogą proponować nawiązanie lub utratę kontaktu z fikcyjnym tokenem. Nie odczytuje czatu, rzutów ani kart postaci i nie ocenia intencji. Zmiana sceny, wyłączenie obserwacji lub nieprawidłowy pomiar unieważniają punkt odniesienia. Kolejka mieści 50 propozycji; nie nadpisuje starszych. Potwierdzenie dopiero dodaje obserwację do dziennika, odrzucenie usuwa wyłącznie propozycję; żadne nie zmienia alarmu, statystyk, relacji ani poleceń ruchu. Podczas testów można pozostawić funkcję wyłączoną.

### Poligon RPG 2D (narzędzie deweloperskie)
Niezależna demonstracja z fikcyjną siatką 14×9, ścianami, obserwatorem i pionkiem. `node dev/build-ares-lab.mjs` tworzy samodzielny plik `dev/ARES-Poligon-2D.html`, który można otworzyć offline w przeglądarce. Używa produkcyjnych funkcji pamięci i propozycji, ale uproszczonego pomiaru widoczności; nie zastępuje testu Foundry. Zmiany w poligonie pozostają w pamięci strony, nie wpływają na kampanię. Testy: `node --test tests/lab.test.mjs`.

Poligon 2D proponuje podział na regiony z połączonych wolnych kratek. Drzwi (zamknięte albo otwarte) pozostają granicą regionu; otwarte przepuszczają widoczność. Trzecie kliknięcie usuwa drzwi i pozwala regionom się połączyć, a ręczna edycja ściany zmienia podział. To geometria fikcyjnej planszy, nie analiza zachowania postaci ani automatyczna edycja Foundry.

### 0.3.43 – Automatyczne Regiony RPG
Na warstwie Region Controls znajduje się narzędzie **Automatyczne Regiony RPG**. Próbkuje ściany i drzwi, pokazuje kolorowy podgląd połączonych obszarów; dokładność ½ lub 1 kratki. Drzwi pozostają granicą przy każdym stanie otwarcia. Przybliżone prostokąty są dopiero po zatwierdzeniu tworzone jako standardowe RegionDocument, bez zachowań i flag sterowania NPC. Istniejące Regiony są chronione przed znanymi nałożeniami, obszary przy krawędzi mapy i bardzo małe domyślnie odznaczone. Narzędzie nie odczytuje tokenów, nie edytuje ścian i nie zmienia istniejących Regionów. Dokumentacja API: https://foundryvtt.com/api/v12/classes/foundry.data.RectangleShapeData.html

### 0.3.44 – Filtr wyposażenia
Proponowane pomieszczenia są domyślnie odznaczone, jeśli ich obrys nie styka się z oznaczonymi drzwiami albo powierzchnia jest mniejsza niż minimum w pełnych kratkach. MG może zmienić próg, wyłączyć wymaganie drzwi lub ręcznie zaznaczyć propozycję (np. specjalny zamknięty obszar). Nie usuwa ani nie modyfikuje utworzonych wcześniej Regionów.

### 0.3.45 – Spis regionów w Analizie
Automatycznie pokazuje regiony wygenerowane edytorem i ręcznie oznaczone obszary/regiony MG z aktualnej sceny, bez odczytywania ukrytych tokenów. Status odnotowanego sprawdzenia pochodzi z bieżącej pamięci jawnych zdarzeń gry (inspected/visited), a nie z istnienia regionu. Przy braku wpisu sprawdzenie pozostaje niepotwierdzone. Nie zmienia regionów, alarmu, statystyk ani planera NPC. Edycja Regionów nadal w Region Controls.

### 0.3.46 - Potwierdzone sprawdzenie regionu RPG
W ocenie zamknietego zadania MG moze opcjonalnie wskazac faktycznie sprawdzony region aktualnej sceny (wynik powodzenie lub czesciowe powodzenie). Analiza pokazuje liczbe historycznych potwierdzen oddzielnie od biezacej pamieci. Samo wejscie do regionu, geometria lub ocena bez wskazanego regionu niczego nie potwierdza. Identyfikatory sceny/regionu zapobiegaja mieszaniu map; nie zapisuje pozycji postaci. Nie zmienia NPC, alarmu ani rozwoju.

### 0.3.47 - Propozycja regionu do oceny RPG
Po wykonanym kroku zapamietuje tylko nowe sprawdzenia wpisane przez istniejaca pamiec gry (inspected/visited), a nie ruch ani geometrię. Zamykanie zadania przekazuje deduplikowane propozycje do kolejki ocen; cofniety krok cofa jego propozycje w aktywnym zadaniu. Wybor propozycji w Rozwoju jedynie ustawia pole regionu, zatwierdzenie pozostaje decyzja MG. Regiony innych scen nie sa automatycznie zaznaczane. Nie zmienia planera ani zasad gry.

### 0.3.48 - Poprawka przycisku propozycji
Przycisk wyboru jednej propozycji jest nieaktywny, gdy nie ma dokładnie jednej dostępnej propozycji lub panel przetwarza czynność. Przy wielu propozycjach wybór z listy jest nadal możliwy.

### 0.3.49 – dziennik RPG
- MG może wybrać kilka rzeczywiście sprawdzonych regionów bieżącej sceny przy ocenie jednego zamkniętego zadania (Ctrl + klik); przycisk zaznacza propozycje, nie zapisuje oceny.
- Analiza wyników według scen używa identyfikatorów scen zapisanych przy wykonanych krokach. Nie przypisuje starych ocen wstecz ani nie zlicza zadań wieloscenowych wielokrotnie. Dotychczasowe pojedyncze potwierdzenia zachowują zgodność.
- Bez zmian w logice ruchu, alarmu i rozwoju Aresa.

### 0.3.50 – testowe oceny i opisowe wnioski
- Na górze panelu można przełączyć niezależny dziennik testowy. Zadania, oceny i wnioski są oddzielone od dziennika kampanii. Zmiana trybu nie usuwa wpisów i nie przywraca mapy ani pamięci sceny.
- Analiza sugeruje opis wyniku po minimum 3 rozstrzygniętych zadaniach tego samego rodzaju na tej samej scenie. MG może zatwierdzić lub odrzucić; zapisywane są konkretne oceny źródłowe, a nie hipotezy o przyczynie. Bez automatycznej zmiany zachowania.

### 0.3.51 - Przyczyna wyniku zadania RPG
- MG może opcjonalnie wskazać przyczynę wyniku oceny: warunki mapy, przerwanie zadania, decyzja NPC lub inna. Brak wyboru pozostaje brakiem danych, także w starych wpisach.
- Analiza pokazuje zliczenia kategorii przyczyn według wyniku; tylko jawne etykiety MG. Wnioski pokazują przyczyny w ocenach źródłowych bez przewidywania przyszłych wyników. Zapis nadal odseparowany w trybie testowym; bez zmian w ruchu, alarmie i rozwoju.

### 0.3.52 - Wiedza początkowa RPG
- MG zapisuje odrębny tekstowy profil fabularny postaci (cel, znane umiejętności, ograniczenia) w ustawieniach danego świata. Domyślnie pusty, wspólny dla obu dzienników ocen.
- Analiza odróżnia zapisany profil od obserwacji, doświadczeń i ocen. Bez automatycznych zmian ruchu, alarmu, statystyk i kart postaci. Nie zawiera danych żadnej konkretnej kampanii w kodzie modułu.

### 0.3.53 - Ocena sygnału RPG
- Przy ocenie zamkniętego zadania sprawdzenia dywersji MG może opcjonalnie wskazać: rzeczywiste zdarzenie, fałszywy alarm, nierozstrzygnięte. Ocena niezależna od powodzenia zadania. Brak wyboru i wcześniejsze wpisy pozostają nieocenione; brak kontaktu nie oznacza fałszywego alarmu.
- Analiza zlicza jawne oceny zadania, historia i opisowe wnioski pokazują etykiety źródłowe. Oba dzienniki pozostają oddzielne. Żadnej zmiany zachowania, alarmu ani mechaniki ruchu.

### 0.3.54 - Cele sceny RPG
- W Sesji przycisk Cele sceny RPG otwiera edytor aktualnego celu, warunku ukończenia, priorytetu, stanu i opcjonalnych oznaczonych regionów bieżącej sceny. Zapis osobny dla każdej sceny; edycja nie usuwa regionów ani nie zmienia NPC.
- Analiza pokazuje zadeklarowany przez MG cel, istniejące oraz niedostępne regiony. Tylko metadane fabularne, bez automatycznej zmiany planera, alarmu lub stanu zadania.

### 0.3.55 - Chronione pomieszczenia RPG
- W Sesji osobny edytor wyboru istniejących regionów bieżącej sceny, bez tworzenia Tile i bez zmiany tras patrolu. Lista zapisywana niezależnie od celu fabularnego.
- Sesja i Analiza pokazują wyłącznie kontakty, które są już widoczne dla Aresa i których środek tokena znajduje się w wybranym regionie. Brak kontaktu nie oznacza pustego pomieszczenia. Nie zmienia ruchu tokenów, drzwi ani alarmu; MG określa reakcję w grze.

### 0.3.56 - Reset alarmu RPG i podwyższona gotowość
- Po rzeczywistej obserwacji tokena poziom lokalny pozostaje co najmniej 2 do jawnego resetu MG, nawet po naturalnym wygaśnięciu pozycji. Poziom sieci 3 może wrócić do 2 po zakończeniu zgłoszonych poszukiwań; nierozstrzygnięte stany innych scen zachowują 3. Poziom 4 pozostaje decyzją MG.
- Reset alarmu (MG) czyści krótkoterminową pamięć bieżącej sceny (w tym kontakty, sygnały tymczasowe i wrogość), usuwa ręczne nadpisanie i resetuje numer wspólnego alarmu. Nie usuwa tokenów, regionów, pamięci innych scen, ocen, wiedzy ani rozwoju. Nadal widoczne tokeny mogą zostać ponownie wykryte przez zwykły cykl obserwacji.

### 0.3.57 - Czytelniejszy wybór regionów RPG
- W edytorach chronionych pomieszczeń i celów sceny lista wielokrotnego wyboru ma 224 px wysokości i większą czcionkę. Bez zmian mechaniki gry.

### 0.3.58 - Opcjonalny patrol po regionach RPG
- W Sesji przycisk przełącza bieżącą płaską scenę między ręcznymi trasami Tile i zwykłym patrolem po oznaczonych/generated regionach gry. Nie tworzy Tile, nie nadpisuje ręcznych tras ani ich kursorów; oddzielne kursory regionów. Dostępne NPC na poziomie 0 poza rezerwą używają kolejności regionów.
- Nadal obowiązują zwykłe zasady MOVE, kolizje i przerwanie przy wykryciu; ruch zatwierdza MG. Ten tryb nie przypisuje automatycznych zadań ochrony chronionych pomieszczeń ani nie zmienia mechaniki alarmu.

### 0.3.59 - Pauza i obrót tokenów RPG
- Opcjonalny krok w trybie patrolu regionów: po rzeczywistym dotarciu do regionu NPC w następnym zatwierdzonym kroku pozostaje na swoim polu i obraca token o 90 stopni. Inne tokeny kontynuują swój zwykły krok. Obrót używa zwykłej widoczności Foundry; nie zmienia zasięgu ani kąta widzenia. Cofnięcie przywraca pozycję/obrót i znacznik pauzy. Bez automatycznych ataków.

### 0.3.60 - Kolejka natywnych rzutów NPC RPG
- Pierwszy etap automatyzacji turowej: w Sesji otwórz Zbiorcze rzuty NPC RPG, wybierz przedmiot dla każdego oznaczonego NPC i otwórz dialogi CPR kolejno. Obsługiwana jawnie wersja systemu 0.92.4. NPC z właścicielem-graczem i przypisane postacie graczy są wykluczone.
- Rzut wykonuje standardowy dialog i mechanizm CPR; może normalnie zużyć amunicję po zatwierdzeniu przez MG. Anulowanie zatrzymuje kolejkę. Brak automatycznego naliczania obrażeń, wyboru celów, modyfikacji zasad, przyspieszania inicjatywy lub ponownego rzutu po błędzie. Próby integracyjne z atrapami systemu.

### 0.3.61 - Zgodność z manifestem CPR
- Akceptuje zapis wersji v0.92.4 z opublikowanego manifestu systemu, obok 0.92.4; nadal blokuje inne wersje. Bez zmian rzutów.

### Pauza fabularna NPC (0.3.62)
W zakładce Sesja zaznacz tokeny NPC hordy i wybierz **Wstrzymaj zaznaczonych NPC** (np. na czas rozmowy). Pozostają na mapie i zachowują trasę, punkt patrolu i oczekujące rozglądanie; pozostałe NPC mogą kontynuować działania. **Wznów zaznaczonych NPC** pozwala ponownie uwzględnić je w planie. Wymaga decyzji MG, nie zmienia kart postaci ani dzienników.

### Ruch wewnątrz regionu i rozglądanie (0.3.63)
Patrol regionów losuje dostępne pole wewnątrz regionu, z preferencją środka, i zapamiętuje wybrany punkt aż do dotarcia. Pole przy wejściu również może zostać wylosowane; pola przy zwykłych drzwiach Foundry otrzymują dodatkową wagę, o ile leżą wewnątrz regionu i są dostępne. Rozglądanie następuje dopiero po dotarciu do punktu i pokonaniu od ostatniej pauzy łącznie co najmniej pełnego MOVE (minimum trzy pola). Licznik jest indywidualny i cofany razem z zatwierdzonym ruchem.

### Obrót w ramach ruchu patrolu (0.3.64)
Rozglądanie wykonywane jest po zakończeniu zatwierdzonego ruchu NPC, bez osobnej tury bez ruchu. Licznik jest zerowany po obrocie; jeśli NPC nie ma ruchu, obrót czeka na kolejny krok. Cofnięcie przywraca położenie, kierunek i licznik.

### Tempo animacji NPC (0.3.65)
W zakładce Sesja suwak 1–11 steruje wyłącznie wizualną prędkością zatwierdzonego ruchu NPC. 1–3 spokojny chód, 4–6 chód, 7–8 trucht, 9–10 bieg, 11 natychmiast (jak we wcześniejszych wydaniach). Nie wpływa na MOVE, trasę, obrażenia ani kolejność decyzji. Ruch grupowy nadal sprawdza kolizje między kolejnymi krokami. Używa opcji animacji [Foundry VTT V12](https://foundryvtt.com/api/v12/classes/client.Token.html#animate).

### Cel sceny: obserwuj i chroń region RPG (0.3.66)
W **Cele sceny RPG** wybierz typ **Obserwuj i chroń region (RPG)** i co najmniej jeden region. Tytuł i warunek ukończenia mogą pozostać puste. Panel Sesja i Analiza zgłaszają wyłącznie potwierdzone widoczne kontakty w regionach tego aktywnego celu; brak kontaktu nie oznacza pustego pokoju. Cel nie zmienia alarmu, ruchu tokenów, kart postaci ani zasad gry. MG rozstrzyga reakcję i wynik zadania. Wcześniejsze cele tekstowe pozostają fabularne.

### Indywidualne zadania NPC RPG (0.3.67)
W sekcji Zadania NPC RPG panelu Sesja widać ręczne przydziały i podgląd lub ostatni wykonany plan. W edytorze **Przydziel zadania NPC** wybierz jednego lub kilka NPC. Obserwacja w miejscu (opcjonalnie z regionem fabularnym), oczekiwanie i rozmowa wstrzymują automatyczny ruch, zachowują trasę i punkt patrolu. Powrót do planu lub dotychczasowe Wznów NPC zdejmują zadanie. Powiązanie z celem sceny ma charakter informacyjny; nie przesuwa NPC ani nie zmienia kart postaci.

### Propozycje zadań ze statystyk CPR (0.3.68)
Lista zadań pokazuje MOVE i bieżące/maksymalne HP kart NPC. Uczestnicy RPG z najwyższym dostępnym MOVE otrzymują propozycję patrolu i sprawdzania sygnałów; wolniejszy NPC z wyższym aktualnym HP niż porównane szybsze jednostki może otrzymać propozycję stacjonarnej obserwacji. Brak danych nie jest uzupełniany domysłami. Ręczne zadania MG pozostają bez zmian. **Wybierz propozycję** wypełnia istniejący formularz, a dopiero **Zapisz przydział** zatwierdza wirtualne zadanie. Propozycje nie sterują ruchem, nie rozstrzygają walki i nie zmieniają kart.

### Profil predyspozycji NPC (0.3.69)
W sekcji Zadania NPC RPG rozwijany profil pokazuje cztery niezależne orientacyjne oceny od 0 do 100: zwiadowca, wojownik wręcz, strzelec i obrońca. Bazuje na aktualnych polach statystyk, poziomach umiejętności, wyposażonych przedmiotach i bieżącym SP ciała oraz HP w CPR Core 0.92.4. Baza umiejętności oznacza wartość statystyki plus poziom umiejętności, bez dodatkowych modyfikatorów rzutu. Punkty referencyjne oceny to MOVE 8, baza 18, HP 50, SP 18 i BODY 10. Poszczególne składowe są ograniczone do 100%, następnie uśredniane. Nie są to oficjalne reguły CPR ani automatyczny przydział. Brak danych, brak potwierdzonej umiejętności albo brak zgodnego wyposażenia jest jawny; żadna karta postaci nie jest zapisywana.

### Dziennik przebiegów patrolu RPG (0.3.70)
Na scenie zachowywane są trzy ostatnie ukończone odcinki patrolu na każdego NPC i ewentualny bieżący odcinek. Kilka kolejnych ruchów do tego samego punktu tworzy jeden przebieg; przerwanie nie oznacza dotarcia. Zapis obejmuje faktyczne współrzędne, obrót, region i liczbę widocznych kratek w obserwowanym regionie. Jeden punkt za unikalną kratkę (bez powtórzeń) i 10 za każdy odrębny kontakt rzeczywiście widoczny dla tego NPC w danym przebiegu, nie za informacje współdzielone od innych NPC. Pomiary wyłącznie w zdefiniowanych regionach, przy włączonej wizji; przy braku danych lub przekroczeniu limitu zapisu oznaczane jako niepełne. Testy i kampania mają oddzielne zapisy. Cofnięcie ruchu przywraca poprzedni dziennik, jeśli nie został zmieniony. Oceny służą wyłącznie analizie RPG przez MG, nie sterują ruchem, walką ani agresją.

### Płynny obrót i obserwacja RPG (0.3.71)
Po ukończeniu ruchu wszystkie NPC, które mają zaplanowane rozglądanie, wykonują obrót równocześnie, z animacją zależną od istniejącego suwaka tempa. Kąty pośrednie (co najwyżej 15°) są rzeczywiście stosowane na tokenie i mierzone przez to samo pole widzenia CPR. Dziennik uwzględnia unikalne kratki i kontakty widoczne w czasie obrotu, nie tylko końcowy kąt; nowy potwierdzony kontakt jest zapamiętany nawet gdy znika z końcowego pola widzenia. Nie dodaje osobnej tury, nie zmienia MOVE ani automatycznej agresji. Tryb natychmiastowy zachowuje pomiary kątów, pomijając czekanie na animację.

### Potwierdzone położenie po animacji (0.3.72)
Ruch i obrót są potwierdzane po zakończeniu animacji, a token ponownie odnajdywany po identyfikatorze w bieżącej scenie. Zabezpieczenie nadal wstrzymuje zmianę niezgodną z potwierdzonymi współrzędnymi lub kątem. Cofnięcie korzysta z rzeczywistego stanu po animacji.

### Kierunek chodzenia NPC (0.3.73)
W trakcie patrolu każdy faktycznie wykonywany krok ustawia obrót w stronę następnej kratki, równocześnie z ruchem animowanym. Po dotarciu rozglądanie obraca token o 90° względem kierunku ostatniego kroku, a kąty pośrednie uwzględnia dziennik RPG. Cofnięcie przywraca również kierunek początkowy. Dotyczy ruchu patrolowego, nie zmienia zachowania bojowego ani parametrów wzroku.

### v0.3.74
- Optional tabletop RPG patrol look costs one MOVE per 90-degree glance. Movement-facing animation remains part of walking; an extra glance is deferred when the movement budget is exhausted. Pending glances reserve one point before planning, including a rotation-only turn with MOVE 1.
- Region patrols respect the open-door policy: stop on the near side of an ordinary unlocked closed door, open it after GM approval, and continue the saved waypoint next step. Locked and secret doors remain blocked.

### v0.3.75
- RPG patrol NPCs close ordinary doors they opened after crossing and when the virtual doorway is clear. Externally opened doors are not closed by this mechanism. Changes to previously witnessed door states are recorded separately from NPC actions as descriptive clues, without revealing player locations or triggering aggression.

### v0.3.76
- In automatic RPG region patrol, a newly observed ordinary door opening can propose one temporary inspection of the adjacent region opposite the witnessing NPC. Existing patrols continue, GM still approves movement, and no player position or automatic attack is inferred. An inspected clue is not repeated; regular patrol cursors are retained.

### v0.3.77
- Display the latest door clue's pending / planned / in-progress / checked status in the GM panel. Improve region lookup near irregular doorway geometry, explicitly save observer coordinates, and keep a previously witnessed opening actionable when the ordinary door was subsequently closed.

### v0.3.78
- Automatic ordinary RPG region patrols compare observed unique grid-cell coverage within the same destination region. After a reference run, try another reachable tabletop waypoint, retain the stronger observed result, periodically repeat it, and display the comparison in the GM journal. Test and campaign journals remain separate. No change to alert, combat, or player characters.

### v0.3.79
- Share previously observed fictional RPG region waypoints between NPCs on the same scene. A new NPC may try a peer's reachable game waypoint, but measures its own region tile coverage from scratch; no scores or hidden contacts are inherited. Existing personal experiments take precedence. Incompatible changed map geometry invalidates borrowed candidates; test and campaign journals remain separate.

### v0.3.80
- Abstract tabletop RPG signal-card credibility: explicitly mark completed fictional events as confirmed, false or unresolved. Each new game signal rolls a d6 once; repeated false results can increase the chance to skip a game signal, with GM override and independent type histories. Campaign/test game ledgers are separate. No contact or hostility is inferred from this mechanic.

## 0.3.81 — Pamięć fabularna postaci RPG

W panelu Sesja rozwiń **Pamięć fabularna poszczególnych postaci RPG**. Wpisz stałą nazwę lub pseudonim fikcyjnej postaci (wielkość liter nie ma znaczenia), wybierz zdarzenie potwierdzone przez MG i opcjonalnie opisz je. Każda postać ma własne wpisy, liczniki, ocenę zaufania fabularnego oraz ostatnie trzy zdarzenia. Behawiorystyka wpływa na interpretację samoobrony. Dziennik kampanii działa między scenami; tryb testowy ma odrębne wpisy. Dotychczasowa ocena drużyny i pamięć mapy są niezależne. Dziennik nie odczytuje kart, nie zmienia alarmu, ruchu, statystyk ani działań w grze.

## 0.3.82 — Perspektywa fabularna Aresa

Behawiorystyka 0–2: zbiorowa interpretacja zapisanych kontaktów, bez przypisywania intencji jednostkom. B 3–5: rozpoznawanie różnic w potwierdzonych zachowaniach poszczególnych fikcyjnych postaci. B 6–10: odróżnianie potwierdzonego kontekstu samoobrony od agresji i przedstawianie niejednoznacznych kontaktów, bez odgadywania myśli. Przebudowa interpretacji korzysta z istniejących zapisów; historia nie znika ani nie zmienia się. Wyniki są wyłącznie fabularną pomocą MG, nie sterują alarmem, ruchem ani walką. W panelu Rozwój widać progi, a w dzienniku postaci w Sesji aktualną perspektywę i dotychczasowe notatki MG.

## 0.3.83 — Kontrola gotowości sceny RPG

W panelu Sesja rozwiń **Kontrola gotowości sceny RPG**. Przegląd pokazuje wybraną scenę, wersję Foundry i system, typ siatki, tryb ocen (kampania/test), liczbę regionów, oznaczenia NPC, ustawienie Vision i zapisany cel fabularny (w tym niedostępne odwołania do regionów). Informacje aktualizują się wraz z panelem. Brak uwag oznacza tylko brak niezgodności wykrywanych przez tę listę. To nie test linii widzenia, ruchu ani rozstrzygania reguł. Funkcja nie zmienia danych, nie wykonuje ruchu i nie ujawnia pozycji postaci.

## 0.3.84 — Lokalna kopia pamięci Aresa

Rozwój → **Kopia zapasowa pamięci Aresa** pozwala pobrać osobno JSON kampanii i testów. Eksport kampanii zawiera wiedzę początkową, poziomy i dziennik rozwoju, starsze wspólne dzienniki relacji i interpretacji oraz kampanijne dzienniki wyników i postaci. Eksport testów zawiera wyłącznie ich odrębne testowe odpowiedniki. Oba zawierają odpowiednie zapisane dzienniki scen (przebiegi patroli RPG, sygnały, drzwi); eksport nie zależy od aktualnego trybu ocen. Pliki zawierają wersjonowany format i datę UTC. Nie kopiują całego świata, kart postaci, kont ani bieżącej pamięci kontaktów; mogą zawierać prywatne notatki fabularne. Pobieranie pozostaje lokalne, bez wysyłania danych i zmian na świecie. Nie jest to pełna kopia Foundry ani automatyczne przywracanie danych.

## 0.3.85 — Korekta wersji kopii i raportów

Nagłówek raportów i kopii zapasowych jest zgodny z rzeczywiście załadowanym kodem, nawet jeśli Forge zwraca starszą wersję metadanych. Wersja kodu, paneli i manifestu musi być zgodna (test regresji). Format eksportu oraz zawartość dzienników bez zmian.

## 0.3.86 - Zapis grupy scen RPG

Nazwa wpisana w panelu MG pozostaje podczas odświeżania i jest odczytywana przed zapisem. Zmiana sceny wczytuje jej własną grupę. Nazwane grupy pozwalają odseparować alarm scen testowych od kampanii.

## 0.3.87 - Połączenia scen RPG

Panel MG **Połączenia scen RPG** odczytuje regiony Teleport Token (Foundry V12) aktualnej sceny lub jej nazwanej grupy. Pokazuje kierunki, połączenia powrotne, wyłączone zachowania, brak regionu docelowego i cele poza zakresem. Region lądowania bez zachowania nie jest wyjściem. Nie modyfikuje świata, nie przenosi tokenów i nie potwierdza przechodniości.

API: [Foundry V12 TeleportTokenRegionBehaviorType](https://foundryvtt.com/api/v12/classes/foundry.data.foundry_data_regionBehaviors.TeleportTokenRegionBehaviorType.html).
