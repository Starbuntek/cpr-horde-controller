/* Warstwa prezentacji. Nie steruje tokenami ani nie zmienia mechaniki gry. */
import {signalKinds,signalConfidence} from './rpg-signals.mjs';
import {MODULE_VERSION} from './version.mjs';
import { npcTaskKinds } from './npc-tasks.mjs';
import { objectiveStates, objectivePriorities, objectivePurposes } from './scene-objective.mjs';
import { domainNames, normalizeDomains, defaultDomains, domainProgress, behaviorismStage } from './development.mjs';
import { outcomeKinds, outcomeResults, outcomeSummary, pendingOutcomes, executionLabels, activeOutcomeTask, confirmedRegionChecks, outcomeReasons, signalVerdicts } from './outcomes.mjs';
import { relationEvents } from './relations.mjs';
import {characterRelationKinds} from './character-relations.mjs';
import { patternKinds, patternScopes, patternReview, pendingProposals, proposalLimit } from './patterns.mjs';
export const escape = text => String(text ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const button=(action,label,icon,cls='')=>`<button type="button" class="${cls}" data-action="${action}"><i class="fas fa-${icon}" aria-hidden="true"></i> ${label}</button>`;
const help=(s)=>`<p class="hc-help">${s}</p>`;
// Preserve an unsaved RPG scene group draft during ordinary panel refreshes.
export function syncNetworkName(field,sceneId,setting){
  setting=setting??null;
  if(field.data('networkScene')===sceneId&&Object.is(field.data('networkSetting'),setting)&&field.data('networkLoaded')===true)return;
  field.val(typeof setting==='string'?setting:'');
  field.data('networkScene',sceneId);field.data('networkSetting',setting??null);field.data('networkLoaded',true);
}
export function signalLearningMarkup(journal,active,testMode=false){
  const rows=Object.entries(signalKinds).map(([kind,label])=>{const c=signalConfidence(journal,kind);return help(escape(label)+': '+c.falseAlarm+' fałszywych, '+c.real+' potwierdzonych; pominięcie '+c.skipFaces+'/6');}).join('');
  const live=active&&active.testMode===Boolean(testMode)?help('Obecny sygnał: '+escape(signalKinds[active.kind])+' · k6 = '+escape(active.roll)+' · '+(active.forced?'MG wymusił sprawdzenie':active.skip?'wynik: pominięcie':'wynik: sprawdzenie'))+(active.skip&&!active.forced?button('rpg-signal-force','Sprawdź mimo oceny','check','hc-subtle'):''):'';
  const review=(journal?.pending??[]).slice(-5).reverse().map(p=>'<div class="hc-experience-entry">'+help('Do oceny po sprawdzeniu: '+escape(signalKinds[p.kind]))+'<div class="hc-command-buttons">'+['real','false','unknown'].map((k,i)=>'<button type="button" class="hc-subtle" data-action="rpg-signal-'+k+'" data-signal-id="'+escape(p.id)+'">'+['Potwierdzony','Fałszywy','Nie wiadomo'][i]+'</button>').join('')+'</div></div>').join('');
  return '<details'+(live||review?' open':'')+'><summary>Wiarygodność sygnałów RPG ('+(testMode?'test':'kampania')+')</summary>'+help('Wyłącznie oceny MG po wykonanych zadaniach. Rzut k6 raz na zdarzenie; powtarzające się fałszywe oceny zwiększają szansę pominięcia do 3/6. Inne rodzaje i alarm pozostają niezależne.')+rows+live+review+'</details>';
}
export function domainProgressMarkup(key,stats=defaultDomains()){
  const entry=domainProgress(stats)[key];if(!entry)return '';
  const bar=`<div class="hc-domain-meter" role="progressbar" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${entry.level}" aria-label="${escape(domainNames[key])}">${Array.from({length:10},(_,i)=>`<span class="${i<entry.level?'filled':''}"></span>`).join('')}</div>`;
  const narrative=entry.narrative?help('Obecny etap: '+escape(behaviorismStage(stats).label)+'. '+escape(behaviorismStage(stats).description)+' Nie zmienia automatycznie walki ani nastawienia.'):'';
  const rows=entry.features.map(f=>`<li class="${f.unlocked?'unlocked':'locked'}"><span class="hc-feature-mark" aria-hidden="true">${f.unlocked?'✓':'○'}</span><small>${f.level}</small><span>${escape(f.label)}</span></li>`).join('');
  return bar+narrative+`<ul class="hc-domain-features" aria-label="Progi rozwoju">${rows}</ul>`+help(entry.next!==null?'Następny próg: '+entry.next:'Wszystkie obecnie zdefiniowane progi dostępne.');
}
function domainCardMarkup(key){
  const defaults=defaultDomains();
  return `<article class="hc-domain ${key}"><label>${escape(domainNames[key])}<input data-domain="${key}" type="number" min="0" max="10" value="${defaults[key]}"></label><div data-domain-progress="${key}">${domainProgressMarkup(key,defaults)}</div></article>`;
}

export function panelMarkup({hasMembers=false,debug=false}={}) {
  const view=debug?'debug':'session';
  return `<section class="cpr-horde" data-view="${view}">
    <header class="hc-header"><div><span class="hc-eyebrow">NARZĘDZIA MISTRZA GRY</span><h2>Sterowanie grupą NPC</h2><p>Planowanie ruchu na aktualnej scenie</p></div><span class="hc-version">v${MODULE_VERSION} · CPR</span></header>
    <div class="hc-outcome-mode"><strong data-outcome-mode-status>Dziennik kampanii</strong><button type="button" data-action="outcome-mode-toggle" aria-pressed="false">Włącz testowe oceny</button></div>
    <nav class="hc-view-switch" aria-label="Widok panelu">
      <button type="button" data-action="view-session" aria-pressed="${!debug}"><i class="fas fa-dice" aria-hidden="true"></i> Sesja</button>
      <button type="button" data-action="view-debug" aria-pressed="${debug}"><i class="fas fa-bug" aria-hidden="true"></i> Debug / konfiguracja</button>
      <button type="button" data-action="view-development" aria-pressed="false"><i class="fas fa-chart-line" aria-hidden="true"></i> Rozwój</button>
      <button type="button" data-action="view-analysis" aria-pressed="false"><i class="fas fa-brain" aria-hidden="true"></i> Analiza</button>
    </nav>
    <section class="hc-analysis-page hc-section">
      <h3>Analiza wiedzy Aresa <span class="hc-meta">TYLKO PODGLĄD</span></h3>
      <div class="hc-section-body" data-knowledge aria-live="polite"></div>
    </section>
    <section class="hc-development-page hc-section">
      <h3>Rozwój Aresa <span class="hc-meta">4 DZIEDZINY</span></h3>
      <div class="hc-section-body">
        <p class="hc-help">Cztery niezależne dziedziny kampanii. Wartości zapisują się po zmianie.</p>
        <div class="hc-domain-grid">
          ${Object.keys(domainNames).map(domainCardMarkup).join('')}
        </div>
        <details class="hc-experience"><summary>Kopia zapasowa pamięci Aresa</summary>
          ${help('Plik JSON pobierany lokalnie. Eksport kampanii obejmuje także wspólne starsze dzienniki, wiedzę początkową i rozwój. Eksport testów zawiera tylko jawnie oddzielone dzienniki testowe. Wybór pliku nie zależy od aktywnego trybu ocen.')}
          <div class="hc-command-buttons">${button('export-memory-campaign','Pobierz kopię kampanii','download','hc-subtle')}${button('export-memory-test','Pobierz kopię testów','download','hc-subtle')}</div>
          ${help('Kopie mogą zawierać prywatne notatki fabularne MG; przechowuj je prywatnie. To eksport dzienników, nie pełna kopia świata ani funkcja przywracania.')}
        </details>
        <div class="hc-experience">
          <h4>Wiedza początkowa Aresa</h4>
          <p class="hc-help">Fabularne podstawy ustalone przez MG przed sesjami: cel, znane umiejętności i ograniczenia fikcyjnej postaci. Wspólne dla obu dzienników ocen. Nie zmienia zasad ruchu, alarmu ani statystyk.</p>
          <label>Profil początkowy MG<textarea rows="7" maxlength="4000" data-initial-knowledge placeholder="Cel, wcześniejsza wiedza, ograniczenia postaci RPG..."></textarea></label>
          ${button('initial-knowledge-save','Zapisz wiedzę początkową','book','hc-primary')}
          <p data-initial-knowledge-status class="hc-help" aria-live="polite"></p>
        </div>
        <div class="hc-experience">
          <h4>Dziennik doświadczeń</h4>
          <p class="hc-help">Notuj wydarzenia z sesji i przyznawaj punkty ręcznie w czterech polach powyżej. Wpis zachowuje stan rozwoju z chwili zapisu.</p>
          <label>Sesja<input type="text" data-experience-session maxlength="80" placeholder="np. Sesja 3 – Watson"></label>
          <label>Dziedzina<select data-experience-domain>${Object.entries(domainNames).map(([key,name])=>`<option value="${key}" ${key==='adaptation'?'selected':''}>${name}</option>`).join('')}</select></label>
          <label>Doświadczenie<textarea rows="3" maxlength="1500" data-experience-note placeholder="Co Ares zrozumiał lub zaobserwował?"></textarea></label>
          ${button('experience-save','Zapisz wpis','book','hc-primary')}
          <div class="hc-experience-list" data-development-journal aria-live="polite"></div>
        </div>
        <div class="hc-experience">
          <h4>Obserwacje zachowań w kampanii RPG</h4>
          <p class="hc-help">Potwierdź wyłącznie fakty, które mogły być znane Aresowi. To nie jest automatyczna klasyfikacja intencji.</p>
          <label>Zdarzenie<input data-pattern-incident type="text" maxlength="80" placeholder="np. S3-01"></label>
          <label>Podmiot<select data-pattern-scope>${Object.entries(patternScopes).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>
          <label>Fikcyjna postać (jeżeli wybrano Postać)<input data-pattern-subject type="text" maxlength="80" placeholder="Nazwa postaci w grze"></label>
          <label>Zaobserwowane zachowanie<select data-pattern-kind>${Object.entries(patternKinds).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>
          <label>Opis (opcjonalny)<textarea data-pattern-note rows="2" maxlength="500" placeholder="Co faktycznie Ares zaobserwował?"></textarea></label>
          ${button('pattern-record','Potwierdź obserwację','eye','hc-primary')}
          <div data-pattern-journal aria-live="polite"></div>
          <h4>Propozycje obserwacji RPG</h4>
          <label><input type="checkbox" data-auto-proposals> Zbieraj propozycje zmian widoczności</label>
          <p class="hc-help">Wymaga wspólnego wzroku i zbierania obserwacji. Zatwierdzaj tylko rzeczywiste zdarzenia fabularne, nie ruchy testowe.</p>
          <div data-observation-proposals aria-live="polite"></div>
        </div>
        <div class="hc-experience">
          <h4>Pamięć długoterminowa: wyniki decyzji</h4>
          <div data-active-task aria-live="polite"></div>${button('task-finish','Zakończ zadanie do oceny','flag-checkered')}
          <p class="hc-help" data-outcome-context></p>
          <label>Decyzja<select data-outcome-kind><option value="" selected disabled>Wybierz decyzję</option><optgroup label="Zadania i plany do oceny" data-pending-options></optgroup><optgroup label="Wpis ręczny">${Object.entries(outcomeKinds).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</optgroup></select></label>
          <label>Wynik<select data-outcome-result>${Object.entries(outcomeResults).map(([k,label])=>`<option value="${k}" ${k==='unknown'?'selected':''}>${escape(label)}</option>`).join('')}</select></label>
          <label>Przyczyna wyniku (opcjonalna, wskazuje MG)<select data-outcome-reason><option value="" selected>Nie określono</option>${Object.entries(outcomeReasons).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>
          <div data-signal-review-field style="display:none"><label>Ocena sygnału RPG (opcjonalna, MG)<select data-outcome-signal disabled><option value="" selected>Nie oceniono</option>${Object.entries(signalVerdicts).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>${help('Dopiero po potwierdzeniu przez MG. Brak kontaktu nie oznacza fałszywego alarmu. Ocena niezależna od powodzenia zadania.')}</div>
          <label>Wniosek MG<textarea rows="3" maxlength="1000" data-outcome-note placeholder="Jak się sprawdziła ta decyzja w sesji?"></textarea></label>
          <label>Regiony faktycznie sprawdzone przez NPC (potwierdza MG)<select multiple size="5" data-outcome-region><option value="">Bez potwierdzenia regionu</option></select></label>
          ${help('Opcjonalnie tylko dla zamkniętego zadania z powodzeniem lub częściowym powodzeniem. Wybierz jeden lub więcej regionów bieżącej sceny (Ctrl + klik), jeśli faktycznie sprawdzono je w grze. Brak zaznaczenia oznacza brak potwierdzenia. Nie oznacza to, że jest teraz pusty.')}
          <p class="hc-help" data-region-suggestions></p><button type="button" data-action="region-proposal-use" disabled>Zaznacz propozycje Aresa</button>
          ${button('outcome-save','Zapisz wynik','clipboard-check','hc-primary')} ${button('outcome-skip','Pomiń ocenę','forward')}
          ${help('Historia zapisuje się w świecie RPG. Ocena MG nie zmienia automatycznie rozwoju, alarmu ani ruchu.')}
          <div data-outcome-history aria-live="polite"></div>
        </div>
      </div>
    </section>
    <div class="hc-alert-meter" data-alert-meter aria-live="polite"></div>
    <div class="hc-network-badge" data-network-status aria-live="polite"></div>
    <div class="hc-development-badge" data-development-status aria-live="polite"></div>
    <div class="hc-metrics" data-summary aria-live="polite"></div>
    <div class="hc-state" data-state aria-live="polite"></div><div data-detected class="hc-detected" aria-live="polite"></div><div class="hc-session-status"><p data-active-profile class="hc-help" aria-live="polite"></p><span data-memory-summary class="hc-pill neutral" aria-live="polite"></span></div>
    <details class="hc-section"><summary><i class="fas fa-clipboard-check" aria-hidden="true"></i> Kontrola gotowości sceny RPG <span class="hc-meta" data-readiness-count></span></summary>
      <div class="hc-section-body" data-scene-readiness aria-live="polite"></div>
    </details>
    <details class="hc-section">
      <summary><i class="fas fa-map" aria-hidden="true"></i> Połączenia scen RPG <span class="hc-meta" data-scene-links-count></span></summary>
      <div class="hc-section-body" data-scene-links aria-live="polite"></div>
    </details>
    <details class="hc-section" data-debug-only ${debug||!hasMembers?'open':''}>
      <summary><span class="hc-step">1</span> Przygotowanie sceny <span class="hc-meta">Oznaczenia tokenów</span></summary>
      <div class="hc-section-body">
        ${help('Zaznacz tokeny na mapie i przypisz im rolę. Gracze przypisani do kont są wykrywani automatycznie.')}
        <div class="hc-action-grid">
          ${button('horde','Dodaj NPC do hordy','users')}${button('target','Dodaj cel / sojusznika graczy','crosshairs')}${button('auto-targets','Wykryj graczy','user-check')}
          ${button('cover','Oznacz osłonę','shield-alt')}${button('sensor','Oznacz kamerę','video')}${button('clear','Usuń oznaczenia','eraser')}
        </div>
        <div class="hc-action-grid hc-secondary-grid">
          ${button('select','Zaznacz całą hordę','users')}${button('reveal','Pokaż zaznaczone osłony','eye')}${button('initiative','Wspólna inicjatywa','dice-d20')}
        </div>
        <p data-zone-status class="hc-help"></p>
        <div class="hc-action-grid">
          ${button('retreat-tile','Tile odwrotu','running')}${button('retreat-room','Region schronienia','door-closed')}${button('risk-room','Region analizy / poszukiwań','map')}${button('clear-zone','Usuń oznaczenie strefy','eraser')}
        </div>
        ${help('Zaznacz Tile wyjścia, Region schronienia albo Region do oceny ryzyka i poszukiwania na właściwej warstwie. Oznaczenie nie zmienia widoczności obiektu.')}
      </div>
    </details>
    <details class="hc-section" data-debug-only ${debug?'open':''}>
      <summary><span class="hc-step">2</span> Zaawansowane ustawienia <span class="hc-meta">Profile</span></summary>
      <div class="hc-section-body">
        <div class="hc-fields">
          <label>Rozdział celów<select data-distribution><option value="balanced">Koordynowany / rozstawienie</option><option value="nearest">Najbliższy</option></select></label>
          <label>Wyzwalacz alarmu<select data-alarm-trigger><option value="aggression">Zgłoszona agresja</option><option value="contact">Utrzymany kontakt</option></select></label>
          <label>Przejścia przez drzwi<select data-door-policy><option value="pass">Odblokowane: bez otwierania</option><option value="open">Otwieraj przy patrolu regionów i poszukiwaniu</option></select></label>
          <label>Źródło celów<select data-target-mode><option value="auto">Gracze + oznaczone NPC</option><option value="manual">Tylko ręcznie wskazane (T)</option></select></label>
          <label>Priorytet zagrożenia<select data-priority><option value="">Brak priorytetu</option></select></label>
        </div>
        <p data-mode-help class="hc-help"></p>
        <div class="hc-options">
          <label class="hc-check"><input data-auto-move type="checkbox" checked> MOVE z karty postaci</label>
          <label class="hc-budget">MOVE ręczny / zastępczy <input data-budget type="number" min="0" max="24" value="4" aria-label="Limit ruchu w polach"><small>pól</small></label>
        </div>
        <label class="hc-check hc-vision-toggle"><input data-shared-vision type="checkbox"> Wspólny wzrok grupy <span class="hc-meta">NPC i kamery</span></label>
      </div>
    </details>
    <section class="hc-section hc-command">
      <h3><span class="hc-step" data-debug-only>3</span> Plan i wykonanie</h3>
      <div class="hc-section-body">
        <div class="hc-experience"><div data-scene-objective aria-live="polite"></div>${button('scene-objective-editor','Cele sceny RPG','flag','hc-subtle')}</div>
        <div class="hc-experience"><div data-protected-rooms aria-live="polite"></div>${button('protected-rooms-editor','Chronione pomieszczenia RPG','shield-alt','hc-subtle')}</div>
        <div class="hc-experience"><strong>Interakcja RPG (MG)</strong><div data-roleplay-pause-status aria-live="polite"></div>${help('Zaznacz NPC, aby zatrzymać jego ruch na czas rozmowy lub sceny fabularnej. Wznowienie zachowuje trasę i punkt patrolu; pozostałe NPC działają normalnie.')}${button('roleplay-pause','Wstrzymaj zaznaczonych NPC','pause','hc-subtle')}${button('roleplay-resume','Wznów zaznaczonych NPC','play','hc-subtle')}</div>
        <div class="hc-experience"><strong>Zadania NPC RPG</strong><div data-npc-task-roster aria-live="polite"></div>${button('npc-task-editor','Przydziel zadania NPC','list','hc-subtle')}</div><div class="hc-experience"><strong>Dziennik przebiegów patroli RPG</strong><div data-patrol-journal aria-live="polite"></div></div>
        <div class="hc-experience"><div data-region-patrol-status aria-live="polite"></div><div data-door-observations aria-live="polite"></div><div data-door-clue-status class="hc-experience" aria-live="polite"></div>${button('region-patrol-toggle','Włącz patrole po regionach RPG','route','hc-subtle')}${button('region-look-toggle','Włącz obrót podczas patrolu','sync','hc-subtle')}${help('Losowy punkt regionu: preferowany środek lub pole przy drzwiach. Obrót na końcu ruchu po dotarciu i pokonaniu łącznie przynajmniej pełnego MOVE (minimum 3 pola). Samodzielny obrót 90° kosztuje 1 MOVE; jeśli budżet się skończy, obrót czeka na kolejny krok. Obrót w kierunku chodzenia nie kosztuje dodatkowo.')}</div>
        <div class="hc-fields hc-session-fields"><label>Profil<select data-mode><option value="rush">Wręcz — koordynacja</option><option value="cover">Wręcz + osłony</option><option value="retreat">Wycofanie — bieg (2× MOVE)</option><option value="charge">Szarża — 2× MOVE + atak</option><option value="search">Poszukiwanie ostatniej pozycji</option><option value="patrol">Patrol po trasie</option><option value="auto">Ares — automatyczna reakcja</option></select></label><label>Reakcja Aresa na alarm <select data-alarm-response><option value="hold">Czekaj na MG</option><option value="rush">Wręcz</option><option value="cover">Wręcz + osłony</option><option value="retreat">Wycofanie</option><option value="charge">Szarża (reguła kampanii)</option></select></label></div>
        <div class="hc-playback"><label><span>Tempo animacji NPC</span><strong data-playback-label aria-live="polite">5 / 11 · Chód</strong><input data-playback-pace type="range" min="1" max="11" step="1" value="5" aria-label="Tempo animacji NPC"></label><div class="hc-playback-scale"><span>Spokojny chód</span><span>Bieg</span><span>Natychmiast</span></div>${help('Wizualna prędkość w Foundry; nie zmienia MOVE ani wybranej trasy.')}</div>
        <div class="hc-command-buttons hc-main-commands">${button('step-ares','Krok','step-forward','hc-primary')}${button('apply','Wykonaj ruch','play','hc-execute')}${button('undo','Cofnij ruch','undo')}</div>
        <div class="hc-experience">${button('roll-queue-editor','Zbiorcze rzuty NPC RPG','dice','hc-subtle')}</div>
        <div class="hc-experience"><div data-active-task aria-live="polite"></div>${button('task-finish','Zakończ zadanie do oceny','flag-checkered')}</div>
        <div class="hc-secondary-commands">${button('plan','Przelicz bez kroku','route','hc-subtle')}${button('clear-last-positions','Wyczyść ostatnie pozycje','eraser','hc-subtle')}<span data-debug-only>${button('select-auto','Tryb Aresa','brain','hc-subtle')}</span></div>
        <div class="hc-hostility"><span data-hostility class="hc-help"></span>${button('report-aggression','Agresja drużyny','exclamation-triangle','hc-aggression')}${button('clear-aggression','Zakończ wrogość','handshake','hc-subtle')}</div><div data-assignments class="hc-assignments"></div>
        <details class="hc-relation" open><summary>Ocena Aresa: relacja z drużyną</summary>
          <div data-relation aria-live="polite"></div>
          <label>Zaobserwowane zdarzenie <select data-relation-kind>${Object.entries(relationEvents).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>
          <label>Opis (opcjonalny)<input type="text" data-relation-note maxlength="500" placeholder="Co Ares zaobserwował?"></label>
          ${button('relation-record','Zapisz obserwację','book','hc-subtle')}
          ${help('Ocena fabularna opiera się wyłącznie na obserwacjach potwierdzonych przez MG. Nie zmienia alarmu samodzielnie.')}
        </details>
        <details class="hc-relation"><summary>Pamięć fabularna poszczególnych postaci RPG</summary>
          <div data-character-relation-status aria-live="polite"></div>
          <label>Postać RPG (nazwa lub stały pseudonim)<input data-character-relation-name type="text" maxlength="80" placeholder="Nazwa postaci, nie gracza"></label>
          <label>Potwierdzone zdarzenie <select data-character-relation-kind>${Object.entries(characterRelationKinds).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label>
          <label>Opis (opcjonalny)<input data-character-relation-note type="text" maxlength="500" placeholder="Co Ares zaobserwował?"></label>
          ${button('character-relation-record','Zapisz zdarzenie postaci','book','hc-subtle')}
          <div data-character-relations aria-live="polite"></div>
        </details>
        <div class="hc-noise-controls"><label>Rodzaj zdarzenia RPG <select data-noise-kind>${Object.entries(signalKinds).map(([k,label])=>`<option value="${k}">${escape(label)}</option>`).join('')}</select></label><label>Dywersja (kroki) <input data-noise-ttl type="number" min="1" max="60" value="8" aria-label="Czas dywersji"></label>${button('noise-placement','Wskaż dywersję','map-marker-alt','hc-subtle')}${button('clear-noise','Anuluj sygnał','times','hc-subtle')}<span data-noise-status class="hc-help" aria-live="polite"></span></div><div class="hc-experience" data-rpg-signal-learning aria-live="polite"></div>
        <div data-plan aria-live="polite"></div>
      </div>
    </section>
    <details class="hc-section" data-debug-only ${debug?'open':''}><summary><i class="fas fa-eye" aria-hidden="true"></i> Widoczność celów <span class="hc-meta" data-vision-count></span></summary>
      <div class="hc-section-body"><p data-vision-status class="hc-help"></p><div data-seen></div>${help('Włącz Vision na NPC i kamerach. Jeden obserwator wystarczy; zamknięte ściany zasłaniają cele.')}</div>
    </details>
    <details class="hc-section" data-debug-only ${debug?'open':''}><summary><i class="fas fa-route" aria-hidden="true"></i> Patrole NPC <span class="hc-meta">Trasy i przydziały</span></summary>
      <div class="hc-section-body">${button('open-patrol-editor','Otwórz edytor patroli','map-marker-alt','hc-primary')}<div data-patrol-summary></div></div>
    </details>
    <details class="hc-section" data-debug-only ${debug?'open':''}><summary><i class="fas fa-brain" aria-hidden="true"></i> Pamięć i alarm <span class="hc-meta">Skradanie</span></summary>
      <div class="hc-section-body">
        <div class="hc-options"><label class="hc-check"><input type="checkbox" data-memory-enabled> Zbieraj obserwacje</label><label class="hc-budget">Pamięć (kroki) <input data-memory-ttl type="number" min="1" max="20" value="3"></label></div>
        <div class="hc-network-config">
          <strong>Sieć scen Aresa</strong><label>Nazwa opcjonalnej grupy <input data-network-name maxlength="40" type="text" placeholder="Puste = automatycznie"></label>
          <div class="hc-command-buttons">${button('network-save','Zapisz grupę / auto','network-wired')}${button('network-off','Wyłącz dla sceny','unlink')}</div>
          <div class="hc-command-buttons">${button('network-broadcast','Rozgłoś stan','broadcast-tower')}${button('network-reset','Reset alarmu sieci','undo')}</div>
          <p data-network-scenes class="hc-help"></p>
          ${help('Automatycznie łączy sceny z oznaczonym NPC lub kamerą. Przekazuje tylko stan 1–4, bez pozycji. Reset sieci nie usuwa pamięci poszczególnych scen.')}
        </div>
        <div data-memory></div>
        <p data-ares-status class="hc-help" aria-live="polite"></p>
        <div class="hc-network-config"><strong>Raport decyzji Aresa</strong><p class="hc-help">Zapisuje lokalnie ustawienia, stan i zadania NPC. Nie zawiera współrzędnych, nazw postaci ani zawartości kart.</p>${button('export-decision-report','Pobierz raport JSON','file-download','hc-primary')}</div>
        ${help('Tryb Aresa wybiera automatyczne zachowanie, a Krok wybranego profilu nie zmienia ustawionego profilu. Alarm jest stanem pamięci. Reakcja na alarm zależy od wyboru w głównej sekcji; wykonanie ruchu zatwierdza MG.')}
        <div class="hc-command-buttons">${button('capture-observe','Sprawdź widoczność','eye')}${button('step-observe','Krok obserwacji','step-forward','hc-primary')}${button('reset-memory','Wyczyść pamięć','eraser')}</div>
        <details ${debug?'open':''}><summary>Obrotowe kamery</summary><div class="hc-fields"><label>Łuk obrotu (°)<input data-camera-span type="number" min="1" max="360" value="180"></label><label>Krok obrotu (°)<input data-camera-step type="number" min="1" max="180" value="45"></label></div><div class="hc-command-buttons">${button('camera-sweep','Włącz obrót zaznaczonych','sync-alt')}${button('camera-static','Zatrzymaj obrót','stop')}</div>${help('Zaznacz tokeny już oznaczone jako kamery. Obrót odbywa się przy kroku obserwacji; widzenie zależy od ich Vision.')}</details>
        ${help('Krok obserwacji przesuwa czas o 1, aktualizuje pamięć i obraca aktywne kamery. Nie wykonuje ruchów NPC ani ataków. W trybie Aresa krok sam przełącza między patrolem a poszukiwaniem.')}
      </div>
    </details>
    <details class="hc-section" data-debug-only ${debug?'open':''}><summary><i class="fas fa-calculator" aria-hidden="true"></i> Kalkulacja ryzyka Aresa <span class="hc-meta">Oceny pomieszczeń</span></summary>
      <div class="hc-section-body"><div class="hc-fields"><label>Liczba znanych przeciwników (0 = auto)<input data-expected-targets type="number" min="0" max="100" value="0"></label><label>Promień przypuszczeń (pola)<input data-risk-radius type="number" min="1" max="64" value="12"></label></div><div data-risk></div>${help('Ryzyko to estymacja, a nie pozycja niewykrytego gracza. Oceny indywidualne zmienisz w Widoczności celów.')}</div>
    </details>
    <details class="hc-section" data-debug-only ${debug?'open':''}><summary><i class="fas fa-users" aria-hidden="true"></i> Lista NPC <span class="hc-meta" data-member-count></span></summary><div data-members class="hc-section-body"></div></details>
    <footer class="hc-foot">Ruch wymaga zatwierdzenia przez MG. <span data-debug-only>Rzuty i obrażenia rozlicza MG. Cofnięcie ruchu nie zamyka drzwi.</span></footer>
  </section>`;
}

export function patrolEditorMarkup(){
  return `<section class="cpr-horde hc-patrol-editor">
    <header class="hc-header"><div><span class="hc-eyebrow">TILE CONTROLS</span><h2>Edytor patroli Aresa</h2><p>Waga 0: punkt poszukiwania. Wagi 1–5: patrol.</p></div><span class="hc-version">v${MODULE_VERSION} · CPR</span></header>
    <div class="hc-section"><h3>Punkty patrolowe</h3><div class="hc-section-body">
      <div class="hc-fields"><label>Trasa<input data-patrol-name list="hc-patrol-route-options" type="text" maxlength="40" value="Patrol A"><datalist id="hc-patrol-route-options" data-patrol-options></datalist></label><label>Waga (0–5; 0 = szukanie)<input type="number" data-patrol-weight min="0" max="5" value="3"></label><label>Nr istniejącego Tile (0 = następny)<input type="number" data-patrol-order min="0" max="9999" value="0"></label><label>Losowe pole wokół punktu (0–2)<input type="number" data-point-tolerance min="0" max="2" value="1"></label><label>Strategia<select data-patrol-strategy><option value="ordered">Stała kolejność</option><option value="adaptive">Zmienne priorytety</option></select></label></div>
      <div class="hc-action-grid">${button('patrol-create','Umieść punkty patrolu','map-marker-alt','hc-primary')}${button('search-create','Umieść punkty poszukiwań','search','hc-primary')}${button('patrol-point','Oznacz istniejący Tile','map-pin')}${button('patrol-weight','Zmień wagę','sliders-h')}${button('patrol-unpoint','Usuń oznaczenie Tile','eraser')}</div>
      <p data-placement-status class="hc-help" aria-live="polite"></p>
    </div></div>
    <div class="hc-section"><h3>Przydziały jednostek</h3><div class="hc-section-body">
      <label class="hc-check"><input type="checkbox" data-patrol-auto> Przydzielaj dostępne NPC podczas spokojnego kroku Aresa</label>
      <div class="hc-action-grid">${button('patrol-auto-assign','Przydziel dostępnych','users','hc-primary')}${button('patrol-assign','Przypisz zaznaczonych','user-check')}${button('patrol-unassign','Odepnij / rezerwa','unlink')}${button('patrol-include','Przywróć do patrolu','undo')}</div>
      <p data-patrol-availability class="hc-help" aria-live="polite"></p>
      ${help('Automat nie nadpisuje istniejących tras. Odpiętych NPC nie przydziela ponownie, dopóki nie przywrócisz ich do patrolu. Ręczne przypisanie lub odpięcie wymaga zaznaczenia tokenów na warstwie Token Controls.')}
    </div></div>
    <div data-patrol></div>
  </section>`;
}
export function tokenLabels(tokens) {
  const counts=new Map(), labels=new Map(), seen=new Map();
  for(const t of tokens) counts.set(t.name,(counts.get(t.name)??0)+1);
  for(const t of [...tokens].sort((a,b)=>String(a.id).localeCompare(String(b.id)))) {
    const n=(seen.get(t.name)??0)+1;seen.set(t.name,n);
    labels.set(t.id,counts.get(t.name)>1?`${t.name} #${n}`:t.name);
  }
  return labels;
}
export function metricsMarkup({members,visible,candidates,covers,sensors}) {
  return [[members,'NPC'],[`${visible}/${candidates}`,'Widoczne cele'],[covers,'Osłony'],[sensors,'Kamery']].map(([value,label],i)=>`<div class="hc-metric" ${i>=2?'data-debug-only':''}><strong>${escape(value)}</strong><span>${label}</span></div>`).join('');
}
export function detectedMarkup(visible,labels,shared,lost=[]){
  const names=entries=>entries.map(t=>`<span class="hc-pill neutral">${escape(labels.get(t.id)??t.name)}</span>`).join('');
  return `<div class="hc-contact-row"><strong>${shared?'Wykryto':'Cele ręczne'}</strong>${visible.length?names(visible):'<span class="hc-help">Brak</span>'}</div>${shared&&lost.length?`<div class="hc-contact-row"><strong>Poszukiwani</strong>${names(lost)}</div>`:''}`;
}
export function stateMarkup({members,candidates,visible,enabled,shared,draft,busy,retreat=false,safeZones=0,search=false,lost=0,patrol=false,routes=0,auto=false,autoMessage=""}) {
  const [type,message] = busy?['neutral','Przetwarzanie…']:!members?['warn','Włącz Debug, zaznacz tokeny i dodaj je do hordy.']:draft?['good','Plan gotowy. Sprawdź go, następnie wykonaj ruch.']:auto?['neutral',escape(autoMessage)]:patrol?(visible?['warn','Wykryto cel — patrol wstrzymany.']:lost?['warn','Trwa poszukiwanie — wybierz odpowiedni profil.']:routes?['good','Gotowe do planowania patrolu.']:['warn','Najpierw przygotuj trasę patrolu.']):search?(lost?['good','Gotowe do sprawdzenia ostatnich pozycji.']:['warn','Brak niezweryfikowanej ostatniej pozycji.']):retreat&&safeZones?['good','Gotowe do wycofania w oznaczone strefy.']:!candidates?['warn','Nie wykryto celów. Wskaż graczy lub oznacz NPC.']:shared&&!enabled?['warn','Brak aktywnych obserwatorów. Sprawdź Vision.']:!visible?['warn','Brak widocznych celów. Ruch ofensywny wstrzymany.']:['good','Gotowe do planowania.'];
  return `<span class="hc-dot ${type}"></span>${message}`;
}
export function visibilityMarkup(candidates,witnesses,labels,shared,getThreat=()=>10){

  if(!candidates.length)return '<p class="hc-empty">Brak celów na scenie.</p>';
  return candidates.map(t=>{
    const ws=shared?witnesses.get(t.id)??[]:[{id:t.id,name:'Tryb ręczny'}],names=ws.map(w=>labels.get(w.id)??w.name).join(', ');
    return `<article class="hc-seen-row"><strong>${escape(labels.get(t.id)??t.name)}</strong><span class="hc-pill ${ws.length?'good':'muted'}" title="${escape(names)}">${shared?(ws.length?`Widoczny · ${ws.length} oczu`:'Niewidoczny'):'Tryb ręczny'}</span>${`<label class="hc-threat">Zagrożenie <input type="number" min="0" max="100" step="1" data-threat="${escape(t.id)}" value="${escape(getThreat(t))}" title="Ocena zagrożenia, zapisywana dla postaci"></label>`}${ws.length?`<span class="hc-witnesses">${escape(names)}</span>`:''}</article>`;
  }).join('');
}
export function membersMarkup(members,labels){
  if(!members.length)return '<p class="hc-empty">Brak oznaczonych NPC.</p>';
  return members.map(t=>`<article class="hc-member"><strong>${escape(labels.get(t.id)??t.name)}</strong><span class="hc-stat">${t.hp===null?'—':escape(t.hp)+' PZ'}</span><span class="hc-stat">${t.move===null?'—':'MOVE '+escape(t.move)}</span><button type="button" data-token="${escape(t.id)}" title="Wybierz token na mapie"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> Pokaż</button></article>`).join('');
}
export function alertMeterMarkup(level,auto=true,noise=false,override=null){
  const labels=['Spokój','Podejrzenie','Poszukiwanie','Eliminacja'];
  const notes=['Patrol lub spokój','Weryfikacja kontaktu',noise?'Dywersja i kontynuacja patroli':'Poszukiwanie i pilnowanie punktów 5','Reakcja alarmowa MG'];
  const stages=labels.map((label,i)=>'<button type="button" data-action="alert-level-'+(i+1)+'" class="hc-alert-stage stage-'+(i+1)+(level===i+1?' current':'')+'"'+(level===i+1?' aria-current="step"':'')+' aria-pressed="'+(override===i+1)+'" title="Wymuś: '+escape(notes[i])+'"><strong>'+(i+1)+'</strong><span>'+escape(label)+'</span></button>').join('');
  return '<div class="hc-alert-heading"><strong>Stan Aresa · '+(override?'RĘCZNY '+override:auto?'AUTO':'Profil ręczny')+'</strong><button type="button" class="hc-subtle hc-alert-auto" data-action="alert-auto" aria-pressed="'+(auto&&!override)+'">AUTO</button><small>'+(level?escape(notes[level-1]):'Brak aktywnej pamięci / wizji')+'</small></div><div class="hc-alert-stages">'+stages+'</div><button type="button" class="hc-subtle" data-action="alert-reset" title="Resetuje bieżącą pamięć kontaktów na tej scenie i wspólny alarm, zachowuje rozwój i dzienniki">Reset alarmu (MG)</button>';
}
export function planMarkup(shown,isDraft,labels){
  if(!shown?.length)return '<div class="hc-empty hc-plan-empty">Brak planu. Kliknij <strong>Krok</strong> lub przelicz plan bez kroku.</div>';
  const retreat=shown[0]?.mode==='retreat', charge=shown[0]?.mode==='charge',search=shown[0]?.mode==='search',patrol=shown[0]?.mode==='patrol';
  const noise=shown.some(p=>p.noise),mixed=shown.some(p=>p.mode==='guard')||(noise&&shown.some(p=>p.mode==='patrol'));
  const rows=shown.map(p=>{const guard=p.mode==='guard',retreat=p.mode==='retreat',charge=p.mode==='charge',search=p.mode==='search',patrol=p.mode==='patrol';return `<tr><td><button class="hc-token-link" type="button" data-token="${escape(p.id)}" title="Pokaż NPC na mapie">${escape(labels.get(p.id)??p.name)}</button></td><td>${escape(labels.get(p.targetId)??p.targetName)}</td><td><strong>${p.path.length+(p.lookCost??0)}/${p.budget}</strong> <small>${p.lookCost?'MOVE':'pól'}</small></td><td><span class="hc-pill ${p.adjacent||p.hidden?'good':p.path.length?'neutral':'muted'}">${p.doorClueKey!==undefined?(p.arrived?'Sprawdź region (RPG)':p.doorId?'Otwórz drzwi':'Sprawdzenie drzwi'):p.lookAfterMove?(p.path.length?(p.arrived?'Punkt + obrót (1 MOVE)':'Ruch + obrót (1 MOVE)'):'Obrót (1 MOVE)'):p.lookDeferred?'Punkt · obrót w kolejnej turze':guard?(p.arrived?'Pilnuje punktu':p.path.length?'Do punktu 5':'Bez ruchu'):patrol?(p.doorId?'Otwórz drzwi':p.arrived?'Punkt osiągnięty':p.path.length?'Patrol':'Bez ruchu'):search?(p.noise?(p.arrived?'Sprawdzono dywersję':p.path.length?'Sprawdzenie sygnału':'Bez ruchu'):p.investigate?(p.doorId?'Otwórz drzwi':p.arrived?(p.room?'Sprawdzono Region':'Kontakt sprawdzony'):p.path.length?(p.room?'Sprawdzenie Regionu':'Sprawdzenie kontaktu'):'Bez ruchu'):p.doorId?'Otwórz drzwi':p.arrived?(p.room?'Sprawdzono Region':'Sprawdzono miejsce'):p.path.length?'Poszukiwanie':'Bez ruchu'):retreat?(p.arrived?'W strefie odwrotu':p.zone?'Do strefy':p.hidden?'Poza linią wzroku':p.path.length?'Wycofanie':'Bez ruchu'):p.adjacent?(charge?'Szarża: przy celu':'Przy celu'):p.path.length?(p.queued?'Obejście / zajęte pola':'Podejście'):escape(p.blocked??'Bez ruchu')}</span>${p.zoneRisk!=null?`<small class="hc-cover">Ryzyko ${Math.round(p.zoneRisk)}</small>`:''}${p.coverName?`<small class="hc-cover">Osłona: ${escape(p.coverName)}</small>`:''}</td><td>${!guard&&!retreat&&!search&&!patrol&&!isDraft&&p.adjacent?`<button class="hc-card-button" type="button" data-action-card="${escape(p.id)}" data-target-id="${escape(p.targetId)}" title="Otwórz kartę NPC i wskaż cel"><i class="fas fa-id-card" aria-hidden="true"></i> Karta</button>`:'—'}</td></tr>`}).join('');
  return `<div class="hc-plan-header"><strong>${isDraft?'Podgląd planu':'Ostatni wykonany plan'}</strong><span>${mixed&&noise?`${shown.filter(p=>p.noise).length} dywersja · ${shown.filter(p=>p.mode==='patrol').length} patrole`:mixed?`${shown.filter(p=>p.mode==='guard').length} ochrony · ${shown.filter(p=>p.mode==='search').length} poszukiwania`:patrol?`${shown.filter(p=>p.arrived).length}/${shown.length} NPC przy punkcie patrolu`:search?`${shown.filter(p=>p.arrived).length}/${shown.length} NPC przy ostatniej pozycji`:retreat?`${shown.filter(p=>p.hidden).length}/${shown.length} NPC poza linią wzroku`:`${shown.filter(p=>p.adjacent).length}/${shown.length} NPC przy celu`}</span></div><div class="hc-table-wrap"><table class="hc-table"><thead><tr><th>NPC</th><th>${mixed?'Zadanie / cel':patrol?'Punkt trasy':search?'Ostatnia pozycja':retreat?(shown.some(p=>p.zone)?'Kierunek odwrotu':'Zagrożenie'):'Cel'}</th><th>Ruch</th><th>Status</th><th>Karta</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function riskMarkup(risk){
  const statusLabel={occupied:'Wykryte zagrożenie',potential:'Potencjalne zagrożenie',near:'W pobliżu grupy',unknown:'Brak danych',lower:'Niższe ryzyko'};
  const head=`<p class="hc-help">Wykryto ${risk.seen}/${risk.expected} · Nieznana pozycja: ${risk.missing}</p>`;
  if(!risk.zones.length)return head+'<p class="hc-empty">Oznacz Regiony, aby oceniać ryzyko pomieszczeń.</p>';
  return head+risk.zones.map(z=>`<div class="hc-risk-row"><strong>${escape(z.name)}</strong><span class="hc-pill ${z.blocked?'danger':z.status==='potential'||z.status==='near'?'warn':z.status==='lower'?'good':'muted'}">${statusLabel[z.status]}</span><div class="hc-help">W środku: ${z.visibleCount} · Suma: ${Math.round(z.direct)} · W pobliżu: ${z.nearbyCount} · Ryzyko: ${Math.round(z.risk)}</div></div>`).join('');
}

export function memoryMarkup(view,enabled,shared,cameras){
  if(!enabled)return '<p class="hc-empty">Zbieranie obserwacji jest wyłączone.</p>';
  if(!shared)return '<p class="hc-empty">Włącz wspólny wzrok, aby pamięć aktualizowała rzeczywiste wykrycia.</p>';
  const labels={alarm:'ALARM',suspicion:'PODEJRZENIE',search:'POSZUKIWANIE',calm:'SPOKÓJ'};
  const style={alarm:'danger',suspicion:'warn',search:'neutral',calm:'good'};
  const head=`<div class="hc-plan-header"><span class="hc-pill ${style[view.status]}">${labels[view.status]}</span><span>Krok ${view.tick} · Obrotowe kamery: ${cameras}</span></div>`;
  if(!view.records.length)return head+'<p class="hc-empty">Brak zapamiętanych celów.</p>';
  return head+view.records.map(r=>`<div class="hc-risk-row"><strong>${escape(r.name)}</strong><span class="hc-pill ${r.visible?'good':r.checked?'muted':'warn'}">${r.visible?'Widoczny':r.roomSearch&&view.tick<r.roomSearch.until?'Poszukiwanie w Regionach':r.checked?'Sprawdzono':`Widziany ${r.age} kroków temu`}</span><small class="hc-help">Ostatni zapis: (${Math.round(r.x)}, ${Math.round(r.y)}) pikseli</small></div>`).join('');
}

export function patrolMarkup(routes,members){
  if(!routes.size)return '<p class="hc-empty">Brak oznaczonych tras.</p>';
  return [...routes].map(([name,points])=>{
    const assigned=members.filter(t=>t.route===name);
    return `<article class="hc-risk-row"><strong>${escape(name)}</strong><span class="hc-pill neutral">${points.length} pkt · ${assigned.length} NPC</span><div class="hc-help">Kolejność: ${points.map(p=>escape(p.order)+' (w'+escape(p.weight)+')').join(' → ')} · ${assigned.map(t=>escape(t.name)).join(', ')||'Nieprzypisane'}</div></article>`;
  }).join('');
}

export function experienceMarkup(journal){
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(!entries.length)return help('Brak wpisów. Dodaj pierwsze doświadczenie po sesji.');
  return entries.slice().reverse().map(e=>{
    const stats=normalizeDomains(e.stats);
    return `<article class="hc-experience-entry"><strong>${escape(e.session)}</strong><small>${escape(domainNames[e.domain]??'Inne')} · ${escape(String(e.at??'').slice(0,10))}</small><p>${escape(e.note)}</p><small>S ${stats.strategy} | T ${stats.technology} | A ${stats.adaptation} | B ${stats.behaviorism}</small></article>`;
  }).join('');
}

export function relationMarkup(view,journal){
  const titles={unknown:'Brak obserwacji',caution:'Zalecana ostrożność',hostile:'Rekomendowana wrogość',peaceful:'Możliwy pokojowy kontakt'};
  const details=Object.entries(view.counts).filter(([,n])=>n>0).map(([k,n])=>escape(relationEvents[k])+': '+n).join(' · ');
  const reason=view.entries?('Ocena: '+view.score+'/10 · B '+view.level+'/10. '+details):'Dodaj zaobserwowane wydarzenie, aby rozpocząć ocenę.';
  const verdict=view.action==='hostile'?'Zatwierdź wrogość na scenie':'Zatwierdź zakończenie wrogości na scenie';
  const controls=view.action&&!view.dismissed?`<div class="hc-secondary-commands"><button type="button" class="hc-primary" data-action="relation-approve" data-relation-key="${escape(view.key)}">${verdict}</button><button type="button" data-action="relation-dismiss" data-relation-key="${escape(view.key)}">Odrzuć</button></div>`:view.dismissed?help('Odrzucono. Nowa ocena po kolejnej obserwacji lub zmianie behawiorystyki.'):'';
  const recent=(journal?.entries??[]).slice(-3).reverse().filter(e=>e&&Object.hasOwn(relationEvents,e.kind)).map(e=>`<li>${escape(relationEvents[e.kind])}${e.note?' — '+escape(e.note):''}</li>`).join('');
  return `<strong class="hc-relation-verdict">${titles[view.recommendation]}</strong>${help(reason)}${recent?`<ul class="hc-relation-history">${recent}</ul>`:''}${controls}`;
}

export function characterRelationsMarkup(view){
  const labels={open:'Otwartość na rozmowę',distant:'Nieufność fabularna',uncertain:'Niepewna relacja'};
  const p=view.perspective;
  const patterns={mixed:'Zapisano próby kontaktu i konflikt. Obraz niejednoznaczny.',contact:'Zapisano próby rozmowy lub pomoc.',conflict:'Zapisano kontakt konfliktowy.',defense:'Zapisano samoobronę.',neutral:'Zapisano neutralny kontakt.',unknown:'Brak potwierdzonych zdarzeń postaci.'};
  const behaviorLabels={mixed:'Różne zachowania, brak jednoznacznego wniosku',limited:'Za mało powtarzalnych obserwacji',contact:'Powtarzający się kontakt lub pomoc',conflict:'Powtarzające się zdarzenia konfliktowe',defense:'Powtarzająca się samoobrona'};
  const contextLabels={unknown:'Motywacja nieznana',ambiguous:'Sprzeczne zdarzenia; motywacja niejednoznaczna',selfDefense:'MG potwierdził samoobronę; nie utożsamiać jej z atakiem',cooperation:'Potwierdzone próby współpracy; motywacja pozostaje nieznana',conflict:'Potwierdzone zdarzenia konfliktowe; motywacja pozostaje nieznana'};
  const insight=p.insights.map(row=>`<li><strong>${escape(row.character)}</strong>: ${escape(behaviorLabels[row.behavior])}${p.stage.id==='individual'?' · '+escape(contextLabels[row.context]):''}</li>`).join('');
  const perspective=`<article class="hc-experience-entry"><strong>Perspektywa Aresa: ${escape(p.stage.label)} (B ${view.level})</strong>${help(escape(p.stage.description))}${help(escape(patterns[p.pattern]))}${insight?`<ul class="hc-relation-history">${insight}</ul>`:''}</article>`;
  if(!view.characters.length)return perspective;
  return perspective+help('Notatki MG: niezależne oceny poszczególnych postaci. Nie są automatyczną decyzją Aresa i nie zmieniają alarmu, ruchu ani walki.')+
    view.characters.map(row=>{
      const counts=Object.entries(row.counts).filter(([,n])=>n>0).map(([kind,n])=>escape(characterRelationKinds[kind])+': '+n).join(' · ');
      const recent=row.recent.map(entry=>`<li>${escape(characterRelationKinds[entry.kind])}${entry.note?' — '+escape(entry.note):''}</li>`).join('');
      return `<article class="hc-experience-entry"><strong>${escape(row.character)}</strong>${help(escape(labels[row.stance])+' · zaufanie fabularne '+(row.score>0?'+':'')+row.score+'/10 · wpisy: '+row.entries)}${help(counts)}<ul class="hc-relation-history">${recent}</ul></article>`;
    }).join('');
}
export function sceneReadinessMarkup(report){
  const labels={ok:'OK',warn:'UWAGA',info:'INFORMACJA'};
  return `<strong>${escape(report.scene)} · ${report.warnings?report.warnings+' uwag':'Brak uwag'} </strong>`+
    help('Podgląd konfiguracji aktualnie przeglądanej sceny. Nie zmienia danych i nie gwarantuje prawidłowego działania wszystkich reguł gry.')+
    `<ul class="hc-relation-history">${report.checks.map(c=>`<li><strong>${escape(labels[c.status]??'INFORMACJA')} · ${escape(c.label)}</strong>${help(escape(c.detail))}</li>`).join('')}</ul>`;
}
export function sceneLinksMarkup(report){
  const status={linked:'Połączone',disabled:'Wyłączone',missing:'Brak poprawnego regionu docelowego',outside:'Cel poza zakresem przeglądu',local:'Przejście na tej samej scenie'};
  const scope=report.groupName?'Grupa: '+escape(report.groupName):'Tylko bieżąca scena. Nazwij grupę, aby sprawdzić połączenia pięter.';
  const label=link=>escape(link.fromName)+' / '+escape(link.fromRegion)+' → '+(link.toName?escape(link.toName)+' / '+escape(link.toRegion):'cel niezweryfikowany');
  const details=report.links.map(link=>'<li><strong>'+label(link)+'</strong>'+help(status[link.status]+(link.status==='linked'?(link.returnLink?' · istnieje połączenie powrotne':' · brak połączenia powrotnego'):'')+(link.choice?' · wybór gracza':'') )+'</li>').join('');
  return '<strong>'+scope+'</strong>'+help('Skonfigurowane regiony Teleport Token w Foundry V12. To tylko odczyt; nie sprawdza przechodzenia i nie przenosi tokenów.')+
    '<ul class="hc-relation-history">'+report.scenes.map(s=>'<li>'+escape(s.name)+' · wyjścia: '+s.outgoing+' · wejścia: '+s.incoming+'</li>').join('')+'</ul>'+
    (details?'<ul class="hc-relation-history">'+details+'</ul>':help('Nie wykryto zachowań teleportacji w tym zakresie.'));
}
export function activeTaskMarkup(journal){
  const t=activeOutcomeTask(journal);
  if(!t)return help('Brak aktywnego zadania. Pierwsze wykonanie ruchu rozpocznie nowe.');
  return `<strong>Aktywne zadanie: ${escape(outcomeKinds[t.kind])}</strong>`+
    help('Wykonania: '+t.steps+' · przerwane: '+t.interruptions)+
    help('Ostatni plan: '+escape(outcomeKinds[t.lastKind])+' · '+escape(executionLabels[t.lastExecution])+'. Zamknij zadanie, gdy cel gry został rozstrzygnięty, nie po każdym ruchu.');
}
export function pendingOutcomeOptionsMarkup(journal){
  return pendingOutcomes(journal).slice().reverse().map(p=>`<option value="pending:${Number(p.key)}">${escape('#'+p.key+' · '+outcomeKinds[p.kind]+' · '+executionLabels[p.execution]+' · '+(p.steps?p.steps+' kroków, '+p.interruptions+' przerwanych':p.participants+' NPC')+' · '+p.at.slice(0,16).replace('T',' ')+ ' UTC')}</option>`).join('');
}
export function regionReviewOptions(sceneId,regions=[],proposals=[]){
  const suggested=new Set(proposals.filter(p=>p.sceneId===sceneId).map(p=>p.regionId));
  return '<option value="">Bez potwierdzenia regionu</option>'+regions.map(r=>'<option value="'+escape(sceneId+':'+r.id)+'">'+escape(r.name)+(suggested.has(r.id)?' (propozycja Aresa)':'')+'</option>').join('');
}
export function outcomesMarkup(journal){
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  if(!entries.length)return help('Brak ocenionych decyzji.');
  const summary=outcomeSummary(journal);
  const rows=Object.entries(summary).map(([kind,c])=>`<tr><th scope="row">${escape(outcomeKinds[kind])}</th><td>${c.success}</td><td>${c.partial}</td><td>${c.failure}</td><td>${c.unknown}</td></tr>`).join('');
  const history=entries.slice(-25).reverse().map(e=>{
    const stats=normalizeDomains(e.stats);
    return `<article class="hc-experience-entry"><strong>${escape(outcomeKinds[e.kind])} · ${escape(outcomeResults[e.result])}</strong><small>${escape(String(e.at??'').slice(0,10))} · ${e.source?(e.source.auto?'Tryb automatyczny':'Plan ręczny')+' · '+Number(e.source.participants)+' NPC':'Wpis MG'} · S ${stats.strategy} T ${stats.technology} A ${stats.adaptation} B ${stats.behaviorism}</small>${e.source?.execution?`<small>${escape(executionLabels[e.source.execution])}${e.source.steps?' · '+e.source.steps+' kroków · przerwane: '+e.source.interruptions:''}</small>`:''}${confirmedRegionChecks(e).length?`<small>Sprawdzenia RPG potwierdzone przez MG: ${confirmedRegionChecks(e).map(r=>escape(r.name)).join(', ')}</small>`:''}${Object.hasOwn(outcomeReasons,e.reason)?`<small>Przyczyna (MG): ${escape(outcomeReasons[e.reason])}</small>`:''}${e.kind==='noise'&&Object.hasOwn(signalVerdicts,e.signal)?`<small>Sygnał RPG (MG): ${escape(signalVerdicts[e.signal])}</small>`:''}${e.note?`<p>${escape(e.note)}</p>`:''}</article>`;
  }).join('');
  return help('Wszystkie wpisy dziennika, także starsze pojedyncze plany.')+`<table class="hc-outcome-table"><thead><tr><th>Decyzja</th><th>Sukces</th><th>Część</th><th>Porażka</th><th>?</th></tr></thead><tbody>${rows}</tbody></table>${help('Historia: ostatnie '+Math.min(entries.length,25)+' z '+entries.length+' wpisów. Starsze pozostają zapisane.')}<div class="hc-experience-list">${history}</div>`;
}

export function patternReviewMarkup(rows=[]){
  if(!rows.length)return help('Brak potwierdzonych obserwacji zachowania. Dodaj je w Rozwoju.');
  const names={single:'Pojedynczy incydent',twice:'Powtórzenie',repeated:'Wielokrotne zaobserwowanie'};
  return help('Liczba odrębnych zdarzeń potwierdzonych przez MG, nie prognoza zachowania. Nie przypisuje cech całej drużynie na podstawie wpisu jednej postaci.')+
    rows.map(r=>`<article class="hc-experience-entry"><strong>${escape(r.scope==='character'?r.subject:patternScopes[r.scope])} · ${escape(patternKinds[r.kind])}</strong><small>${r.count} odrębnych zdarzeń · ${escape(names[r.status])}</small></article>`).join('');
}
export function patternJournalMarkup(journal){
  const entries=Array.isArray(journal?.entries)?journal.entries:[];
  return patternReviewMarkup(patternReview(journal))+
    (entries.length?help('Ostatnie '+Math.min(entries.length,10)+' z '+entries.length+' wpisów; starsze pozostają zapisane.')+
      entries.slice(-10).reverse().map(e=>`<article class="hc-experience-entry"><strong>${escape(e.incident)} · ${escape(patternKinds[e.kind])}</strong><small>${escape(e.scope==='character'?e.subject:patternScopes[e.scope])} · Potwierdzone przez MG</small>${e.note?`<p>${escape(e.note)}</p>`:''}</article>`).join(''):'');
}
export function hypothesisMarkup(rows=[]){
  if(!rows.length)return help('Brak hipotez fabularnych. Potrzeba co najmniej 3 odrębnych, potwierdzonych zdarzeń tego samego rodzaju dla tego samego podmiotu.');
  const reviewNames={accepted:'Przyjęte przez MG (fabularnie)',rejected:'Odrzucone przez MG'};
  return help('Hipoteza nie jest faktem. Jej przyjęcie nie zmienia alarmu, statystyk, ruchu ani relacji. Nowe potwierdzone zdarzenie pozwala ocenić ją ponownie.')+
    rows.map(r=>`<article class="hc-experience-entry"><strong>${escape(r.scope==='character'?r.subject:patternScopes[r.scope])} · ${escape(patternKinds[r.kind])}</strong>
    <small>Podstawa: ${r.count} odrębnych zdarzeń</small><p>${escape(r.hypothesis)} ${escape(r.caveat)}</p>
    ${r.review==='pending'?`<div><button type="button" data-action="hypothesis-accept" data-hypothesis-id="${escape(r.id)}">Przyjmij fabularnie</button><button type="button" data-action="hypothesis-reject" data-hypothesis-id="${escape(r.id)}">Odrzuć</button></div>`:`<small>${escape(reviewNames[r.review])}</small>`}</article>`).join('');
}
export function regionInventoryMarkup(rows=[]){
  if(!rows.length)return help('Brak regionów mapy oznaczonych przez MG lub utworzonych generatorem.');
  const checked=rows.filter(r=>r.status==='checked').length;
  const labels={checked:'Odnotowane sprawdzenie',unconfirmed:'Brak sprawdzenia w bieżącej pamięci',unavailable:'Pamięć obserwacji niedostępna'};
  return help('Regiony na tej scenie: '+rows.length+' · odnotowane sprawdzenia: '+checked+'. Sama geometria nie potwierdza, że pomieszczenie jest puste lub bezpieczne.')+
    '<div style="max-height:230px;overflow:auto"><ul>'+rows.map(r=>'<li><strong>'+escape(r.name)+'</strong> · '+(r.source==='generated'?'Automatyczny':'Ręczny')+' · '+escape(labels[r.status]??labels.unconfirmed)+(r.historicalChecks?' &middot; historyczne sprawdzenia MG: '+Number(r.historicalChecks):'')+'</li>').join('')+'</ul></div>';
}
export function objectiveMarkup(objective){
  if(!objective)return help('Brak zdefiniowanego celu sceny RPG.');
  const header='<strong>'+escape(objective.title)+'</strong>'+help(escape(objectivePurposes[objective.purpose??'narrative'])+' · '+escape(objectiveStates[objective.status])+' · priorytet: '+escape(objectivePriorities[objective.priority]))+
    '<p style="white-space:pre-wrap;overflow-wrap:anywhere">Warunek ukończenia: '+escape(objective.completion)+'</p>';
  const list=objective.regions.length?'<ul>'+objective.regions.map(r=>'<li>'+escape(r.name)+(r.available?'':' (niedostępny)')+'</li>').join('')+'</ul>':help('Bez przypisanych regionów.');
  const monitor=objective.monitor;if(!monitor)return header+list;
  if(monitor.status==='inactive')return header+list+help('Obserwacja tego celu wstrzymana.');
  const message=monitor.status==='contact'?'Wykryto kontakt w regionie celu RPG — decyzja MG.':monitor.status==='unknown'?'Brak pełnej, potwierdzonej wizji regionów celu.':'Brak widocznych kontaktów w regionach celu.';
  return header+'<div class="hc-objective-report '+(monitor.status==='contact'?'hc-objective-contact':'')+'" role="status"><strong>'+escape(message)+'</strong><ul>'+
    monitor.rooms.map(r=>'<li>'+escape(r.name)+' — '+(!r.available?'region niedostępny':r.contacts===null?'brak potwierdzonej wizji':r.contacts.length?r.contacts.map(escape).join(', '):'brak widocznych kontaktów')+'</li>').join('')+'</ul>'+
    help('Brak widocznych kontaktów nie oznacza pustego regionu. Cel nie blokuje ruchu graczy i sam nie zmienia alarmu.')+'</div>';
}
export function objectiveEditorMarkup(sceneName,objective,regions=[]){
  const stored=new Set((objective?.regions??[]).map(r=>r.id));
  const available=new Set(regions.map(r=>r.id));
  const options=[...regions,...(objective?.regions??[]).filter(r=>!available.has(r.id)).map(r=>({...r,name:r.name+' (niedostępny — odznacz)'}))];
  const choices=(labels,selected)=>Object.entries(labels).map(([k,label])=>'<option value="'+k+'" '+(k===selected?'selected':'')+'>'+escape(label)+'</option>').join('');
  return '<section class="cpr-horde"><h3>'+escape(sceneName)+'</h3>'+help('Zapisuje cel RPG tylko dla tej sceny. Typ „Obserwuj i chroń region” zgłasza potwierdzone kontakty. Nie blokuje wejścia ani nie zmienia alarmu.')+
    '<label>Typ celu<select data-objective-purpose>'+choices(objectivePurposes,objective?.purpose??'narrative')+'</select></label>'+help('Dla celu obserwacji i ochrony wybierz region; pusty tytuł i warunek otrzymają domyślną treść.')+
    '<label>Cel<input type="text" data-objective-title maxlength="120" value="'+escape(objective?.title??'')+'"></label>'+
    '<label>Warunek ukończenia<textarea data-objective-completion maxlength="1000" rows="3">'+escape(objective?.completion??'')+'</textarea></label>'+
    '<label>Status<select data-objective-status>'+choices(objectiveStates,objective?.status??'active')+'</select></label>'+
    '<label>Priorytet<select data-objective-priority>'+choices(objectivePriorities,objective?.priority??'normal')+'</select></label>'+
    '<label>Regiony celu (Ctrl + klik)<select data-objective-regions multiple size="5">'+options.map(r=>'<option value="'+escape(r.id)+'" '+(stored.has(r.id)?'selected':'')+'>'+escape(r.name)+'</option>').join('')+'</select></label>'+
    '<button type="button" class="hc-primary" data-objective-save>Zapisz cel sceny</button></section>';
}
export function protectedRoomsMarkup(rooms=[]){
  if(!rooms.length)return help('Brak chronionych pomieszczeń RPG.');
  return '<strong>Chronione pomieszczenia RPG</strong><ul>'+rooms.map(r=>'<li>'+escape(r.name)+' — '+(!r.available?'region niedostępny':r.contacts===null?'brak potwierdzonej wizji':r.contacts.length?'widoczne kontakty: '+r.contacts.map(escape).join(', '):'brak widocznych kontaktów')+'</li>').join('')+'</ul>'+help('Brak widocznych kontaktów nie oznacza pustego pomieszczenia. Reakcję NPC określa MG.');
}
export function protectedRoomsEditorMarkup(sceneName,stored=[],regions=[]){
  const selected=new Set(stored.map(r=>r.id)),available=new Set(regions.map(r=>r.id));
  const options=[...regions,...stored.filter(r=>!available.has(r.id)).map(r=>({...r,name:r.name+' (niedostępny - odznacz)'}))];
  return '<section class="cpr-horde"><h3>'+escape(sceneName)+'</h3>'+help('Wybierz pomieszczenia, których wejście przez obce postacie ma być ograniczone fabularnie. To oznaczenie RPG i informacja o widocznych kontaktach, nie blokada ruchu ani automatyczna reakcja.')+
    '<label>Chronione regiony (Ctrl + klik)<select data-protected-regions multiple size="8">'+options.map(r=>'<option value="'+escape(r.id)+'" '+(selected.has(r.id)?'selected':'')+'>'+escape(r.name)+'</option>').join('')+'</select></label>'+
    '<button type="button" class="hc-primary" data-protected-save>Zapisz chronione pomieszczenia</button></section>';
}
export function patrolJournalMarkup(journal,testMode=false){
  const members=Object.values(journal?.members??{});
  return help((testMode?'Dziennik testowy. ':'Dziennik kampanii. ')+'Trzy ukończone odcinki na NPC. Każda unikalna kratka +1; każdy odrębny widoczny kontakt +10. W trybie automatycznym Ares porównuje rzeczywiście obejrzane pola tego samego regionu RPG i testuje inne punkty dojścia. NPC mogą użyć sprawdzonego punktu innego NPC, ale mierzą własny wynik od zera. Warunki obserwacji mogą się różnić. Wynik nie zmienia alarmu ani zasad walki.')+
    (!members.length?help('Brak zarejestrowanych przebiegów. Rozpocznij patrol RPG.'):members.map(m=>'<details class="hc-npc-suggest"><summary>'+escape(m.name)+' — '+(m.completed?.length??0)+'/3 ukończone</summary>'+
      (m.active?help('W toku: '+m.active.targetName+'; kratki '+m.active.cells.length+'; kontakty '+m.active.contacts.length+(m.active.trial?'; próba punktu RPG: '+m.active.trial.end.x+', '+m.active.trial.end.y+(m.active.trial.borrowedFrom?' (wspólna pamięć: '+m.active.trial.borrowedFrom+')':''):'')):'')+
      Object.values(m.trials??{}).slice(-8).reverse().map(t=>{
        const c=t.last;if(!c)return '';
        const label=c.kind==='baseline'?'Pomiar odniesienia':c.kind==='repeat'?'Powtórzenie':'Nowy wariant';
        return help(t.name+' · '+label+': '+c.coverage+' pól regionu'+(c.previous===null?'':' (poprzedni najlepszy '+c.previous+'; '+(c.delta>0?'+':'')+c.delta+')')+'; najlepszy zapis: '+t.best.coverage+(c.borrowedFrom?' · punkt z pamięci: '+c.borrowedFrom+' (własny pomiar)':''))+(t.improvement?help('Ostatnia poprawa do oceny MG: '+t.improvement.previous+' → '+t.improvement.coverage+' pól (+ '+t.improvement.delta+'); punkt '+t.improvement.x+', '+t.improvement.y):'');
      }).join('')+
      (m.completed??[]).map((r,i)=>'<details><summary>Przebieg '+(i+1)+' · '+escape(r.targetName)+' · '+escape(r.pointsAwarded)+' pkt'+(r.incomplete?' (niepełny pomiar)':'')+'</summary>'+
        '<small>Kratki: '+escape(r.visibleTiles)+'; kontakty: '+escape(r.contactCount)+'</small><ol>'+
        r.points.map(p=>'<li>'+escape(p.x)+', '+escape(p.y)+' · obrót '+escape(p.rotation)+'° · '+escape(p.region??'poza regionem')+' · widoczne '+escape(p.visible??'brak danych')+'</li>').join('')+'</ol></details>').join('')+'</details>').join(''));
}
export function npcProfileMarkup(profile){
  if(!profile?.roles?.length)return '';
  return '<details class="hc-npc-suggest"><summary>Profil predyspozycji RPG</summary>'+
    help('Cztery niezależne, orientacyjne oceny 0–100; brak danych nie jest zerem. Nie zmieniają zadań, kart ani zasad gry.')+
    profile.roles.map(r=>'<div><strong>'+escape(r.label)+': '+escape(r.score===null?'brak danych':r.score+'/100')+'</strong><br><small>'+escape(r.evidence)+'</small></div>').join('')+'</details>';
}
export function npcTaskRosterMarkup(roster=[],showActions=false){
  if(!roster.length)return help('Brak dostępnych NPC hordy.');
  return '<ul class="hc-npc-task-list">'+roster.map(r=>'<li><strong>'+escape(r.name)+'</strong><span>'+escape(r.label)+(r.region?' — '+escape(r.region)+(r.regionAvailable?'':' (niedostępny)'):'')+(r.destination?' — '+escape(r.destination):'')+'</span><small>'+escape(r.reason)+(r.goal?' · Cel: '+escape(r.goal):'')+'</small>'+
      (r.suggestion?'<small class="hc-npc-suggest"><strong>MOVE '+escape(r.suggestion.stats.move??'—')+' · HP '+escape(r.suggestion.stats.hp??'—')+(r.suggestion.stats.maxHp!==null?'/'+escape(r.suggestion.stats.maxHp):'')+'</strong><br>Propozycja Aresa: '+escape(r.suggestion.label)+'<br>'+escape(r.suggestion.reason)+'</small>':'')+
      npcProfileMarkup(r.profile)+
      (showActions&&r.suggestion?.kind?'<button type="button" class="hc-subtle hc-npc-suggestion-button" data-npc-suggestion="'+escape(r.id)+'" data-npc-suggestion-kind="'+escape(r.suggestion.kind)+'">Wybierz propozycję</button>':'')+'</li>').join('')+'</ul>';
}
export function npcTaskEditorMarkup(sceneName,roster=[],regions=[],selected=[]){
  const selection=new Set(selected);
  return '<section class="cpr-horde"><h3>'+escape(sceneName)+'</h3>'+npcTaskRosterMarkup(roster,true)+
    help('Wybierz NPC. Obserwacja w miejscu, oczekiwanie i rozmowa wstrzymują automatyczny ruch wybranych tokenów, zachowując trasę. Region to odniesienie do celu RPG, nie rozkaz przemieszczenia się. Propozycje wynikają z MOVE i aktualnego HP kart postaci; wymagają zatwierdzenia MG.')+
    '<label>NPC (Ctrl + klik)<select data-npc-task-members multiple size="6">'+roster.map(r=>'<option value="'+escape(r.id)+'" '+(selection.has(r.id)?'selected':'')+'>'+escape(r.name)+'</option>').join('')+'</select></label>'+
    '<label>Zadanie<select data-npc-task-kind>'+Object.entries(npcTaskKinds).map(([id,label])=>'<option value="'+id+'">'+escape(label)+'</option>').join('')+'</select></label>'+
    '<label>Region obserwacji (opcjonalny)<select data-npc-task-region disabled><option value="">Bez wskazanego regionu</option>'+regions.map(r=>'<option value="'+escape(r.id)+'">'+escape(r.name)+'</option>').join('')+'</select></label>'+
    '<button type="button" class="hc-primary" data-npc-task-save '+(!roster.length?'disabled':'')+'>Zapisz przydział</button></section>';
}
export function rollQueueMarkup(sceneName,roster=[],supported=false){
  return '<section class="cpr-horde"><h3>'+escape(sceneName)+'</h3>'+help('Wybierz po jednym zwykłym rzucie RPG dla wybranych NPC. To kolejka natywnych dialogów CPR, nie automatyczna walka. Każdy dialog zatwierdza MG. System może zużyć amunicję; obrażenia rozliczasz sam. Nie wybiera celów ani nie zmienia inicjatywy.')+
    (supported?'':help('Adapter wymaga Cyberpunk RED Core 0.92.4.'))+
    (roster.length?'<div class="hc-experience-list">'+roster.map(r=>'<label>'+escape(r.name)+'<select data-roll-queue-choice="'+escape(r.id)+'" '+(!r.items.length||!supported?'disabled':'')+'><option value="">Pomiń NPC</option>'+r.items.map(i=>'<option value="'+escape(i.id)+'">'+escape(i.name)+'</option>').join('')+'</select></label>').join('')+'</div>':help('Brak dostępnych NPC hordy.'))+
    '<button type="button" class="hc-primary" data-roll-queue-execute '+(!supported||!roster.some(r=>r.items.length)?'disabled':'')+'>Otwórz wybrane dialogi CPR</button><div data-roll-queue-result aria-live="polite"></div></section>';
}
export function knowledgeMarkup(value){
  const {observation:o,memory:m,inference:i,judgment:j,decision:d,experiences=[],outcomeReasons:reasonReview=[],signalReview:signalSummary=null,sceneExperiences=[],lessons=[],lessonHistory=[],outcomeTest=false,legacyOutcomes=0,patterns=[],hypotheses=[],regions=[],initialKnowledge='',sceneObjective=null,protectedRooms=[]}=value;
  const reasons={disabled:'Wspólny wzrok wyłączony. Lista celów MG nie jest wiedzą Aresa.',error:'Błąd obserwacji. Nie można potwierdzić bieżącego obrazu.',noObservers:'Brak aktywnych obserwatorów. Bieżące położenie graczy jest nieznane.'};
  const sourceNames={local:'Lokalna reakcja Aresa',network:'Stan wspólnej sieci',override:'Alarm wymuszony przez MG',manual:'Profil ręczny MG',unavailable:'Brak danych do automatycznej reakcji'};
  const alertNames=['Brak danych','Spokój','Podejrzenie','Poszukiwanie','Eliminacja'];
  const relations={unknown:'Brak potwierdzonych obserwacji',caution:'Zalecana ostrożność',hostile:'Rekomendowana wrogość',peaceful:'Możliwy pokojowy kontakt'};
  const modeName={...outcomeKinds,auto:'Tryb automatyczny'};
  const card=(kind,title,body)=>`<article class="hc-knowledge-card ${kind}"><h4>${title}</h4>${body}</article>`;
  const live=o.available?help('Aktywni obserwatorzy: '+o.observers+' · potwierdzone kontakty: '+o.contacts.length)+(o.contacts.length?`<ul>${o.contacts.map(t=>`<li>${escape(t.name)}</li>`).join('')}</ul>`:help('Brak aktualnie wykrytych kontaktów. To nie dowód, że nikogo nie ma.')):help(reasons[o.reason]??'Bieżące obserwacje niedostępne.');
  const saved=m.enabled?help('Krok pamięci: '+m.tick)+(m.contacts.length?`<ul>${m.contacts.map(t=>`<li>${escape(t.name)} · obserwacja sprzed ${t.age} kroków${t.checked?' · punkt sprawdzony':''}</li>`).join('')}</ul>`:help('Brak niewidocznych zapamiętanych kontaktów.'))+help(m.signal?'Sygnał MG: aktywny; pozostało '+m.signalRemaining+' kroków. Nie stanowi potwierdzenia obecności gracza.':'Brak aktywnego sygnału MG.'):help('Zbieranie pamięci jest wyłączone.');
  const inference=i.expected===null?help('MG nie wpisał jawnego założenia liczebności drużyny. Nie przyjmujemy liczby ukrytych tokenów jako faktu.'):help('Założenie MG: '+i.expected+' osób. '+(i.unconfirmed===null?'Brakuje wiarygodnej bieżącej obserwacji.':'Znane kontakty: '+i.known+'. Niepotwierdzone względem założenia: '+i.unconfirmed+'. Nie znamy ich aktualnego położenia.'));
  const judgment=help('Wrogość na scenie: '+(j.hostile?'zatwierdzona przez MG':'niezatwierdzona')+'.')+help('Ocena relacji: '+(j.entries?j.score+'/10 · '+(relations[j.recommendation]??'Brak oceny')+' · zdarzenia: '+j.entries:'brak danych')+(j.dismissed?' (odrzucona przez MG)':''))+help('Oceny MG: '+j.outcomes.total+' · sukcesy: '+j.outcomes.success+' · częściowe: '+j.outcomes.partial+' · porażki: '+j.outcomes.failure+' · nierozstrzygnięte: '+j.outcomes.unknown+'.');
  const decision=`<strong>${escape(modeName[d.mode]??(d.mode?'Inny profil':'Oczekiwanie'))}</strong>`+help(escape(sourceNames[d.source]??'Brak źródła'))+help(escape(d.reason))+help('Alarm: '+escape(alertNames[d.effective]??alertNames[0])+(d.effective?' · lokalny '+d.local+' · sieć '+d.network:'')+(d.override!==null?' · wymuszenie MG '+d.override:''));
  const descriptions={unresolved:'Brak rozstrzygniętych ocen',insufficient:'Za mało rozstrzygniętych ocen (minimum 3 do opisu większości)',success:'Większość wpisów: powodzenie',partial:'Większość wpisów: częściowe powodzenie',failure:'Większość wpisów: niepowodzenie',mixed:'Wyniki mieszane, bez większości'};
  const review=help('Zamknięte zadania oraz ręczne oceny MG z sesji RPG. Nie są prognozą; różne sytuacje nie muszą być porównywalne. Nie zmienia decyzji ani statystyk.')+
    (legacyOutcomes?help('Starsze oceny pojedynczych planów: '+legacyOutcomes+'. Pozostają w dzienniku, ale nie są liczone jako wyniki zadań.'):'' )+
    (experiences.length?experiences.map(r=>`<article class="hc-experience-entry"><strong>${escape(outcomeKinds[r.kind])}</strong><small>Oceny rozstrzygnięte: ${r.resolved} z ${r.total} • sukcesy: ${r.success} • częściowe: ${r.partial} • porażki: ${r.failure} • nierozstrzygnięte: ${r.unknown}</small><p>${escape(descriptions[r.observation])}${r.resolved>=3?' • pełne powodzenie: '+r.rate+'% rozstrzygniętych ocen.':'.'}</p></article>`).join(''):help('Brak doświadczeń. Dodaj rzeczywiste oceny MG w zakładce Rozwój.'));
  const sceneReview=help('Każde zadanie liczone raz. Starsze wpisy bez pełnych danych i zadania wieloscenowe pozostają oddzielnie.')+
    (sceneExperiences.length?sceneExperiences.map(g=>'<article class="hc-experience-entry"><strong>'+escape(g.name)+'</strong><small>Oceny: '+Number(g.total)+'</small><ul>'+g.review.map(r=>'<li>'+escape(outcomeKinds[r.kind])+': '+r.success+' sukces, '+r.partial+' częściowe, '+r.failure+' porażka, '+r.unknown+' nierozstrzygnięte. '+escape(descriptions[r.observation])+'</li>').join('')+'</ul></article>').join(''):help('Brak ocen zadań.'));
  const reasonList=g=>g?.counts?.length?'<ul>'+g.counts.map(r=>'<li>'+escape(outcomeReasons[r.reason])+' – '+escape(outcomeResults[r.result])+': '+Number(r.count)+'</li>').join('')+'</ul>'+help('Bez określonej przyczyny: '+g.unlabeled+' z '+g.total):help('Brak określonych przyczyn w ocenach MG.');
  const reasonSummary=help('Przyczyny wskazane przez MG, nie automatyczne przypisanie winy. Dane opisują przeszłość, nie przewidują wyników.')+(reasonReview.length?reasonReview.map(g=>'<article class="hc-experience-entry"><strong>'+escape(outcomeKinds[g.kind])+'</strong>'+reasonList(g)+'</article>').join(''):help('Brak ocen.'));
  const signalCard=help('Wyłącznie oceny zakończonych zadań RPG zatwierdzone przez MG. Brak kontaktu nie jest fałszywym alarmem; dane nie zmieniają zachowania.')+(signalSummary?.total?help('Rzeczywiste zdarzenia: '+signalSummary.real+' • fałszywe alarmy: '+signalSummary.falseAlarm+' • nierozstrzygnięte: '+signalSummary.unknown+' • nieocenione: '+signalSummary.unlabeled+' • razem: '+signalSummary.total):help('Brak zakończonych i ocenionych zadań sprawdzenia dywersji.'));
  const lessonEvidence=l=>'<small>'+escape(l.scene)+' • '+escape(outcomeKinds[l.kind])+'</small><p>'+escape(descriptions[l.report.observation])+'. Próba: '+l.report.resolved+' ocen. Nie przewidujemy przyszłych wyników.</p>'+reasonList(l.reasonReview)+'<details><summary>Oceny źródłowe ('+l.evidence.length+')</summary><ul>'+l.evidence.map(e=>'<li>#'+Number(e.number)+' • '+escape(outcomeResults[e.result])+(Object.hasOwn(outcomeReasons,e.reason)?' • '+escape(outcomeReasons[e.reason]):'')+(Object.hasOwn(signalVerdicts,e.signal)?' • '+escape(signalVerdicts[e.signal]):'')+' • '+escape(e.at.slice(0,16).replace('T',' '))+'</li>').join('')+'</ul></details>';
  const initial=help('Profil fabularny ustalony przez MG. Nie jest wynikiem ocen z bieżącej kampanii ani regułą planera.')+(initialKnowledge?'<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+escape(initialKnowledge)+'</p>':help('Nie zapisano wiedzy początkowej. Uzupełnij ją w Rozwoju.'));
  const lessonReview=help((outcomeTest?'TRYB TESTOWY — oddzielna historia ocen. ':'')+'Wnioski wyłącznie opisowe z co najmniej 3 rozstrzygniętych zadań tego rodzaju na jednej scenie. Zatwierdzenie nie zmienia działania postaci.')+
    (lessons.filter(l=>l.status==='pending').map(l=>'<article class="hc-experience-entry">'+lessonEvidence(l)+'<button type="button" data-action="lesson-accept" data-lesson-id="'+escape(l.id)+'">Zatwierdź wniosek</button><button type="button" data-action="lesson-reject" data-lesson-id="'+escape(l.id)+'">Odrzuć wniosek</button></article>').join('')||help('Brak nowych wniosków do oceny.'))+
    (lessonHistory.length?'<h5>Historia ostatnich ocen wniosków</h5>'+lessonHistory.slice().reverse().map(l=>'<article class="hc-experience-entry"><strong>'+ (l.status==='accepted'?'Zatwierdzony':'Odrzucony')+'</strong>'+lessonEvidence(l)+'</article>').join(''):'');
  return `<div class="hc-knowledge-grid">${card('fact','Wiedza początkowa MG',initial)}${card('fact','Cel sceny RPG (MG)',objectiveMarkup(sceneObjective))}${card('fact','Chronione pomieszczenia RPG',protectedRoomsMarkup(protectedRooms))}${card('decision','Bieżąca decyzja',decision)}${card('fact','Potwierdzone obserwacje',live)}${card('memory','Ostatnio zapamiętane',saved)}${card('fact','Mapa sceny · regiony',regionInventoryMarkup(regions))}${card('inference','Założenia i brakujące informacje',inference)}${card('judgment','Ocena Mistrza Gry',judgment)}${card('memory','Analiza doświadczeń',review)}${card('memory','Przyczyny wyników (MG)',reasonSummary)}${card('fact','Oceny sygnałów RPG (MG)',signalCard)}${card('memory','Wyniki według scen',sceneReview)}${card('memory','Wnioski z ocen zadań',lessonReview)}${card('fact','Wzorce obserwacji RPG',patternReviewMarkup(patterns))}${card('inference','Hipotezy fabularne Aresa',hypothesisMarkup(hypotheses))}</div>`;
}

export function proposalMarkup(journal){
  const rows=pendingProposals(journal);
  return help('Do potwierdzenia: '+rows.length+' / '+proposalLimit+'. Same zmiany widoczności, nie zamiary postaci.')+
    (journal?.proposalOverflow?help('Kolejka była pełna. Niezapisane propozycje: '+Number(journal.proposalOverflow)+'.'): '')+
    (rows.length?rows.map(p=>`<article class="hc-experience-entry"><strong>${escape(patternKinds[p.kind])} · ${escape(p.subject)}</strong><small>Propozycja #${escape(p.id)} · ${escape(p.at)}</small><button type="button" class="hc-primary" data-action="proposal-accept" data-proposal-id="${escape(p.id)}">Potwierdź</button> <button type="button" data-action="proposal-reject" data-proposal-id="${escape(p.id)}">Odrzuć</button></article>`).join(''):help('Brak propozycji do oceny.'));
}
