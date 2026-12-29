/*
 * TimeTree Agenda Card — a responsive, theme-aware agenda for Home Assistant.
 *
 * Shipped by the TimeTree integration, but works with ANY calendar.* entity:
 * it reads events through Home Assistant's own REST calendar API. TimeTree
 * calendars additionally expose colour labels, which the card can show,
 * filter by (config) and toggle (chip bar on the card).
 *
 * No build step, no framework: a single vanilla Web Component plus a visual
 * editor based on <ha-form>, so the card can be configured without YAML.
 */

const CARD_VERSION = "1.9.0";
const CARD_TAG = "timetree-card";
const EDITOR_TAG = "timetree-card-editor";
const REFRESH_MS = 15 * 60 * 1000;

const PALETTE = ["#2ecc84", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];

const STRINGS = {
  de: {
    today: "Heute", tomorrow: "Morgen", yesterday: "Gestern", allDay: "Ganztägig",
    noEvents: "Keine Termine", loading: "Lade Termine …", error: "Kalender nicht erreichbar",
    missing: "Keine Kalender-Entität konfiguriert", now: "Jetzt", until: "bis",
    more: (n) => `+ ${n} weitere`, title: "Familienkalender", close: "Schließen",
    when: "Wann", where: "Wo", label: "Label", calendar: "Kalender", notes: "Notizen",
    allLabels: "Alle", noLabel: "Ohne Label", days: (n) => `${n} Tage`, day: "1 Tag",
    hours: (h) => `${h} Std.`, minutes: (m) => `${m} Min.`, running: "läuft gerade",
    viewAgenda: "Agenda", viewToday: "Heute & Morgen", viewWeek: "Woche", viewMonth: "Monat", free: "Keine Termine",
    viewAgendaShort: "Agenda", viewTodayShort: "2 Tage", viewWeekShort: "Woche", viewMonthShort: "Monat",
    prev: "Vorheriger Monat", next: "Nächster Monat", goToday: "Heute",
    prevWeek: "Vorherige Woche", nextWeek: "Nächste Woche",
    comments: "Kommentare", commentsLoading: "Lade Kommentare …", commentsError: "Kommentare nicht verfügbar",
    refresh: "Jetzt bei TimeTree aktualisieren", justNow: "gerade eben", syncedTitle: (t) => `Zuletzt synchronisiert: ${t}`,
    photos: (n) => (n === 1 ? "1 Foto" : `${n} Fotos`), photosHint: "in der TimeTree-App ansehen", media: "Fotos",
    people: "Wer", add: "Neuer Termin", addOn: (d) => `Neuer Termin am ${d}`, edit: "Bearbeiten", editTitle: "Termin bearbeiten",
    remove: "Löschen", removeSure: "Wirklich löschen?", removeHint: "Der Termin verschwindet für alle Mitglieder des Kalenders.",
    save: "Speichern", saving: "Speichere …", cancel: "Abbrechen", fTitle: "Titel", fTitleHint: "z. B. Fußball morgen 17:30", from: "Von", to: "Bis",
    fPlace: "Ort", fNote: "Notiz", more2: "Erinnerung, Ort und Notiz", reminders: "Erinnerung", atStart: "Zum Beginn", before: (x) => `${x} vorher`, sameDay: (x) => `Am Tag, ${x}`, dayBefore: (x) => `Am Vortag, ${x}`, weeks: (n) => (n === 1 ? "1 Woche" : `${n} Wochen`),
    moved: (x) => `Verschoben auf ${x}`, undo: "Rückgängig", write: "Kommentar schreiben …", send: "Senden", memos: "Memos", noMemos: "Keine Memos",
    nyLeft: (x, y) => `Noch ${x} bis ${y}`, nyHappy: (y) => `Frohes neues Jahr ${y}!`, nyTap: "Feuerwerk!", take: (x) => `${x} übernehmen`, needTitle: "Bitte einen Titel eingeben.",
    badTimes: "Das Ende liegt vor dem Beginn.", failed: "Das hat nicht geklappt.", saved: "Termin gespeichert", removed: "Termin gelöscht",
    unsure: "Verbindung verloren: Es ist unklar, ob gespeichert wurde. Bitte im Kalender nachsehen.", look: "Im Kalender nachsehen",
    series: "Serientermin – ändern geht nur in der TimeTree-App", everyone: "Alle", allCalendars: "Alle Kalender", onlyCalendar: (n) => `Nur Termine aus ${n}`, onlyPerson: (n) => `Nur Termine mit ${n}`,
  },
  en: {
    today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", allDay: "All day",
    noEvents: "No upcoming events", loading: "Loading events …", error: "Calendar unavailable",
    missing: "No calendar entity configured", now: "Now", until: "until",
    more: (n) => `+ ${n} more`, title: "Family calendar", close: "Close",
    when: "When", where: "Where", label: "Label", calendar: "Calendar", notes: "Notes",
    allLabels: "All", noLabel: "No label", days: (n) => `${n} days`, day: "1 day",
    hours: (h) => `${h} h`, minutes: (m) => `${m} min`, running: "in progress",
    viewAgenda: "Agenda", viewToday: "Today & tomorrow", viewWeek: "Week", viewMonth: "Month", free: "No events",
    viewAgendaShort: "Agenda", viewTodayShort: "2 days", viewWeekShort: "Week", viewMonthShort: "Month",
    prev: "Previous month", next: "Next month", goToday: "Today",
    prevWeek: "Previous week", nextWeek: "Next week",
    comments: "Comments", commentsLoading: "Loading comments …", commentsError: "Comments unavailable",
    refresh: "Refresh from TimeTree now", justNow: "just now", syncedTitle: (t) => `Last synced: ${t}`,
    photos: (n) => (n === 1 ? "1 photo" : `${n} photos`), photosHint: "view them in the TimeTree app", media: "Photos",
    people: "Who", add: "New event", addOn: (d) => `New event on ${d}`, edit: "Edit", editTitle: "Edit event",
    remove: "Delete", removeSure: "Really delete?", removeHint: "The event disappears for all members of the calendar.",
    save: "Save", saving: "Saving …", cancel: "Cancel", fTitle: "Title", fTitleHint: "e.g. Football tomorrow 17:30", from: "From", to: "To",
    fPlace: "Location", fNote: "Note", more2: "Reminder, location and note", reminders: "Reminder", atStart: "At the start", before: (x) => `${x} before`, sameDay: (x) => `Same day, ${x}`, dayBefore: (x) => `Day before, ${x}`, weeks: (n) => (n === 1 ? "1 week" : `${n} weeks`),
    moved: (x) => `Moved to ${x}`, undo: "Undo", write: "Write a comment …", send: "Send", memos: "Memos", noMemos: "No memos",
    nyLeft: (x, y) => `${x} until ${y}`, nyHappy: (y) => `Happy New Year ${y}!`, nyTap: "Fireworks!", take: (x) => `Use ${x}`, needTitle: "Please enter a title.",
    badTimes: "The end is before the start.", failed: "That did not work.", saved: "Event saved", removed: "Event deleted",
    unsure: "Connection lost: it is unclear whether this was saved. Please check the calendar.", look: "Check the calendar",
    series: "Recurring event – can only be changed in the TimeTree app", everyone: "Everyone", allCalendars: "All calendars", onlyCalendar: (n) => `Only events from ${n}`, onlyPerson: (n) => `Only events with ${n}`,
  },
};

const DEFAULTS = {
  title: "",
  icon: "",
  entities: [],
  days: 7,
  max_events: 30,
  show_all_day: true,
  show_location: true,
  show_description: false,
  show_label: true,
  show_header: true,
  show_icon: true,
  compact: false,
  relative_days: true,
  layout: "auto",        // auto | list | columns
  accent_color: "",
  empty_text: "",
  colors: [],
  labels: [],            // config filter: only these label ids (strings/numbers); empty = all
  label_filter: false,   // interactive chip bar on the card
  tap_action: "dialog",  // dialog | more-info | none
  view: "agenda",        // agenda | today | week | month
  tabs: false,           // tab bar to switch views on the card (choice remembered per device)
  show_comments: true,   // TimeTree comments in the detail dialog
  show_add: true,        // create and edit events on the card (if the calendar allows it)
  calendar_filter: false, // chips to show one calendar only (cards with several calendars)
  person_filter: false,  // chips to show one person's events only (TimeTree calendars)
  weather_entity: "",    // weather.* entity: daily forecast next to the dates
  auto_return: 0,        // minutes without a touch until the card returns to the current week/month (0 = never)
  new_year: true,        // countdown on 31 December, fireworks at midnight
  show_memos: false,     // TimeTree memos below the calendar
  show_sync: true,       // "updated 3 min ago" + refresh button (TimeTree calendars)
};
const VIEWS = ["agenda", "today", "week", "month"];
// Home Assistant's "first day of the week" profile setting → 1 = Monday … 7 = Sunday
const WEEKDAYS = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };

const STYLE = `
  :host { display: block; }
  ha-card {
    display: block; /* required: only block-level boxes can be size containers */
    position: relative;
    isolation: isolate; /* nothing in here may cover Home Assistant's header */
    container-type: inline-size;
    container-name: card;
    overflow: hidden;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--primary-text-color);
    --tt-accent: var(--timetree-accent, var(--primary-color, #2ecc84));
    --tt-muted: var(--secondary-text-color);
    --tt-divider: var(--divider-color, rgba(127,127,127,.25));
    --tt-pad: 16px; --tt-row-pad: 10px; --tt-time-w: 92px;
    --tt-font: var(--ha-card-font-size, 15px);
  }
  ha-card.compact { --tt-pad: 12px; --tt-row-pad: 6px; --tt-time-w: 76px; --tt-font: 14px; }

  .header { display: flex; align-items: center; gap: 12px; padding: var(--tt-pad) var(--tt-pad) 6px; }
  .header .icon { width: 36px; height: 36px; border-radius: 50%; flex: none; display: grid; place-items: center;
    background: color-mix(in srgb, var(--tt-accent) 18%, transparent); color: var(--tt-accent); }
  .header .icon img { width: 22px; height: 22px; display: block; }
  .header .icon ha-icon { --mdc-icon-size: 22px; }
  .header .title { font-size: 1.05em; font-weight: 600; line-height: 1.2; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .header .spacer { flex: 1; }
  .header .count { font-size: .8em; color: var(--tt-muted); flex: none; }
  .header .sync { display: inline-flex; align-items: center; gap: 2px; flex: none; color: var(--tt-muted); font-size: .75em; white-space: nowrap; }
  .header .sync button { border: none; background: transparent; color: inherit; cursor: pointer; padding: 4px; margin: 0; border-radius: 50%;
    display: grid; place-items: center; width: 30px; height: 30px; }
  .header .sync button:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
  .header .sync button:disabled { cursor: default; }
  .header .sync ha-icon { --mdc-icon-size: 18px; }
  .header .sync.spin ha-icon { animation: spin 900ms linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @container card (max-width: 360px) { .header .sync .ago { display: none; } }

  .chips { display: flex; gap: 6px; flex-wrap: wrap; padding: 4px var(--tt-pad) 6px; }
  .chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: .8em;
    border: 1px solid var(--tt-divider); background: transparent; color: var(--primary-text-color); cursor: pointer; user-select: none;
    transition: opacity 120ms ease, background 120ms ease; }
  .chip .sw { width: 9px; height: 9px; border-radius: 50%; background: var(--c); flex: none; }
  .chip.on { background: color-mix(in srgb, var(--c) 16%, transparent); border-color: color-mix(in srgb, var(--c) 55%, transparent); }
  .chip.off { opacity: .45; text-decoration: line-through; }
  .chip.all { --c: var(--tt-accent); }

  .body { padding: 0 var(--tt-pad) var(--tt-pad); }
  .state { padding: 14px 0 6px; color: var(--tt-muted); font-size: .95em; display: flex; align-items: center; gap: 10px; }
  .state.error { color: var(--error-color, #db4437); }

  .days { display: grid; grid-template-columns: 1fr; gap: 8px; }
  .day { min-width: 0; }
  .day-head { display: flex; align-items: baseline; gap: 8px; padding: 10px 0 4px; border-bottom: 1px solid var(--tt-divider);
    font-size: .82em; text-transform: uppercase; letter-spacing: .04em; color: var(--tt-muted); }
  .day-head .rel { font-weight: 700; color: var(--primary-text-color); text-transform: none; letter-spacing: 0; font-size: 1.05em; }
  .day.today .day-head { border-bottom-color: var(--tt-accent); }
  .day.today .day-head .rel { color: var(--tt-accent); }

  .event { display: grid; grid-template-columns: var(--tt-time-w) 10px 1fr; column-gap: 10px; align-items: start;
    padding: var(--tt-row-pad) 0; border-bottom: 1px solid var(--tt-divider); border-radius: 8px;
    transition: background 120ms ease; font-size: var(--tt-font); }
  .event.tappable { cursor: pointer; }
  .event:last-child { border-bottom: none; }
  .event.tappable:hover { background: color-mix(in srgb, var(--tt-accent) 6%, transparent); }
  .event.running { background: color-mix(in srgb, var(--tt-accent) 10%, transparent); }
  .event.running .time { color: var(--tt-accent); font-weight: 700; }
  .time { font-variant-numeric: tabular-nums; color: var(--tt-muted); font-size: .92em; line-height: 1.35; white-space: nowrap; }
  .time .end { display: block; font-size: .85em; opacity: .8; }
  .dot { width: 10px; height: 10px; border-radius: 50%; margin-top: 6px; background: var(--dot, var(--tt-accent)); }
  .main { min-width: 0; }
  .summary { font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .meta { color: var(--tt-muted); font-size: .88em; margin-top: 2px; display: flex; gap: 6px; align-items: center; min-width: 0; }
  .meta ha-icon { --mdc-icon-size: 14px; flex: none; }
  .meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag { display: inline-flex; align-items: center; gap: 5px; font-size: .78em; padding: 1px 8px; border-radius: 999px; margin-top: 3px;
    background: color-mix(in srgb, var(--c) 16%, transparent); color: var(--primary-text-color); }
  .tag .sw { width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
  .desc { color: var(--tt-muted); font-size: .86em; margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-line; }
  .more { color: var(--tt-muted); font-size: .85em; padding-top: 8px; }

  @container card (min-width: 640px) {
    ha-card.layout-auto .days { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px 20px; }
    ha-card.layout-auto .day-head { padding-top: 6px; }
  }
  ha-card.layout-columns .days { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px 20px; }
  @container card (max-width: 360px) { ha-card { --tt-time-w: 70px; --tt-pad: 12px; } .time { font-size: .85em; } }

  /* ---- tabs ---- */
  .tabs { display: flex; gap: 4px; margin: 2px var(--tt-pad) 6px; padding: 3px; border-radius: 999px;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
  .tab { flex: 1; border: none; background: transparent; color: var(--tt-muted); font: inherit; font-size: .85em; font-weight: 600;
    padding: 6px 10px; border-radius: 999px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @container card (max-width: 560px) { .tab { padding: 6px 4px; font-size: .78em; } .tab .long { display: none; } }
  @container card (min-width: 561px) { .tab .short { display: none; } }
  .tab.on { background: var(--ha-card-background, var(--card-background-color, #fff)); color: var(--tt-accent);
    box-shadow: 0 1px 3px rgba(0,0,0,.15); }

  /* ---- today & tomorrow ---- */
  .tt2 { display: grid; grid-template-columns: 1fr; gap: 8px 20px; }
  @container card (min-width: 560px) { .tt2 { grid-template-columns: 1fr 1fr; } }
  .event.past { opacity: .5; }
  .free { color: var(--tt-muted); font-size: .9em; padding: 10px 0; }

  /* ---- week ---- */
  .week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); row-gap: 3px;
    border: 1px solid var(--tt-divider); border-radius: 10px; overflow: hidden; }
  .week .col { grid-row: 1 / -1; border-left: 1px solid var(--tt-divider); }
  .week .col.first { border-left: none; }
  .week .col.today { background: color-mix(in srgb, var(--tt-accent) 7%, transparent); }
  .week .dh { grid-row: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 0 5px; }
  .week .dh .w { font-size: .72em; text-transform: uppercase; letter-spacing: .04em; color: var(--tt-muted); }
  .week .dh .n { font-size: 1.05em; font-weight: 600; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; }
  .week .dh.today .w { color: var(--tt-accent); font-weight: 700; }
  .week .dh.today .n { background: var(--tt-accent); color: var(--text-primary-color, #fff); }
  .wbar { min-width: 0; margin: 0 3px; padding: 3px 6px; border-radius: 6px; font-size: .82em; line-height: 1.3; align-self: start;
    background: color-mix(in srgb, var(--c) 20%, transparent); border-left: 4px solid var(--c); }
  .wbar.solid { background: var(--c); color: var(--ct); border-left: none; font-weight: 600; }
  .wbar.from { margin-left: 0; border-top-left-radius: 0; border-bottom-left-radius: 0; }
  .wbar.to { margin-right: 0; border-top-right-radius: 0; border-bottom-right-radius: 0; }
  .wbar.past { opacity: .55; }
  .wbar.tappable { cursor: pointer; }
  .wbar.tappable:hover { filter: brightness(.95); }
  .wbar:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 1px; }
  .wbar .wt { display: block; font-size: .88em; color: var(--tt-muted); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; }
  .wbar .ws { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .week .fill { grid-row: -2; min-height: 40px; }
  @container card (min-width: 760px) { .week .fill { min-height: 90px; } }
  @container card (max-width: 520px) {
    .week { row-gap: 2px; }
    .week .dh .n { width: 26px; height: 26px; font-size: .95em; }
    .wbar { font-size: .68em; line-height: 1.25; margin: 0 1px; padding: 2px 3px; border-left-width: 2px; border-radius: 4px; }
    .wbar .wt { letter-spacing: -.02em; white-space: normal; }
  }

  /* ---- month ---- */
  .mnav { display: flex; align-items: center; gap: 6px; padding: 8px 0 6px; }
  .mnav .mt { flex: 1; font-weight: 700; font-size: 1em; text-transform: capitalize; }
  .mnav button { border: none; background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); color: var(--primary-text-color);
    border-radius: 999px; height: 32px; min-width: 32px; padding: 0 10px; cursor: pointer; font: inherit; font-size: .85em; }
  .mnav button.nav { font-size: 1.1em; padding: 0; }
  .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--tt-divider); border-left: 1px solid var(--tt-divider); }
  .wd { font-size: .72em; text-transform: uppercase; letter-spacing: .04em; color: var(--tt-muted); text-align: center; padding: 6px 0;
    border-right: 1px solid var(--tt-divider); border-bottom: 1px solid var(--tt-divider); }
  .cell { appearance: none; border: 0; border-radius: 0; margin: 0;
    min-height: 46px; padding: 3px; border-right: 1px solid var(--tt-divider); border-bottom: 1px solid var(--tt-divider);
    cursor: pointer; min-width: 0; display: flex; flex-direction: column; gap: 2px; background: transparent; font: inherit; color: inherit; text-align: left; }
  .cell.out { opacity: .4; }
  .cell:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: -2px; }
  .cell.sel { background: color-mix(in srgb, var(--tt-accent) 10%, transparent); }
  .cell .n { font-size: .8em; font-weight: 600; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; }
  .cell.today .n { background: var(--tt-accent); color: var(--text-primary-color, #fff); }
  .cell .pill { font-size: .7em; line-height: 1.3; padding: 0 4px; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    background: color-mix(in srgb, var(--c) 18%, transparent); border-left: 3px solid var(--c); }
  .cell .dots { display: none; gap: 3px; flex-wrap: wrap; padding: 0 2px; }
  .cell .dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--c); display: block; }
  .cell .more-n { font-size: .68em; color: var(--tt-muted); padding: 0 4px; }
  @container card (max-width: 520px) {
    .cell { min-height: 40px; align-items: center; }
    .cell .pill, .cell .more-n { display: none; }
    .cell .dots { display: flex; justify-content: center; }
  }
  @container card (min-width: 760px) { .cell { min-height: 78px; } }
  .dayhead-sel { padding: 12px 0 2px; font-weight: 700; }

  /* ---- weather, people, new events ---- */
  .wx { display: inline-flex; align-items: center; gap: 3px; font-size: .8rem; color: var(--primary-text-color); text-transform: none; letter-spacing: 0; white-space: nowrap; }
  .wx ha-icon { --mdc-icon-size: 18px; color: var(--tt-muted); }
  .wx .lo { color: var(--tt-muted); font-size: .9em; }
  .day-head .wx { margin-left: auto; align-self: center; }
  @container card (max-width: 520px) { .week .wx { flex-direction: column; gap: 0; font-size: .7rem; } .week .wx .lo { display: none; } }
  .chip .av { width: 18px; height: 18px; margin-left: -5px; border-radius: 50%; display: grid; place-items: center; font-size: .85em; font-weight: 700; flex: none;
    background: color-mix(in srgb, var(--tt-accent) 22%, transparent); color: var(--primary-text-color); }
  .chip.single { --c: var(--tt-accent); }
  .chip.single ha-icon { --mdc-icon-size: 16px; margin-left: -2px; color: var(--tt-muted); }
  .addbtn { border: none; cursor: pointer; flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; margin: 0; padding: 0;
    background: var(--tt-accent); color: var(--text-primary-color, #fff); }
  .addbtn ha-icon { --mdc-icon-size: 24px; }
  .addbtn.small { width: 28px; height: 28px; background: color-mix(in srgb, var(--tt-accent) 16%, transparent); color: var(--tt-accent); align-self: center; }
  .addbtn.small ha-icon { --mdc-icon-size: 18px; }
  .day-head .addbtn { margin-left: auto; }
  .day-head .wx + .addbtn { margin-left: 0; }
  .week .col.can { cursor: pointer; }
  .week .col.can:hover { background: color-mix(in srgb, var(--tt-accent) 10%, transparent); }
  .week .dh.can { cursor: pointer; }
  .week .dh.can:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: -2px; border-radius: 8px; }

  .form { display: grid; gap: 14px; margin-top: 14px; }
  .form label.f { display: grid; gap: 4px; font-size: .8em; color: var(--tt-muted); min-width: 0; }
  .form input, .form textarea, .form select { font: inherit; font-size: 16px; /* smaller sizes make iOS zoom in */ box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px;
    padding: 9px 12px; border-radius: 10px; border: 1px solid var(--tt-divider); color: var(--primary-text-color); color-scheme: inherit;
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
  .form textarea { min-height: 72px; resize: vertical; }
  .form .title { font-size: 1.15em; font-weight: 600; min-height: 50px; }
  .form :is(input, textarea, select):focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 0; border-color: transparent; }
  .form .when { display: grid; gap: 10px; }
  .form .pair { display: flex; gap: 6px; }
  .form .pair input[type=date] { flex: 1.35; } .form .pair input[type=time] { flex: 1; }
  .form .switch { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; cursor: pointer; }
  .form .switch input { appearance: none; -webkit-appearance: none; width: 48px; min-width: 48px; height: 28px; min-height: 0; padding: 0; border: none; border-radius: 999px; cursor: pointer;
    background: color-mix(in srgb, var(--primary-text-color) 22%, transparent); position: relative; transition: background 120ms ease; }
  .form .switch input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform 120ms ease; }
  .form .switch input:checked { background: var(--tt-accent); }
  .form .switch input:checked::after { transform: translateX(20px); }
  .form .labels { display: flex; flex-wrap: wrap; gap: 8px; }
  .form .lb { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 14px; border-radius: 999px; cursor: pointer; font: inherit; font-size: .9em;
    border: 2px solid transparent; background: color-mix(in srgb, var(--c) 18%, transparent); color: var(--primary-text-color); }
  .form .lb .sw { width: 11px; height: 11px; border-radius: 50%; background: var(--c); }
  .form .lb .av { width: 22px; height: 22px; margin-left: -6px; border-radius: 50%; display: grid; place-items: center; font-size: .85em; font-weight: 700; background: color-mix(in srgb, currentColor 18%, transparent); }
  .form .lb[aria-pressed=true] { background: var(--c); color: var(--ct); font-weight: 600; }
  .form .lb[aria-checked=true] { background: var(--c); color: var(--ct); font-weight: 600; }
  .form .lb[aria-checked=true] .sw { background: var(--ct); }
  .form .hintbtn { justify-self: start; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 14px; border: 1px dashed var(--tt-accent); border-radius: 999px; background: transparent;
    color: var(--tt-accent); font: inherit; font-size: .9em; font-weight: 600; cursor: pointer; }
  .form .hintbtn[hidden] { display: none; }
  .form .linkbtn { justify-self: start; border: none; background: transparent; color: var(--tt-accent); font: inherit; font-size: .9em; padding: 6px 0; cursor: pointer; }
  .form .target { display: flex; align-items: center; gap: 6px; font-size: .9em; color: var(--tt-muted); }
  .form .target ha-icon { --mdc-icon-size: 18px; }
  .form .err { color: var(--error-color, #db4437); font-size: .92em; }
  .actions { display: flex; gap: 10px; align-items: center; margin-top: 18px; flex-wrap: wrap; }
  .actions .grow { flex: 1; }
  .btn { min-height: 44px; padding: 0 20px; border-radius: 999px; border: none; font: inherit; font-weight: 600; cursor: pointer;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); color: var(--primary-text-color); display: inline-flex; align-items: center; gap: 8px; }
  .btn.primary { background: var(--tt-accent); color: var(--text-primary-color, #fff); }
  .btn.danger { color: var(--error-color, #db4437); }
  .btn.danger.sure { background: var(--error-color, #db4437); color: #fff; }
  .btn:disabled { opacity: .6; cursor: default; }
  .btn:focus-visible, .addbtn:focus-visible, .form .lb:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 2px; }
  .btn ha-icon { --mdc-icon-size: 18px; }

  .form .ppl .lb { --c: var(--tt-accent); --ct: var(--text-primary-color, #fff); }
  .form .rem .lb { --c: var(--tt-muted); --ct: var(--ha-card-background, var(--card-background-color, #fff)); min-height: 34px; }
  .form .group { display: grid; gap: 6px; font-size: .8em; color: var(--tt-muted); }
  .form .group .labels { font-size: 1.25em; }

  /* moving events in the week */
  .wbar.movable { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .week.dragging { cursor: grabbing; }
  .week.dragging .wbar { pointer-events: none; }
  .wbar.lifted { opacity: .92; z-index: 3; position: relative; box-shadow: 0 6px 18px rgba(0,0,0,.35); transform: scale(1.03); }
  .week .col.drop { background: color-mix(in srgb, var(--tt-accent) 18%, transparent); }

  .cmt { display: flex; gap: 8px; align-items: flex-end; margin-top: 14px; }
  .cmt textarea { flex: 1; min-width: 0; box-sizing: border-box; font: inherit; font-size: 16px; min-height: 44px; max-height: 140px; padding: 10px 14px; border-radius: 22px; resize: none;
    border: 1px solid var(--tt-divider); color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
  .cmt textarea:focus-visible { outline: 2px solid var(--tt-accent); border-color: transparent; }
  .cmt .btn { padding: 0; width: 44px; justify-content: center; flex: none; }
  .cmt-err { color: var(--error-color, #db4437); font-size: .9em; margin-top: 6px; }

  .memos { margin-top: 16px; }
  .memos .mh { font-size: .82em; text-transform: uppercase; letter-spacing: .04em; color: var(--tt-muted); padding: 4px 0 8px; }
  .memos .mg { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; align-items: start; }
  .memo { border-radius: 10px; padding: 10px 12px; font-size: var(--tt-font); min-width: 0; border-left: 4px solid var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); }
  .memo .mtt { font-weight: 600; overflow-wrap: anywhere; display: flex; gap: 6px; align-items: flex-start; }
  .memo .mtt ha-icon { --mdc-icon-size: 16px; color: var(--tt-muted); margin-left: auto; flex: none; }
  .memo .mn { font-size: .88em; color: var(--tt-muted); white-space: pre-line; overflow-wrap: anywhere; margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; }
  .memo ul { list-style: none; margin: 6px 0 0; padding: 0; font-size: .92em; }
  .memo li { display: flex; gap: 7px; padding: 2px 0; overflow-wrap: anywhere; }
  .memo li::before { content: "☐"; color: var(--tt-muted); flex: none; }
  .memo li.done { color: var(--tt-muted); text-decoration: line-through; }
  .memo li.done::before { content: "☑"; }

  /* ---- New Year's Eve ---- */
  .ny { position: relative; z-index: 6; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; box-sizing: border-box; min-height: 44px; padding: 8px 16px; border: none; cursor: pointer;
    font: inherit; font-weight: 700; color: #fff; font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px rgba(0,0,0,.5);
    background: radial-gradient(1.5px 1.5px at 12% 30%, #fff, transparent), radial-gradient(1px 1px at 27% 70%, #ffe9a8, transparent), radial-gradient(1.5px 1.5px at 44% 22%, #fff, transparent),
      radial-gradient(1px 1px at 63% 62%, #fff, transparent), radial-gradient(1.5px 1.5px at 78% 28%, #ffe9a8, transparent), radial-gradient(1px 1px at 91% 66%, #fff, transparent), linear-gradient(100deg, #0b1036, #3b1a63 55%, #0b1036); }
  .ny[hidden] { display: none; }
  .ny.party { background: linear-gradient(100deg, #b8860b, #f5c518 30%, #fff1b8 50%, #f5c518 70%, #b8860b); color: #2b1d00; text-shadow: none; }
  .nyover { position: absolute; inset: 0; z-index: 5; pointer-events: none; overflow: hidden; }
  .nyover::before { content: ""; position: absolute; inset: 0; opacity: 0; transition: opacity 900ms ease; background: linear-gradient(#070920, #1c1145 70%, #3a1c5a); }
  .nyover.night::before { opacity: .88; }
  .nyover canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .nyover .big { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; font-weight: 800; line-height: 1.1; color: #fff; padding: 0 16px;
    text-shadow: 0 0 24px rgba(255,214,102,.9), 0 2px 10px rgba(0,0,0,.75); font-size: clamp(72px, 34cqw, 260px); }
  .nyover .big.wish { font-size: clamp(26px, 9cqw, 84px); }
  @media (prefers-reduced-motion: no-preference) { .nyover .big span { animation: nypop 900ms ease-out both; } }
  .nyover .big.wish span { animation: nywish 9s ease both; }
  @keyframes nywish { from { transform: scale(1.4); opacity: 0 } 8% { transform: none; opacity: 1 } 80% { opacity: 1 } to { transform: scale(.97); opacity: 0 } }
  @keyframes nypop { from { transform: scale(1.7); opacity: 0 } 35% { transform: none; opacity: 1 } to { transform: scale(.94); opacity: .85 } }

  /* ---- detail dialog ---- */
  .backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 1000; display: flex; align-items: flex-end; justify-content: center; }
  .backdrop.anim { animation: fade 120ms ease; }
  .backdrop.anim .sheet { animation: up 160ms ease; }
  @keyframes fade { from { opacity: 0 } to { opacity: 1 } }
  .sheet { width: 100%; max-width: 560px; max-height: 88vh; overflow: auto; background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--primary-text-color); border-radius: 20px 20px 0 0; box-shadow: 0 -8px 32px rgba(0,0,0,.25); }
  @keyframes up { from { transform: translateY(24px); opacity: .6 } to { transform: none; opacity: 1 } }
  @media (min-width: 640px) { .backdrop { align-items: center; padding: 24px; } .sheet { border-radius: 20px; } }
  .sheet .bar { height: 6px; background: var(--c, var(--tt-accent)); }
  .sheet .inner { padding: 18px 20px 22px; }
  .sheet .top { display: flex; align-items: flex-start; gap: 12px; }
  .sheet h2 { margin: 0; font-size: 1.25em; line-height: 1.25; font-weight: 700; flex: 1; overflow-wrap: anywhere; }
  .sheet .x { flex: none; width: 36px; height: 36px; border-radius: 50%; border: none; background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--primary-text-color); cursor: pointer; display: grid; place-items: center; font-size: 20px; line-height: 1; }
  .sheet .rows { display: grid; grid-template-columns: 24px 1fr; gap: 12px 12px; margin-top: 16px; align-items: start; }
  .sheet .rows ha-icon { --mdc-icon-size: 20px; color: var(--tt-muted); margin-top: 1px; }
  .sheet .k { font-size: .78em; text-transform: uppercase; letter-spacing: .04em; color: var(--tt-muted); }
  .sheet .v { font-size: 1em; line-height: 1.4; overflow-wrap: anywhere; }
  .sheet .v .pre, .sheet .v.pre { white-space: pre-line; }
  .sheet .v a { color: var(--tt-accent); }
  .sheet .hint { color: var(--tt-muted); font-size: .9em; }
  .sheet .cm { display: grid; gap: 10px; }
  .sheet .cm .c { background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); border-radius: 12px; padding: 8px 12px; }
  .sheet .cm .who { font-size: .78em; color: var(--tt-muted); margin-bottom: 2px; }
  .sheet .cm .who b { color: var(--primary-text-color); font-weight: 600; }
  .sheet .cm .txt { white-space: pre-line; overflow-wrap: anywhere; }
  .sheet .live { display: inline-block; margin-left: 8px; font-size: .78em; padding: 1px 8px; border-radius: 999px;
    background: color-mix(in srgb, var(--tt-accent) 18%, transparent); color: var(--tt-accent); font-weight: 600; }
`;

// The detail sheet is rendered in a "portal" attached to <body>, outside the
// card: the card is a CSS size container, and size containment turns it into
// the containing block of position:fixed children – a sheet inside it would
// be clipped to the card. The portal defines the variables the card normally
// provides and inherits theme colours from the document.
const PORTAL_STYLE = `
  :host { all: initial; position: fixed; inset: 0; z-index: 1000; pointer-events: none;
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif));
    font-size: var(--ha-card-font-size, 15px); color: var(--primary-text-color);
    -webkit-font-smoothing: antialiased;
    --tt-accent: var(--timetree-accent, var(--primary-color, #2ecc84));
    --tt-muted: var(--secondary-text-color);
    --tt-divider: var(--divider-color, rgba(127,127,127,.25)); }
  .dlg { pointer-events: auto; }
`;

/* ---------- helpers ---------- */

const pad2 = (n) => String(n).padStart(2, "0");
const toLocalDate = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function parseHaDate(obj) {
  if (!obj) return null;
  if (obj.dateTime) return { dt: new Date(obj.dateTime), allDay: false };
  if (obj.date) { const [y, m, d] = obj.date.split("-").map(Number); return { dt: new Date(y, m - 1, d), allDay: true }; }
  return null;
}

function isoLocal(d) {
  const off = -d.getTimezoneOffset(); const sign = off >= 0 ? "+" : "-"; const a = Math.abs(off);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00${sign}${pad2(Math.floor(a / 60))}:${pad2(a % 60)}`;
}

function lang(hass) {
  const l = (hass && hass.language) || (hass && hass.locale && hass.locale.language) || "en";
  return l.startsWith("de") ? "de" : "en";
}

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Colours are interpolated into style attributes. Escaping alone would still
// allow extra declarations ("red; background:url(...)"), so only accept plain
// hex colours for data coming from calendars, and a single validated CSS
// colour for the user's own accent setting.
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const safeHex = (v, fallback = "#9e9e9e") => (typeof v === "string" && HEX_RE.test(v.trim()) ? v.trim() : fallback);
const safeCssColor = (v) => {
  if (typeof v !== "string" || !v.trim() || /[;{}()<>"'\\]/.test(v.replace(/^(rgb|rgba|hsl|hsla)\([^()]*\)$/i, ""))) return "";
  try { return window.CSS && CSS.supports("color", v.trim()) ? v.trim() : ""; } catch (_) { return ""; }
};

// Readable text colour (black or white) on a solid event colour.
const textOn = (hex) => {
  let h = hex.slice(1); if (h.length === 3) h = [...h].map((x) => x + x).join("");
  const lin = (i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const y = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  // slightly in favour of white, like the TimeTree app does on its mid-tones
  return y > 0.36 ? "#1a1a1a" : "#ffffff";
};

// URLs end at whitespace, quotes and angle brackets; trailing punctuation
// ("see https://x.y/a.") stays outside the link.
const URL_RE = /https?:\/\/[^\s<>"'`]+/g;

function linkify(text) {
  // split the RAW text, escape every piece: a URL can never leave its attribute
  const raw = String(text == null ? "" : text);
  let out = ""; let last = 0;
  for (const m of raw.matchAll(URL_RE)) {
    let url = m[0]; const trail = (url.match(/[.,;:!?)\]]+$/) || [""])[0];
    url = url.slice(0, url.length - trail.length);
    out += esc(raw.slice(last, m.index));
    out += `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>${esc(trail)}`;
    last = m.index + m[0].length;
  }
  return out + esc(raw.slice(last));
}

const validDate = (d) => d instanceof Date && !isNaN(d.getTime());

const labelKey = (id) => String(id);

function isTimeTree(hass, entity) {
  const st = hass && hass.states && hass.states[entity];
  return !!(st && st.attributes && st.attributes.calendar_id !== undefined);
}

function labelsOf(hass, entities) {
  const out = new Map();
  for (const e of entities || []) {
    const st = hass && hass.states && hass.states[e];
    for (const l of (st && st.attributes && st.attributes.labels) || []) {
      if (l && l.id !== undefined && !out.has(labelKey(l.id))) out.set(labelKey(l.id), { id: l.id, name: l.name, color: safeHex(l.color) });
    }
  }
  return [...out.values()];
}

const FEATURE = { CREATE: 1, DELETE: 2, UPDATE: 4 };
function supports(hass, entity, feature) {
  const st = hass && hass.states && hass.states[entity];
  return !!(st && st.state !== "unavailable" && ((st.attributes.supported_features || 0) & feature));
}

const WEATHER_ICONS = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog",
  hail: "mdi:weather-hail", lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy", pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant",
};

const timeKey = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fromKeys = (day, time) => {
  const [y, m, d] = day.split("-").map(Number); const [h, mi] = (time || "00:00").split(":").map(Number);
  return new Date(y, m - 1, d, h, mi);
};
const wordEdge = (w) => new RegExp(`(^|[\\s,])${w}(?=$|[\\s,.!?])`, "i");

// "Football tomorrow 17:30-19" -> { title: "Football", day, start, end }: what a
// family member would type anyway. Only ever offered as a suggestion.
function readTitle(text, locale, today) {
  let rest = ` ${text} `; const out = {};
  const cut = (m) => { rest = rest.replace(m, " "); };
  // am/pm first: "11:45 pm" must not be read as 11:45
  const ampm = [...rest.matchAll(/\s(?:at |from )?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm)?(?:\s?(?:-|–|to|until)\s?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm))?(?=[\s,])/gi)].find((m) => (m[3] || m[6])
    && !(/^de/.test(locale || "") && /\sam$/i.test(m[0]))); // German: "9 am Freitag"
  const range = ampm ? null : rest.match(/\s(?:um |at |ab |from |von )?(\d{1,2})[:.](\d{2})(?:\s?(?:uhr|h))?(?:\s?(?:-|–|bis|to|until)\s?(\d{1,2})(?:[:.](\d{2}))?)?(?:\s?(?:uhr|h))?(?=[\s,])/i);
  const hour = ampm || range ? null : rest.match(/\s(?:um |ab |von )?(\d{1,2})(?:\s?(?:-|–|bis)\s?(\d{1,2}))?\s?uhr(?=[\s,])/i);
  const h24 = (h, half) => (+h >= 1 && +h <= 12 ? (+h % 12) + (/pm/i.test(half) ? 12 : 0) : 99);
  const ok = (h, m) => h < 24 && m < 60;
  const put = (m, h1, m1, h2, m2) => {
    if (!ok(h1, m1) || (h2 !== null && !ok(h2, m2))) return;
    out.start = `${pad2(h1)}:${pad2(m1)}`; if (h2 !== null) out.end = `${pad2(h2)}:${pad2(m2)}`; cut(m[0]);
  };
  // "3.10" is a date for most of Europe, not ten past three
  if (range && !(/\.\d/.test(range[0]) && !/:|uhr|um |-|–|bis/i.test(range[0]))) put(range, +range[1], +range[2], range[3] === undefined ? null : +range[3], +(range[4] || 0));
  else if (hour) put(hour, +hour[1], 0, hour[2] === undefined ? null : +hour[2], 0);
  else if (ampm) {
    const end = ampm[4] === undefined ? null : h24(ampm[4], ampm[6]); let from = h24(ampm[1], ampm[3] || ampm[6]);
    // "11-1pm" starts in the morning: only the end says which half of the day it is
    if (!ampm[3] && end !== null && from < 24 && from * 60 + +(ampm[2] || 0) >= end * 60 + +(ampm[5] || 0)) from = (from + 12) % 24;
    put(ampm, from, +(ampm[2] || 0), end, +(ampm[5] || 0));
  }

  const days = [[/übermorgen/.source, 2], ["morgen", 1], ["tomorrow", 1], ["heute", 0], ["today", 0]];
  for (let i = 1; i <= 7; i++) for (const l of new Set([locale || "en", "de", "en"])) {
    days.push([`(?:am |on )?${new Intl.DateTimeFormat(l, { weekday: "long" }).format(addDays(today, i))}`, i]);
  }
  for (const [word, n] of days) { const m = rest.match(wordEdge(word)); if (m) { out.day = dayKey(addDays(today, n)); cut(m[0]); break; } }
  out.title = rest.replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/^[\s,]+|[\s,]+$/g, "");
  return out.title && (out.day || out.start) ? out : null;
}

/* ---------- New Year's Eve ---------- */

const SPARKS = ["#ffd166", "#ef476f", "#06d6a0", "#4cc9f0", "#f72585", "#ffffff", "#ff9f1c"];

// Fireworks on a canvas, for a few seconds. Returns a function that ends them.
function fireworks(host, seconds) {
  const canvas = document.createElement("canvas"); host.append(canvas);
  const ctx = canvas.getContext("2d"); const scale = Math.min(1.5, window.devicePixelRatio || 1); // enough, and kind to old tablets
  const box = host.getBoundingClientRect(); const w = box.width; const h = box.height;
  canvas.width = w * scale; canvas.height = h * scale; if (ctx) ctx.scale(scale, scale);
  let rockets = []; let sparks = []; let next = 0; let last = 0; let begin = 0; let frame = 0;
  const size = Math.max(190, Math.min(420, (w + h) * 0.26)); // speed of the sparks in px/s
  const rnd = (a, b) => a + Math.random() * (b - a);
  const stop = () => { cancelAnimationFrame(frame); canvas.remove(); };
  const burst = (r) => {
    const n = Math.round(rnd(46, 80)); const power = rnd(0.75, 1.25) * size; const ring = Math.random() < 0.3;
    for (let i = 0; i < n && sparks.length < 520; i++) {
      const a = (i / n) * Math.PI * 2; const v = power * (ring ? 1 : Math.sqrt(Math.random()));
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: rnd(0.55, 0.95), c: Math.random() < 0.15 ? "#ffffff" : r.c });
    }
  };
  const draw = (t) => {
    if (!begin) { begin = last = t; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t; const age = (t - begin) / 1000;
    if (age < seconds && t >= next) {
      rockets.push({ x: rnd(0.12, 0.88) * w, y: h, to: rnd(0.12, 0.5) * h, v: h * rnd(0.9, 1.25), c: SPARKS[Math.floor(rnd(0, SPARKS.length))] });
      next = t + rnd(180, 620) * Math.max(0.55, Math.min(1.2, 640 / w)); // wide cards get more
    }
    // fade the last picture instead of wiping it: every spark draws a tail
    ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 9)})`; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    rockets = rockets.filter((r) => {
      r.y -= r.v * dt; if (r.y <= r.to) { burst(r); return false; }
      ctx.globalAlpha = 0.9; ctx.fillStyle = "#ffe9a8"; ctx.fillRect(r.x - 1.5, r.y, 3, 10); return true;
    });
    sparks = sparks.filter((s) => {
      s.life -= s.fade * dt; if (s.life <= 0) return false;
      s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + h * 0.28 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      ctx.globalAlpha = s.life; ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x, s.y, 1.4 + 1.9 * s.life, 0, 7); ctx.fill(); return true;
    });
    if (age >= seconds && !rockets.length && !sparks.length) stop(); else frame = requestAnimationFrame(draw);
  };
  if (ctx && w && h) frame = requestAnimationFrame(draw); else canvas.remove();
  return stop;
}

/* ---------- card ---------- */

class TimeTreeCard extends HTMLElement {
  static getConfigElement() { return document.createElement(EDITOR_TAG); }

  static getStubConfig(hass) {
    const first = Object.keys(hass.states).find((id) => id.startsWith("calendar."));
    return { entities: first ? [first] : [], days: 7, label_filter: true };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._events = [];
    this._status = "idle";
    this._timer = null;
    this._lastFetch = 0;
    this._sig = "";
    this._hidden = new Set();   // label keys hidden via chips ("__none" = events without label)
    this._open = null;          // event shown in the dialog
    this._view = null;          // active view (tabs), resolved in setConfig
    this._month = null;         // first day of the month shown in the month view
    this._selDay = null;        // selected day key in the month view
    this._week = null;          // first day of the week shown; null = current week, follows the clock
    this._loadedKey = "";       // range the loaded events belong to
    this._rangeKey = "";
    this._comments = new Map(); // uid -> { status, items }
    this._form = null;          // event being created or edited
    this._person = null;        // person filter: show only this person's events
    this._drag = null;          // event being moved in the week view
    this._draft = null;         // comment being written: { key, text, busy, error }
    this._memos = [];
    this._cal = null;           // calendar filter: show only this entity's events
    this._wx = new Map();       // day key -> forecast
    this._touched = Date.now();
    const touch = () => { this._touched = Date.now(); };
    this.addEventListener("pointerdown", touch); this.addEventListener("keydown", touch);
  }

  setConfig(config) {
    if (!config) throw new Error("timetree-card: missing config");
    const c = { ...DEFAULTS, ...config };
    if (config.entity && !config.entities) c.entities = [config.entity];
    if (typeof c.entities === "string") c.entities = [c.entities];
    c.days = Math.min(60, Math.max(1, Number(c.days) || 7));
    c.auto_return = Math.min(1440, Math.max(0, Number(c.auto_return) || 0));
    c.max_events = Math.max(1, Number(c.max_events) || 30);
    c.labels = (c.labels || []).map(labelKey);
    this._config = c;
    this._storageKey = `timetree-card:${(c.entities || []).join("|")}:${c.title || ""}`;
    this._loadHidden();
    this._view = VIEWS.includes(c.view) ? c.view : "agenda";
    if (c.tabs) { try { const v = localStorage.getItem(`${this._storageKey}:view`); if (VIEWS.includes(v)) this._view = v; } catch (_) { /* ignore */ } }
    if (!this._month) { const n = new Date(); this._month = new Date(n.getFullYear(), n.getMonth(), 1); }
    this._person = this._cal = null;
    this._render(); this._newYear();
    this._maybeFetch(true);
    this._syncWeather();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this._syncWeather();
    const sig = (this._config?.entities || [])
      .map((e) => { const s = hass.states[e]; return s ? `${s.state}|${s.last_updated}` : "missing"; }).join(",");
    const changed = sig !== this._sig;
    this._sig = sig;
    // Home Assistant pushes a new hass object on every state change anywhere
    // in the house (several per second on a busy install). Only react when
    // the calendars or the language changed – re-rendering on every update
    // made an open detail sheet flicker.
    const language = lang(hass);
    const langChanged = language !== this._lang;
    this._lang = language;
    if (changed && this._refreshing) { this._refreshing = false; clearTimeout(this._refreshTimer); }
    if (first || changed) this._maybeFetch(first); else if (langChanged) this._render();
  }

  connectedCallback() {
    this._timer = setInterval(() => this._maybeFetch(true), REFRESH_MS);
    // "now" highlighting and past events move with the clock
    this._clock = setInterval(() => this._tick(), 60 * 1000);
    this._syncWeather(); this._newYear();
  }
  disconnectedCallback() {
    // leaving the dashboard view: never leave a sheet behind on <body>
    this._open = this._form = this._draft = null;
    this._endDrag();
    clearTimeout(this._nyTimer); this._nyClear();
    this._dlgHtml = null;
    this._stopWeather();
    this._removePortal();
    if (this._timer) clearInterval(this._timer);
    if (this._clock) clearInterval(this._clock);
    clearTimeout(this._refreshTimer); clearTimeout(this._pendingFetch);
    this._timer = this._clock = this._refreshTimer = this._pendingFetch = null;
    this._refreshing = false;
  }
  getCardSize() { return this._view === "month" ? 8 : this._view === "week" ? 6 : this._config?.compact ? 3 : 5; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }

  _loadHidden() {
    try { const raw = localStorage.getItem(this._storageKey); this._hidden = new Set(raw ? JSON.parse(raw) : []); }
    catch (_) { this._hidden = new Set(); }
    // up to 1.7 cards with several calendars stored label numbers here, see _chipKey
    if ((this._config.entities || []).length > 1) this._hidden = new Set([...this._hidden].filter((k) => k === "__none" || String(k).startsWith("n:")));
  }
  _saveHidden() { try { localStorage.setItem(this._storageKey, JSON.stringify([...this._hidden])); } catch (_) { /* ignore */ } }

  _tick() {
    this._autoReturn(); this._newYear();
    // a new day (or week) shifts the visible range: load it instead of only redrawing
    const moved = this._hass && this._config && this._rangeKey && this._rangeKeyOf(this._range()) !== this._rangeKey;
    if (moved || this._status === "error") this._maybeFetch(true);
    else this._render();
  }

  _autoReturn() {
    const minutes = this._config && this._config.auto_return;
    if (!minutes || Date.now() - this._touched < minutes * 60000) return;
    // never throw away something typed
    if ((this._form && this._form.dirty) || (this._draft && this._draft.text.trim())) return;
    const now = new Date(); const month = new Date(now.getFullYear(), now.getMonth(), 1);
    if (this._open || this._form) { this._open = this._form = null; this._render(); }
    this._week = this._person = this._cal = null;
    if (dayKey(this._month) !== dayKey(month)) this._month = month;
    this._selDay = dayKey(now);
  }

  /* ---------- New Year's Eve ---------- */

  _newYear() {
    clearTimeout(this._nyTimer); this._nyTimer = null;
    if (!this._card || !this.isConnected) return;
    const bar = this._card.querySelector(".ny"); const over = this._card.querySelector(".nyover");
    const now = new Date(); const y = now.getFullYear();
    const eve = now.getMonth() === 11 && now.getDate() === 31; const day = now.getMonth() === 0 && now.getDate() === 1;
    if (!this._config.new_year || !(eve || day)) { if (!bar.hidden) { bar.hidden = true; this._nyClear(); } return; }
    const say = (text) => { if (bar.textContent !== text) bar.textContent = text; };
    bar.hidden = false; bar.title = this._t("nyTap"); bar.classList.toggle("party", day);
    if (day) {
      say(`🎆 ${this._t("nyHappy", y)} 🥂`);
      // also if the tablet was busy or asleep at midnight itself
      if (this._nyPlayed !== y && now.getHours() === 0 && now.getMinutes() < 5) { this._nyPlayed = y; this._nyShow(45, this._t("nyHappy", y)); }
      else if (!this._nyStop) this._nyClear(); // slept through midnight with the last number on screen
      return;
    }
    const left = Math.ceil((new Date(y + 1, 0, 1) - now) / 1000);
    const h = Math.floor(left / 3600); const m = Math.floor((left % 3600) / 60);
    say(`🎆 ${this._t("nyLeft", left > 3600 ? `${this._t("hours", h)} ${this._t("minutes", m)}` : `${m}:${pad2(left % 60)}`, y + 1)}`);
    if (left <= 10 && !this._calm()) {
      this._nyClear();
      over.classList.add("night");
      over.innerHTML = `<div class="big" aria-hidden="true"><span>${left}</span></div>`;
    } else if (!this._nyStop) this._nyClear();
    // the last hour ticks by the second, before that the minute clock is enough
    if (left <= 3660) this._nyTimer = setTimeout(() => this._newYear(), 1010 - (Date.now() % 1000));
  }

  _calm() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }

  _nyClear() {
    if (this._nyStop) this._nyStop();
    this._nyStop = null; clearTimeout(this._nyEnd);
    const over = this._card && this._card.querySelector(".nyover"); if (over) { over.innerHTML = ""; over.classList.remove("night"); }
  }

  _nyShow(seconds, wish) {
    this._nyClear();
    if (this._calm()) return;
    const over = this._card.querySelector(".nyover");
    over.classList.add("night");
    const stop = fireworks(over, seconds);
    if (wish) over.insertAdjacentHTML("beforeend", `<div class="big wish"><span>${esc(wish)}</span></div>`);
    this._nyStop = stop; this._nyEnd = setTimeout(() => this._nyClear(), (seconds + 4) * 1000);
  }

  /* ---------- weather ---------- */

  _syncWeather() {
    const entity = (this._config && this._config.weather_entity) || "";
    const st = entity && this._hass && this._hass.states[entity];
    const f = (st && st.attributes.supported_features) || 0;
    const type = f & 1 ? "daily" : f & 4 ? "twice_daily" : "";
    const key = this.isConnected && type && this._hass.connection ? `${entity}|${type}` : "";
    if (key === (this._wxKey || "")) return;
    this._stopWeather();
    if (!key) return;
    this._wxKey = key;
    this._wxSub = this._hass.connection.subscribeMessage((msg) => {
      if (this._wxKey !== key) return;
      this._wx = this._readForecast((msg && msg.forecast) || []);
      this._render();
    }, { type: "weather/subscribe_forecast", forecast_type: type, entity_id: entity });
    this._wxSub.catch((err) => {
      console.warn("timetree-card: no forecast", err); // eslint-disable-line no-console
    });
  }

  _stopWeather() {
    const sub = this._wxSub; const had = this._wx.size;
    this._wxSub = null; this._wxKey = ""; this._wx = new Map();
    if (sub) sub.then((off) => off()).catch(() => { /* connection already gone */ });
    if (had && this.isConnected) this._render();
  }

  _readForecast(list) {
    const out = new Map();
    for (const f of list) {
      const d = new Date(f.datetime); if (!validDate(d)) continue;
      const k = dayKey(d); const day = out.get(k) || {};
      const num = (v) => (typeof v === "number" ? Math.round(v) : undefined);
      if (f.is_daytime === false) day.lo = num(f.temperature);
      else { day.cond = f.condition; day.hi = num(f.temperature); if (f.templow != null) day.lo = num(f.templow); }
      if (!day.cond) day.cond = f.condition;
      out.set(k, day);
    }
    return out;
  }

  _wxHtml(d) {
    const w = this._wx.get(dayKey(d)); if (!w) return "";
    const cond = String(w.cond || "");
    const name = (this._hass.localize && this._hass.localize(`component.weather.entity_component._.state.${cond}`)) || cond;
    const temp = [w.hi, w.lo].filter((x) => x !== undefined).map((x) => `${x}°`).join(" / ");
    return `<span class="wx" role="img" title="${esc(`${name} ${temp}`)}" aria-label="${esc(`${name} ${temp}`)}"><ha-icon icon="${WEATHER_ICONS[cond] || "mdi:thermometer"}"></ha-icon>${
      w.hi === undefined ? "" : `<span>${w.hi}°</span>`}${w.lo === undefined ? "" : `<span class="lo">${w.lo}°</span>`}</span>`;
  }

  /* ---------- data ---------- */

  _rangeKeyOf({ start, end }) { return `${start.getTime()}-${end.getTime()}`; }

  async _maybeFetch(force) {
    if (!this._hass || !this._config) return;
    const wait = 5000 - (Date.now() - this._lastFetch);
    if (!force && wait > 0) {
      // throttled, but never dropped: fetch once when the window is over
      if (!this._pendingFetch) this._pendingFetch = setTimeout(() => { this._pendingFetch = null; this._maybeFetch(true); }, wait);
      this._render();
      return;
    }
    clearTimeout(this._pendingFetch); this._pendingFetch = null;
    const entities = this._config.entities || [];
    if (!entities.length) { this._status = "missing"; this._render(); return; }
    this._status = this._events.length ? "ready" : "loading";
    this._render();

    const { start, end } = this._range();
    const rangeKey = this._rangeKeyOf({ start, end });
    if (rangeKey !== this._rangeKey) { this._events = []; this._loadedKey = ""; this._status = "loading"; this._render(); }
    this._rangeKey = rangeKey;
    const q = `?start=${encodeURIComponent(isoLocal(start))}&end=${encodeURIComponent(isoLocal(end))}`;

    try {
      const results = await Promise.all(entities.map(async (entity, idx) => {
        // TimeTree calendars: label-aware feed from the integration; others: core REST API.
        const path = isTimeTree(this._hass, entity) ? `timetree/events/${entity}${q}` : `calendars/${entity}${q}`;
        let raw;
        try { raw = await this._hass.callApi("GET", path); }
        catch (err) {
          if (!path.startsWith("timetree/")) throw err;
          raw = await this._hass.callApi("GET", `calendars/${entity}${q}`); // graceful fallback
        }
        return (raw || []).map((ev) => this._normalize(ev, entity, idx));
      }));
      if (rangeKey !== this._rangeKey) return; // navigated on meanwhile: a newer request is under way
      if (this._config.show_memos) this._loadMemos();
      this._events = results.flat().filter(Boolean).sort((a, b) => a.start - b.start || a.end - b.end);
      this._status = "ready";
      this._loadedKey = rangeKey;
      this._lastFetch = Date.now();
    } catch (err) {
      if (rangeKey !== this._rangeKey) return;
      console.warn("timetree-card: fetch failed", err); // eslint-disable-line no-console
      // a failed refresh keeps the events that are already on screen
      this._status = this._loadedKey === rangeKey ? "ready" : "error";
    }
    this._render();
  }

  async _loadMemos() {
    const lists = await Promise.all(this._ttEntities().map(async (entity) => {
      try {
        const raw = await this._hass.callApi("GET", `timetree/memos/${entity}`);
        return (Array.isArray(raw) ? raw : []).map((m) => ({ ...m, entity }));
      } catch (_) { return this._memos.filter((m) => m.entity === entity); } // keep what we have
    }));
    this._memos = lists.flat().sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    this._render();
  }

  _memosHtml() {
    const c = this._config; if (!c.show_memos || !this._ttEntities().length) return "";
    const shown = this._memos.filter((m) => (!this._cal || m.entity === this._cal)
      && (!c.labels.length || (m.label && this._wanted(m.label)))
      && !(c.label_filter && this._hidden.has(m.label ? this._chipKey(m.label) : "__none")));
    const items = shown.map((m) => `<div class="memo" style="--c:${esc(safeHex(m.label && m.label.color))}">
        ${m.title || m.pinned ? `<div class="mtt"><span>${esc(m.title)}</span>${m.pinned ? `<ha-icon icon="mdi:pin"></ha-icon>` : ""}</div>` : ""}
        ${m.note ? `<div class="mn">${linkify(m.note)}</div>` : ""}
        ${Array.isArray(m.checklist) && m.checklist.length ? `<ul>${m.checklist.map((i) => `<li class="${i.checked ? "done" : ""}"><span>${esc(i.title)}</span></li>`).join("")}</ul>` : ""}</div>`).join("");
    return `<section class="memos"><div class="mh">${this._t("memos")}</div>${items ? `<div class="mg">${items}</div>` : `<div class="free">${this._t("noMemos")}</div>`}</section>`;
  }

  _range() {
    const today = toLocalDate(new Date());
    if (this._view === "today") return { start: today, end: addDays(today, 2) };
    if (this._view === "week") { const w = this._weekStart(); return { start: w, end: addDays(w, 7) }; }
    if (this._view === "month") { const g = this._gridStart(); return { start: g, end: addDays(g, 42) }; }
    return { start: today, end: addDays(today, this._config.days) };
  }

  _firstWeekday() {
    // 1 = Monday … 7 = Sunday
    const own = this._profileWeekday(); if (own) return own;
    try { const info = new Intl.Locale(this._locale() || "en").weekInfo || new Intl.Locale(this._locale() || "en").getWeekInfo?.(); if (info && info.firstDay) return info.firstDay; } catch (_) { /* ignore */ }
    return lang(this._hass) === "de" ? 1 : 7;
  }

  _profileWeekday() { return WEEKDAYS[this._hass && this._hass.locale && this._hass.locale.first_weekday] || 0; }

  _currentWeek() {
    // Monday – Sunday, unless the user picked another first weekday in their profile
    const today = toLocalDate(new Date()); const fw = (this._profileWeekday() || 1) % 7;
    return addDays(today, -((today.getDay() - fw + 7) % 7));
  }

  _weekStart() { return this._week || this._currentWeek(); }

  _shiftWeek(delta) {
    const next = addDays(this._weekStart(), delta * 7);
    this._week = delta === 0 || dayKey(next) === dayKey(this._currentWeek()) ? null : next;
    this._maybeFetch(true);
  }

  _gridStart() {
    const first = this._month; const fw = this._firstWeekday() % 7; // JS: 0 = Sunday
    const back = (first.getDay() - fw + 7) % 7;
    return addDays(first, -back);
  }

  _setView(v) {
    if (!VIEWS.includes(v) || v === this._view) return;
    this._view = v;
    try { localStorage.setItem(`${this._storageKey}:view`, v); } catch (_) { /* ignore */ }
    this._maybeFetch(true);
  }

  _shiftMonth(delta) {
    const m = this._month;
    this._month = delta === 0 ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : new Date(m.getFullYear(), m.getMonth() + delta, 1);
    this._selDay = delta === 0 ? dayKey(new Date()) : null;
    this._maybeFetch(true);
  }

  _normalize(ev, entity, idx) {
    const s = parseHaDate(ev.start); const e = parseHaDate(ev.end);
    if (!s || !e || !validDate(s.dt) || !validDate(e.dt)) return null; // never let one bad event break the card
    const entityColor = safeHex(this._config.colors && this._config.colors[idx], PALETTE[idx % PALETTE.length]);
    const label = ev.label && ev.label.id !== undefined ? { id: ev.label.id, name: ev.label.name, color: safeHex(ev.label.color) } : null;
    const st = this._hass.states[entity];
    return {
      entity, entityName: (st && st.attributes && st.attributes.friendly_name) || entity,
      color: (label && label.color) || entityColor, label,
      allDay: s.allDay, start: s.dt, end: e.dt,
      summary: ev.summary || "", location: ev.location || "", description: ev.description || "", uid: ev.uid || "",
      people: (Array.isArray(ev.people) ? ev.people : []).filter((p) => p && p.id && p.name), recurring: ev.recurring !== false,
      reminders: (Array.isArray(ev.reminders) ? ev.reminders : []).filter((m) => Number.isInteger(m)),
      media: Number.isInteger(ev.media_count) && ev.media_count > 0 ? ev.media_count : 0,
    };
  }

  /* ---------- formatting ---------- */

  _t(key, ...args) { const v = (STRINGS[lang(this._hass)] || STRINGS.en)[key]; return typeof v === "function" ? v(...args) : v; }
  _locale() { return (this._hass && this._hass.locale && this._hass.locale.language) || (this._hass && this._hass.language) || undefined; }
  _fmtTime(d) { return new Intl.DateTimeFormat(this._locale(), { hour: "2-digit", minute: "2-digit" }).format(d); }
  _fmtDay(d) { return new Intl.DateTimeFormat(this._locale(), { weekday: "short", day: "numeric", month: "short" }).format(d); }
  _fmtLong(d) { return new Intl.DateTimeFormat(this._locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d); }

  _relDay(d, today) {
    if (!this._config.relative_days) return "";
    const diff = Math.round((toLocalDate(d) - today) / 86400000);
    if (diff === 0) return this._t("today"); if (diff === 1) return this._t("tomorrow"); if (diff === -1) return this._t("yesterday");
    return "";
  }

  _duration(e) {
    if (e.allDay) { const n = Math.round((e.end - e.start) / 86400000); return n <= 1 ? this._t("day") : this._t("days", n); }
    const m = Math.round((e.end - e.start) / 60000);
    if (m < 60) return this._t("minutes", m);
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${this._t("hours", h)} ${this._t("minutes", r)}` : this._t("hours", h);
  }

  /* ---------- filtering ---------- */

  // TimeTree numbers the labels of every calendar from 1. On a card with several
  // calendars only the name tells which labels belong together.
  _chipKey(label) {
    return (this._config.entities || []).length > 1 ? `n:${String(label.name).trim().toLowerCase()}` : labelKey(label.id);
  }

  // The `labels` option holds numbers, on cards with several calendars also names.
  _wanted(label) { return this._config.labels.includes(labelKey(label.id)) || this._config.labels.includes(this._chipKey(label)); }

  // Labels for the chip bar: of the chosen calendar, else of all of them.
  _chipLabels() {
    const c = this._config; const out = new Map();
    for (const entity of this._cal ? [this._cal] : c.entities || []) {
      for (const l of labelsOf(this._hass, [entity])) {
        if (c.labels && c.labels.length && !this._wanted(l)) continue;
        const key = this._chipKey(l); if (!out.has(key)) out.set(key, { key, name: l.name, color: l.color });
      }
    }
    return [...out.values()];
  }

  _entityName(id) {
    const st = this._hass && this._hass.states[id];
    return (st && st.attributes.friendly_name) || id;
  }

  _visible(events) {
    const c = this._config;
    let out = events;
    if (c.labels && c.labels.length) out = out.filter((e) => e.label && this._wanted(e.label));
    if (c.label_filter && this._hidden.size) out = out.filter((e) => !this._hidden.has(e.label ? this._chipKey(e.label) : "__none"));
    if (this._cal) out = out.filter((e) => e.entity === this._cal);
    if (c.person_filter && this._person) out = out.filter((e) => e.people.some((p) => p.id === this._person));
    return out;
  }

  /* ---------- rendering ---------- */

  _rowHtml(e, now) {
    const c = this._config; const t = (k, ...a) => this._t(k, ...a);
    const tappable = c.tap_action !== "none";
    const running = e.start <= now && e.end > now; const past = e.end <= now;
    const timeHtml = e.allDay ? `<div class="time">${t("allDay")}</div>`
      : `<div class="time">${running ? `<strong>${t("now")}</strong>` : this._fmtTime(e.start)}<span class="end">${t("until")} ${this._fmtTime(e.end)}</span></div>`;
    const loc = c.show_location && e.location ? `<div class="meta"><ha-icon icon="mdi:map-marker-outline"></ha-icon><span>${esc(e.location)}</span></div>` : "";
    const tag = c.show_label && e.label ? `<div class="tag" style="--c:${esc(e.label.color)}"><span class="sw"></span>${esc(e.label.name)}</div>` : "";
    const desc = c.show_description && e.description ? `<div class="desc">${esc(e.description)}</div>` : "";
    const media = e.media ? `<div class="meta"><ha-icon icon="mdi:image-multiple-outline"></ha-icon><span>${esc(t("photos", e.media))}</span></div>` : "";
    const i = this._shown.push(e) - 1;
    return `<div class="event${running ? " running" : ""}${past ? " past" : ""}${tappable ? " tappable" : ""}" data-i="${i}" ${tappable ? 'role="button" tabindex="0"' : ""}>
        ${timeHtml}<div class="dot" style="--dot:${esc(e.color)}"></div>
        <div class="main"><div class="summary">${esc(e.summary)}</div>${loc}${media}${tag}${desc}</div></div>`;
  }

  _onDay(events, day) {
    // occurrences overlapping the local day, all-day first
    const start = day; const end = addDays(day, 1);
    return events.filter((e) => e.start < end && e.end > start)
      .sort((a, b) => (a.allDay === b.allDay ? a.start - b.start : a.allDay ? -1 : 1));
  }

  _addBtn(date) {
    if (!this._creatable().length) return "";
    return `<button class="addbtn small" data-add="${dayKey(date)}" aria-label="${esc(this._t("addOn", this._fmtDay(date)))}"><ha-icon icon="mdi:plus"></ha-icon></button>`;
  }

  _dayHeadHtml(date, today, add = false) {
    const rel = this._relDay(date, today);
    return `<div class="day-head">${rel ? `<span class="rel">${rel}</span>` : ""}<span>${this._fmtDay(date)}</span>${this._wxHtml(date)}${add ? this._addBtn(date) : ""}</div>`;
  }

  _agendaHtml(events, now, today) {
    const c = this._config; const t = (k, ...a) => this._t(k, ...a);
    events = events.filter((e) => e.end > now);
    const total = events.length;
    events = events.slice(0, c.max_events);
    if (!events.length) return this._emptyHtml();
    const groups = new Map();
    for (const e of events) {
      const d = e.allDay ? e.start : toLocalDate(e.start); const k = dayKey(d);
      if (!groups.has(k)) groups.set(k, { date: d, items: [] });
      groups.get(k).items.push(e);
    }
    for (const g of groups.values()) g.items.sort((a, b) => (a.allDay === b.allDay ? a.start - b.start : a.allDay ? -1 : 1));
    const dayHtml = [...groups.values()].map((g) =>
      `<section class="day${dayKey(g.date) === dayKey(today) ? " today" : ""}">${this._dayHeadHtml(g.date, today)}${g.items.map((e) => this._rowHtml(e, now)).join("")}</section>`);
    this._count = events.length;
    return `<div class="days">${dayHtml.join("")}</div>${total > events.length ? `<div class="more">${t("more", total - events.length)}</div>` : ""}`;
  }

  _todayHtml(events, now, today) {
    const t = (k, ...a) => this._t(k, ...a);
    let count = 0;
    const cols = [today, addDays(today, 1)].map((day, n) => {
      const items = this._onDay(events, day); count += items.length;
      const rows = items.length ? items.map((e) => this._rowHtml(e, now)).join("") : `<div class="free">${t("free")}</div>`;
      return `<section class="day${n === 0 ? " today" : ""}">${this._dayHeadHtml(day, today, true)}${rows}</section>`;
    });
    this._count = count;
    return `<div class="tt2">${cols.join("")}</div>`;
  }

  _weekHtml(events, now, today) {
    const t = (k, ...a) => this._t(k, ...a);
    const start = this._weekStart(); const end = addDays(start, 7); const last = addDays(start, 6);
    const locale = this._locale();
    const mFmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const title = start.getMonth() === last.getMonth() ? mFmt.format(start)
      : mFmt.formatRange ? mFmt.formatRange(start, last) : `${mFmt.format(start)} – ${mFmt.format(last)}`;
    const nav = `<div class="mnav"><button class="nav" data-w="-1" aria-label="${t("prevWeek")}">‹</button><div class="mt">${esc(title)}</div>
        ${dayKey(start) === dayKey(this._currentWeek()) ? "" : `<button data-w="0">${t("goToday")}</button>`}<button class="nav" data-w="1" aria-label="${t("nextWeek")}">›</button></div>`;
    if (this._status === "error") return nav + this._errorHtml();
    const wdFmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const colOf = (d) => Math.round((toLocalDate(d) - start) / 86400000); // rounding absorbs DST days

    // every event becomes one bar from its first to its last visible day
    const bars = events.map((e) => {
      const lastMoment = e.end > e.start ? new Date(e.end.getTime() - 1) : e.start;
      return { e, a: colOf(e.start), z: colOf(lastMoment) };
    }).filter((b) => b.a < 7 && b.z >= 0);
    for (const b of bars) { b.from = b.a < 0; b.to = b.z > 6; b.solid = b.e.allDay || b.z > b.a; b.a = Math.max(0, b.a); b.z = Math.min(6, b.z); }
    // whole-day and multi-day bars on top, then by time; each takes the first free row
    bars.sort((x, y) => (y.solid - x.solid) || (x.a - y.a) || (x.solid ? y.z - x.z : 0) || (x.e.start - y.e.start) || (x.e.end - y.e.end));
    const rows = []; // rows[n][col] = taken
    for (const b of bars) {
      let n = 0;
      const taken = (row) => { for (let c = b.a; c <= b.z; c++) if (row[c]) return true; return false; };
      while (rows[n] && taken(rows[n])) n++;
      rows[n] = rows[n] || [];
      for (let c = b.a; c <= b.z; c++) rows[n][c] = true;
      b.row = n;
    }
    // reading and tab order: day by day
    bars.sort((x, y) => (x.a - y.a) || (x.row - y.row));

    const tappable = this._config.tap_action !== "none";
    let cols = ""; let heads = "";
    const can = this._creatable().length > 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i); const isToday = dayKey(d) === dayKey(today); const at = `grid-column:${i + 1}`;
      cols += `<div class="col${i === 0 ? " first" : ""}${isToday ? " today" : ""}${can ? " can" : ""}"${can ? ` data-day-add="${dayKey(d)}"` : ""} style="${at}"></div>`;
      heads += `<div class="dh${isToday ? " today" : ""}${can ? " can" : ""}" style="${at}"${isToday ? ' aria-current="date"' : ""}${can ? ` role="button" tabindex="0" data-add="${dayKey(d)}"` : ""} aria-label="${esc(can ? t("addOn", this._fmtLong(d)) : this._fmtLong(d))}"><span class="w">${esc(wdFmt.format(d))}</span><span class="n">${d.getDate()}</span>${this._wxHtml(d)}</div>`;
    }
    const barHtml = bars.map((b) => {
      const { e } = b; const i = this._shown.push(e) - 1;
      const time = e.allDay ? "" : this._fmtTime(e.start);
      const aria = `${e.summary}, ${this._fmtDay(e.start)}, ${e.allDay ? t("allDay") : `${time} ${t("until")} ${this._fmtTime(e.end)}`}`;
      const movable = !e.recurring && this._editable(e);
      return `<div class="wbar${movable ? " movable" : ""}${b.solid ? " solid" : ""}${b.from ? " from" : ""}${b.to ? " to" : ""}${e.end <= now ? " past" : ""}${tappable ? " tappable" : ""}" data-i="${i}" ${tappable ? 'role="button" tabindex="0"' : ""}
        style="--c:${esc(e.color)};--ct:${textOn(e.color)};grid-column:${b.a + 1}/${b.z + 2};grid-row:${b.row + 2}" title="${esc(e.summary)}" aria-label="${esc(aria)}">${
          time && !b.solid ? `<span class="wt">${esc(time)}</span>` : ""}<span class="ws">${time && b.solid && !b.from ? `${esc(time)} ` : ""}${esc(e.summary)}</span></div>`;
    }).join("");
    this._count = bars.length;
    return `${nav}
      <div class="week" style="grid-template-rows:repeat(${rows.length + 2},auto)">${cols}${heads}${barHtml}<div class="fill"></div></div>`;
  }

  _monthHtml(events, now, today) {
    const t = (k, ...a) => this._t(k, ...a);
    const start = this._gridStart(); const month = this._month.getMonth();
    const locale = this._locale();
    const wdFmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(this._month);
    const inMonthToday = today.getMonth() === month && today.getFullYear() === this._month.getFullYear();
    const nav = `<div class="mnav"><button class="nav" data-m="-1" aria-label="${t("prev")}">‹</button><div class="mt">${esc(title)}</div>
        ${inMonthToday ? "" : `<button data-m="0">${t("goToday")}</button>`}<button class="nav" data-m="1" aria-label="${t("next")}">›</button></div>`;
    if (this._status === "error") return nav + this._errorHtml();
    if (!this._selDay) this._selDay = dayKey(inMonthToday ? today : this._month);
    const head = [...Array(7)].map((_, i) => `<div class="wd">${esc(wdFmt.format(addDays(start, i)))}</div>`).join("");
    const daysInMonth = new Date(this._month.getFullYear(), month + 1, 0).getDate();
    const weeks = Math.ceil((Math.round((this._month - start) / 86400000) + daysInMonth) / 7);
    let cells = ""; let selDate = null;
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i); const k = dayKey(d);
      const items = this._onDay(events, d);
      if (k === this._selDay) selDate = d;
      const pills = items.slice(0, 3).map((e) => `<div class="pill" style="--c:${esc(e.color)}">${e.allDay ? "" : `${this._fmtTime(e.start)} `}${esc(e.summary)}</div>`).join("");
      const dots = items.slice(0, 4).map((e) => `<i style="--c:${esc(e.color)}"></i>`).join("");
      cells += `<button class="cell${d.getMonth() !== month ? " out" : ""}${k === dayKey(today) ? " today" : ""}${k === this._selDay ? " sel" : ""}" data-day="${k}" aria-label="${esc(this._fmtLong(d))}">
        <span class="n">${d.getDate()}</span>${pills}${items.length > 3 ? `<span class="more-n">+${items.length - 3}</span>` : ""}<span class="dots">${dots}</span></button>`;
    }
    const monthEvents = events.filter((e) => e.start < addDays(new Date(this._month.getFullYear(), month + 1, 1), 0) && e.end > this._month);
    this._count = monthEvents.length;
    let detail = "";
    if (selDate) {
      const items = this._onDay(events, selDate);
      detail = `<section class="day">${this._dayHeadHtml(selDate, today, true)}${items.length ? items.map((e) => this._rowHtml(e, now)).join("") : `<div class="free">${t("free")}</div>`}</section>`;
    }
    return `${nav}
      <div class="grid">${head}${cells}</div>${detail}`;
  }

  _errorHtml() { return `<div class="state error"><ha-icon icon="mdi:cloud-off-outline"></ha-icon>${this._t("error")}</div>`; }

  _emptyHtml() {
    const c = this._config; const t = (k, ...a) => this._t(k, ...a);
    return `<div class="state"><ha-icon icon="mdi:calendar-check"></ha-icon>${esc(c.empty_text) || t("noEvents")}</div>`;
  }

  _render() {
    if (!this._config) return;
    const c = this._config; const now = new Date(); const today = toLocalDate(now); const t = (k, ...a) => this._t(k, ...a);

    let events = this._events;
    if (!c.show_all_day) events = events.filter((e) => !e.allDay);
    events = this._visible(events);

    const title = c.title || t("title");
    const accentColor = safeCssColor(c.accent_color);
    const accent = accentColor ? `--timetree-accent:${esc(accentColor)};` : "";
    const layoutClass = `layout-${c.layout === "columns" ? "columns" : c.layout === "list" ? "list" : "auto"}`;
    const iconHtml = c.show_icon
      ? `<div class="icon">${c.icon ? `<ha-icon icon="${esc(c.icon)}"></ha-icon>`
        : `<img src="/timetree_static/icon.png" alt="" onerror="this.replaceWith(Object.assign(document.createElement('ha-icon'),{icon:'mdi:calendar-heart'}))">`}</div>` : "";

    // chip bar
    let chips = "";
    // One value at a time: a tap shows only this one, another tap shows all again.
    const single = (attr, all, items, chosen, hint, face) => `<div class="chips" role="group">${[["", all], ...items].map(([id, name]) => {
      const on = (chosen || "") === id;
      return `<button class="chip single${on ? " on" : ""}" aria-pressed="${on}" data-${attr}="${esc(id)}"${id ? ` title="${esc(t(hint, name))}"` : ""}>${id ? face(name) : ""}${esc(name)}</button>`;
    }).join("")}</div>`;
    if (c.calendar_filter && (c.entities || []).length > 1) {
      chips += single("cal", t("allCalendars"), c.entities.map((id) => [id, this._entityName(id)]), this._cal, "onlyCalendar", () => `<ha-icon icon="mdi:calendar-blank-outline"></ha-icon>`);
    }
    if (c.label_filter) {
      const labels = this._chipLabels();
      const hasUnlabeled = this._events.some((e) => !e.label && (!this._cal || e.entity === this._cal));
      if (labels.length) {
        const allOn = this._hidden.size === 0;
        chips += `<div class="chips">
          <button class="chip all ${allOn ? "on" : ""}" data-key="__all"><span class="sw"></span>${t("allLabels")}</button>
          ${labels.map((l) => `<button class="chip ${this._hidden.has(l.key) ? "off" : "on"}" style="--c:${esc(l.color)}" data-key="${esc(l.key)}"><span class="sw"></span>${esc(l.name)}</button>`).join("")}
          ${hasUnlabeled && !(c.labels && c.labels.length) ? `<button class="chip ${this._hidden.has("__none") ? "off" : "on"}" style="--c:#9e9e9e" data-key="__none"><span class="sw"></span>${t("noLabel")}</button>` : ""}
        </div>`;
      }
    }

    if (c.person_filter) {
      const people = new Map();
      for (const id of this._ttEntities().filter((x) => !this._cal || x === this._cal)) for (const p of this._hass.states[id].attributes.people || []) if (p && p.id && p.name) people.set(p.id, p.name);
      if (people.size > 1) chips += single("person", t("everyone"), [...people], this._person, "onlyPerson", (name) => `<span class="av">${esc([...name][0].toUpperCase())}</span>`);
    }

    const tabs = c.tabs
      ? `<div class="tabs" role="tablist">${[["agenda", "viewAgenda"], ["today", "viewToday"], ["week", "viewWeek"], ["month", "viewMonth"]].map(([v, k]) =>
        `<button class="tab${this._view === v ? " on" : ""}" role="tab" aria-selected="${this._view === v}" data-view="${v}"><span class="long">${t(k)}</span><span class="short">${t(k + "Short")}</span></button>`).join("")}</div>` : "";

    const before = this._shown || [];
    this._shown = []; this._count = 0;
    let body = "";
    if (this._status === "missing") body = `<div class="state error"><ha-icon icon="mdi:calendar-alert"></ha-icon>${t("missing")}</div>`;
    else if (this._status === "error" && this._view !== "month" && this._view !== "week") body = this._errorHtml();
    else if (this._status === "loading" && this._view !== "month" && this._view !== "week") body = `<div class="state"><ha-circular-progress indeterminate size="small"></ha-circular-progress>${t("loading")}</div>`;
    else if (this._view === "today") body = this._todayHtml(events, now, today);
    else if (this._view === "week") body = this._weekHtml(events, now, today);
    else if (this._view === "month") body = this._monthHtml(events, now, today);
    else body = this._agendaHtml(events, now, today);

    const header = c.show_header
      ? `<div class="header">${iconHtml}<div style="min-width:0"><div class="title">${esc(title)}</div></div><div class="spacer"></div>${this._syncHtml(now)}${this._count ? `<div class="count">${this._count}</div>` : ""}${
        this._creatable().length ? `<button class="addbtn" data-add="" aria-label="${esc(t("add"))}" title="${esc(t("add"))}"><ha-icon icon="mdi:plus"></ha-icon></button>` : ""}</div>` : "";

    // Build the skeleton once and only replace the parts whose markup changed,
    // so an open dialog is never torn down by an unrelated re-render.
    if (!this._card) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><button class="ny" type="button" hidden></button><div class="main"></div><div class="nyover"></div></ha-card>`;
      this._card = this.shadowRoot.querySelector("ha-card");
      this._card.querySelector(".ny").addEventListener("click", () => this._nyShow(8, ""));
      this._mainEl = this._card.querySelector(".main");
      this._mainEl.addEventListener("pointerdown", () => {
        // a tap brings the calendar back, and does nothing else
        if (!this._card.querySelector(".nyover").classList.contains("night")) return;
        this._nyClear();
        const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 600);
      }, { capture: true });
      this._mainHtml = this._dlgHtml = null;
    }
    const cls = `${layoutClass}${c.compact ? " compact" : ""} view-${this._view}`;
    if (this._card.className !== cls) this._card.className = cls;
    if ((this._card.getAttribute("style") || "") !== accent) this._card.setAttribute("style", accent);

    const mainHtml = `${header}${tabs}${chips}<div class="body">${body}${this._status === "missing" ? "" : this._memosHtml()}</div>`;
    // while an event is being moved the week must stay as it is
    if (mainHtml !== this._mainHtml && !(this._drag && this._drag.active)) {
      this._mainHtml = mainHtml;
      const focused = this.shadowRoot.activeElement;
      this._mainEl.innerHTML = mainHtml;
      this._wireMain();
      if (focused) this._restoreFocus(focused, before);
    }
    this._renderDialog(now);
  }

  _restoreFocus(old, before) {
    // new markup, same control: keyboard users stay where they were
    let el = null;
    if (old.dataset.i !== undefined) {
      const e = before[Number(old.dataset.i)];
      const i = e ? this._shown.findIndex((x) => x.entity === e.entity && x.uid === e.uid && +x.start === +e.start) : -1;
      if (i >= 0) el = this._mainEl.querySelector(`[data-i="${i}"]`);
    } else if (old.classList.contains("refresh")) el = this._mainEl.querySelector(".refresh");
    else {
      for (const k of ["w", "m", "view", "key", "day", "add", "person", "cal"]) {
        if (old.dataset[k] === undefined) continue;
        el = [...this._mainEl.querySelectorAll(`[data-${k}]`)].find((x) => x.dataset[k] === old.dataset[k])
          // "Today" disappears once it was used
          || (old.dataset[k] === "0" ? this._mainEl.querySelector(`[data-${k}="1"]`) : null);
        break;
      }
    }
    if (el) el.focus({ preventScroll: true });
  }

  _ttEntities() {
    return (this._config.entities || []).filter((e) => isTimeTree(this._hass, e));
  }

  _lastSync() {
    // the oldest sync of all shown TimeTree calendars
    let oldest = null;
    for (const e of this._ttEntities()) {
      const raw = this._hass.states[e].attributes.last_sync;
      const d = raw ? new Date(raw) : null;
      if (d && !isNaN(d) && (!oldest || d < oldest)) oldest = d;
    }
    return oldest;
  }

  _syncHtml(now) {
    if (!this._config.show_sync || !this._hass || !this._ttEntities().length) return "";
    const t = (k, ...a) => this._t(k, ...a);
    const last = this._lastSync();
    let ago = "";
    if (last) {
      const mins = Math.max(0, Math.round((now - last) / 60000));
      const rtf = new Intl.RelativeTimeFormat(this._locale(), { numeric: "auto", style: "short" });
      ago = mins < 1 ? t("justNow") : mins < 60 ? rtf.format(-mins, "minute") : rtf.format(-Math.round(mins / 60), "hour");
    }
    const title = last ? t("syncedTitle", `${this._fmtLong(last)}, ${this._fmtTime(last)}`) : t("refresh");
    return `<div class="sync${this._refreshing ? " spin" : ""}" title="${esc(title)}"><span class="ago">${esc(ago)}</span>
      <button class="refresh" aria-label="${esc(t("refresh"))}" ${this._refreshing ? "disabled" : ""}><ha-icon icon="mdi:refresh"></ha-icon></button></div>`;
  }

  async _refresh() {
    const entities = this._ttEntities();
    if (!entities.length || this._refreshing) return;
    this._refreshing = true;
    this._render();
    clearTimeout(this._refreshTimer);
    // stop spinning when the calendars report a new sync (see set hass) or after 20 s
    this._refreshTimer = setTimeout(() => { this._refreshing = false; this._render(); }, 20000);
    try {
      await this._hass.callService("homeassistant", "update_entity", { entity_id: entities });
    } catch (err) {
      console.warn("timetree-card: refresh failed", err); // eslint-disable-line no-console
      this._refreshing = false; clearTimeout(this._refreshTimer); this._render();
    }
  }

  _renderDialog(now) {
    const html = this._dialogHtml(now);
    if (html === this._dlgHtml) return;
    const opening = !this._dlgHtml && html;
    this._dlgHtml = html;
    const current = this._dlgEl ? this._dlgEl.querySelector(".backdrop") : null;
    if (current && html) {
      // Same sheet, new content (e.g. comments arrived): swap only the inner
      // part so the frame, its animation and the scroll position stay put.
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      const nextSheet = tpl.content.querySelector(".sheet");
      const sheet = current.querySelector(".sheet");
      sheet.setAttribute("style", nextSheet.getAttribute("style") || "");
      const act = this._portal.shadowRoot.activeElement; const id = act && act.id;
      sheet.querySelector(".inner").replaceWith(nextSheet.querySelector(".inner"));
      this._wireDialog(current);
      if (id) { const el = sheet.querySelector(`#${id}`); if (el && !el.disabled) el.focus({ preventScroll: true }); }
      return;
    }
    if (!html) { this._removePortal(); return; }
    this._ensurePortal();
    this._dlgEl.innerHTML = html;
    const bd = this._dlgEl.querySelector(".backdrop");
    if (opening) bd.classList.add("anim");
    bd.addEventListener("click", (ev) => { if (ev.target === bd && !this._typed()) this._closeDialog(); });
    this._wireDialog(bd);
    if (!this._escHandler) {
      this._escHandler = (ev) => { if (ev.key === "Escape" && !this._typed()) this._closeDialog(); };
      window.addEventListener("keydown", this._escHandler);
    }
  }

  _ensurePortal() {
    if (!this._portal) {
      const host = document.createElement("div");
      host.className = "timetree-card-dialog";
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${STYLE}${PORTAL_STYLE}</style><div class="dlg"></div>`;
      document.body.appendChild(host);
      this._portal = host;
      this._dlgEl = root.querySelector(".dlg");
      const touch = () => { this._touched = Date.now(); };
      host.addEventListener("pointerdown", touch); host.addEventListener("keydown", touch);
    }
    // native date and time pickers follow the theme, not the operating system
    this._portal.style.colorScheme = this._hass && this._hass.themes && this._hass.themes.darkMode ? "dark" : "light";
    const accent = safeCssColor(this._config && this._config.accent_color);
    if (accent) this._portal.style.setProperty("--timetree-accent", accent);
    else this._portal.style.removeProperty("--timetree-accent");
  }

  _removePortal() {
    if (this._escHandler) window.removeEventListener("keydown", this._escHandler);
    this._escHandler = null;
    if (this._portal) this._portal.remove();
    this._portal = this._dlgEl = null;
  }

  _wireDialog(bd) {
    const x = bd.querySelector(".x"); if (x) x.addEventListener("click", () => this._closeDialog());
    const edit = bd.querySelector("#tt-edit"); if (edit) edit.addEventListener("click", () => this._editEvent(this._open));
    if (this._form) this._wireForm(bd); else this._wireComment(bd);
  }

  _wireMain() {
    this.shadowRoot.querySelectorAll(".tappable").forEach((el) => {
      const open = () => this._tap(this._shown[Number(el.dataset.i)]);
      el.addEventListener("click", open);
      el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } });
    });
    const rb = this.shadowRoot.querySelector(".sync .refresh");
    if (rb) rb.addEventListener("click", (ev) => { ev.stopPropagation(); this._refresh(); });
    this.shadowRoot.querySelectorAll(".chip[data-key]").forEach((el) => el.addEventListener("click", () => this._toggleChip(el.dataset.key)));
    const week = this.shadowRoot.querySelector(".week"); if (week) this._wireDrag(week);
    this.shadowRoot.querySelectorAll("[data-person]").forEach((el) => el.addEventListener("click", () => {
      this._person = el.dataset.person && el.dataset.person !== this._person ? el.dataset.person : null; this._render();
    }));
    this.shadowRoot.querySelectorAll("[data-cal]").forEach((el) => el.addEventListener("click", () => {
      this._cal = el.dataset.cal && el.dataset.cal !== this._cal ? el.dataset.cal : null;
      this._person = null; // someone else may not be in this calendar at all
      this._render();
    }));
    this.shadowRoot.querySelectorAll("[data-add]").forEach((el) => {
      const add = (ev) => { ev.stopPropagation(); this._newEvent(el.dataset.add); };
      el.addEventListener("click", add);
      if (el.tagName !== "BUTTON") el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); add(ev); } });
    });
    this.shadowRoot.querySelectorAll("[data-day-add]").forEach((el) => el.addEventListener("click", () => this._newEvent(el.dataset.dayAdd)));
    this.shadowRoot.querySelectorAll(".tab").forEach((el) => el.addEventListener("click", () => this._setView(el.dataset.view)));
    this.shadowRoot.querySelectorAll(".mnav button[data-m]").forEach((el) => el.addEventListener("click", () => this._shiftMonth(Number(el.dataset.m))));
    this.shadowRoot.querySelectorAll(".mnav button[data-w]").forEach((el) => el.addEventListener("click", () => this._shiftWeek(Number(el.dataset.w))));
    this.shadowRoot.querySelectorAll(".cell").forEach((el) => el.addEventListener("click", () => { this._selDay = el.dataset.day; this._render(); }));
  }

  _toggleChip(key) {
    if (key === "__all") this._hidden.clear();
    else if (this._hidden.has(key)) this._hidden.delete(key); else this._hidden.add(key);
    this._saveHidden(); this._render();
  }

  _tap(e) {
    if (!e) return;
    if (this._config.tap_action === "more-info") {
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: e.entity } }));
      return;
    }
    if (this._config.tap_action === "dialog") { this._open = e; this._render(); this._loadComments(e); }
  }

  async _loadComments(e) {
    if (!this._config.show_comments || !e.uid || !isTimeTree(this._hass, e.entity)) return;
    const key = `${e.entity}|${e.uid}`;
    const cached = this._comments.get(key);
    if (cached && (cached.status === "loading" || Date.now() - cached.at < 60000)) return;
    this._comments.set(key, { status: "loading", items: cached ? cached.items : [], at: Date.now() });
    this._render();
    let next;
    try {
      const items = await this._hass.callApi("GET", `timetree/comments/${e.entity}?uid=${encodeURIComponent(e.uid)}`);
      next = { status: "ready", items: Array.isArray(items) ? items : [], at: Date.now() };
    } catch (_) {
      next = { status: "error", items: [], at: Date.now() };
    }
    this._comments.set(key, next);
    if (this._open && this._open.uid === e.uid) this._render();
  }

  _commentsHtml(e) {
    if (!this._config.show_comments || !e.uid || !isTimeTree(this._hass, e.entity)) return null;
    const t = (k, ...a) => this._t(k, ...a);
    const state = this._comments.get(`${e.entity}|${e.uid}`);
    if (!state) return null;
    if (state.status === "loading" && !state.items.length) return ["mdi:comment-outline", t("comments"), `<span class="k">${t("commentsLoading")}</span>`];
    if (state.status === "error") return null; // stay quiet – the event itself is fine
    if (!state.items.length) return null;
    const fmt = new Intl.DateTimeFormat(this._locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const list = state.items.map((c) => {
      const created = c.created_at ? new Date(c.created_at) : null;
      const when = validDate(created) ? fmt.format(created) : "";
      const who = [c.author ? `<b>${esc(c.author)}</b>` : "", esc(when)].filter(Boolean).join(" · ");
      return `<div class="c">${who ? `<div class="who">${who}</div>` : ""}<div class="txt">${linkify(c.content)}</div></div>`;
    }).join("");
    return ["mdi:comment-text-multiple-outline", `${t("comments")} (${state.items.length})`, `<div class="cm">${list}</div>`];
  }

  _typed() { return !!((this._form && this._form.dirty) || (this._draft && this._draft.text.trim())); }

  _closeDialog() {
    if ((this._form && this._form.busy) || (this._draft && this._draft.busy)) return;
    // back from editing to the comment someone had started
    const back = this._form && this._draft && this._draft.text.trim() ? this._form.from : null;
    if (!back) this._draft = null;
    this._form = null; this._open = back || null; this._render();
  }

  /* ---------- moving events in the week ---------- */

  _wireDrag(week) {
    // Mouse: drag. Touch: hold, then drag – so that swiping still scrolls.
    // iOS only honours this if it is in place before the finger comes down.
    week.addEventListener("touchmove", (t) => { if (this._drag && this._drag.active) t.preventDefault(); }, { passive: false });
    week.querySelectorAll(".wbar.movable").forEach((bar) => bar.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.ctrlKey || !ev.isPrimary) return;
      this._endDrag(); // one that never got its end
      const box = week.getBoundingClientRect();
      const colAt = (x) => Math.max(0, Math.min(6, Math.floor(((x - box.left) / box.width) * 7)));
      const d = { week, bar, e: this._shown[Number(bar.dataset.i)], x: ev.clientX, y: ev.clientY, col: colAt(ev.clientX), by: 0, active: false, id: ev.pointerId };
      const lift = () => { if (this._drag !== d) return; d.active = true; week.classList.add("dragging"); bar.classList.add("lifted"); if (ev.pointerType !== "mouse" && navigator.vibrate) navigator.vibrate(15); };
      d.move = (m) => {
        if (m.pointerId !== d.id) return;
        if (ev.pointerType === "mouse" && m.buttons === 0) { this._endDrag(); return; } // released outside
        const far = Math.hypot(m.clientX - d.x, m.clientY - d.y);
        if (!d.active) {
          if (ev.pointerType === "mouse" ? far > 6 : false) lift(); else { if (far > 10) this._endDrag(); return; }
        }
        // the distance counts, not the border next to the pointer
        d.by = Math.max(-d.col, Math.min(6 - d.col, Math.round(((m.clientX - d.x) / box.width) * 7)));
        bar.style.transform = `translateX(${(d.by * box.width) / 7}px) scale(1.03)`;
        week.querySelectorAll(".col").forEach((c, i) => c.classList.toggle("drop", i === d.col + d.by && d.by !== 0));
      };
      d.up = (m) => {
        if (m.pointerId !== d.id) return;
        const { active, by, e } = d;
        this._endDrag();
        if (!active) return;
        // the click that follows belongs to the drag, not to the event
        const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 50);
        if (by) this._moveEvent(e, this._shifted(e, by));
      };
      d.cancel = (m) => { if (m.pointerId === d.id) this._endDrag(); };
      d.key = (k) => { if (k.key === "Escape") this._endDrag(); };
      d.menu = (m) => { if (ev.pointerType === "mouse") this._endDrag(); else m.preventDefault(); };
      d.blur = () => this._endDrag();
      if (ev.pointerType !== "mouse") d.timer = setTimeout(lift, 400);
      window.addEventListener("contextmenu", d.menu); window.addEventListener("blur", d.blur);
      window.addEventListener("pointermove", d.move); window.addEventListener("pointerup", d.up); window.addEventListener("pointercancel", d.cancel);
      window.addEventListener("keydown", d.key);
      this._drag = d;
    }));
  }

  _endDrag() {
    const d = this._drag; if (!d) return;
    this._drag = null; clearTimeout(d.timer);
    window.removeEventListener("pointermove", d.move); window.removeEventListener("pointerup", d.up); window.removeEventListener("pointercancel", d.cancel);
    window.removeEventListener("keydown", d.key); window.removeEventListener("contextmenu", d.menu); window.removeEventListener("blur", d.blur);
    d.week.classList.remove("dragging"); d.bar.classList.remove("lifted"); d.bar.style.transform = "";
    d.week.querySelectorAll(".col.drop").forEach((c) => c.classList.remove("drop"));
    if (d.active && this.isConnected) this._render(); // whatever changed meanwhile
  }

  // Same time of day on another day, also across a change to or from summer time.
  _shifted(e, days) {
    const on = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + days, x.getHours(), x.getMinutes());
    const start = on(e.start); let end = on(e.end);
    if (!e.allDay && end <= start) end = new Date(start.getTime() + (e.end - e.start)); // the hour that is skipped in spring
    return { start, end };
  }

  async _moveEvent(e, to, undo = false) {
    const data = e.allDay ? { start_date: dayKey(to.start), end_date: dayKey(to.end) } : { start_date_time: isoLocal(to.start), end_date_time: isoLocal(to.end) };
    // show it at the new place at once
    this._events = this._events.map((x) => (x.entity === e.entity && x.uid === e.uid ? { ...x, ...to } : x)).sort((a, b) => a.start - b.start || a.end - b.end);
    this._render();
    try {
      await this._hass.callService("timetree", "update_event", { entity_id: e.entity, uid: e.uid, ...data }, undefined, false);
      const moved = { ...e, ...to };
      this._notify(this._t("moved", this._fmtDay(to.start)), undo ? null : { text: this._t("undo"), action: () => this._moveEvent(moved, { start: e.start, end: e.end }, true) });
    } catch (err) {
      this._notify(this._failure(err).text);
    }
    await this._maybeFetch(true);
  }

  _notify(message, action) {
    this.dispatchEvent(new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: action ? { message, action, duration: 8000 } : { message } }));
  }

  // Without an answer from Home Assistant, or from TimeTree behind it, a change
  // may have been saved. Sending it again could do it twice.
  _failure(err) {
    const answered = err && typeof err.code === "string" && err.code !== "timeout";
    return { unsure: !answered || err.translation_key === "write_uncertain",
      text: answered ? String(err.message || this._t("failed")).replace(/^Validation error: /, "") : this._t("unsure") };
  }

  /* ---------- comments ---------- */

  _canComment(e) { return this._config.show_comments && this._editable(e); }

  _commentHtml(e) {
    if (!this._canComment(e)) return "";
    const d = this._draft; const off = d && d.busy ? " disabled" : "";
    return `<form class="cmt"><textarea id="tt-comment" rows="1" maxlength="4000" placeholder="${esc(this._t("write"))}" aria-label="${esc(this._t("write"))}"${off}></textarea>
      <button class="btn primary" id="tt-send" aria-label="${esc(this._t("send"))}"${off}><ha-icon icon="mdi:send"></ha-icon></button></form>${d && d.error ? `<div class="cmt-err" role="alert">${esc(d.error)}</div>` : ""}`;
  }

  _wireComment(bd) {
    const el = bd.querySelector("#tt-comment"); const e = this._open; if (!el || !e) return;
    const key = `${e.entity}|${e.uid}`;
    if (!this._draft || this._draft.key !== key) this._draft = { key, text: "", busy: false, error: "" };
    const d = this._draft; el.value = d.text;
    const grow = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
    if (d.text) grow();
    el.addEventListener("input", () => { d.text = el.value; grow(); });
    bd.querySelector(".cmt").addEventListener("submit", (ev) => { ev.preventDefault(); this._sendComment(e, d); });
  }

  async _sendComment(e, d) {
    if (d.busy || !d.text.trim()) return;
    d.busy = true; d.error = ""; this._render();
    try {
      await this._hass.callService("timetree", "add_comment", { entity_id: e.entity, uid: e.uid, comment: d.text.trim() }, undefined, false);
      d.text = "";
    } catch (err) { d.error = this._failure(err).text; }
    d.busy = false;
    const cached = this._comments.get(d.key); if (cached) cached.at = 0;
    if (this._open && this._open.uid === e.uid) { this._dlgHtml = null; this._refreshSheet(); await this._loadComments(e); }
  }

  _refreshSheet() {
    // redraw although the markup may be the same, to fill in current values
    const bd = this._dlgEl && this._dlgEl.querySelector(".backdrop"); if (!bd) return;
    const tpl = document.createElement("template"); this._dlgHtml = this._dialogHtml(new Date()); tpl.innerHTML = this._dlgHtml;
    bd.querySelector(".inner").replaceWith(tpl.content.querySelector(".inner")); this._wireDialog(bd);
  }

  /* ---------- creating and editing ---------- */

  _people(entity) {
    const st = isTimeTree(this._hass, entity) ? this._hass.states[entity] : null;
    return ((st && st.attributes.people) || []).filter((p) => p && p.id && p.name);
  }

  _reminderText(m, allDay) {
    if (allDay) {
      // counted from midnight at the start of the day
      const at = new Date(2001, 0, 10, 0, -m); const days = Math.round((new Date(2001, 0, 10) - toLocalDate(at)) / 86400000);
      if (days === 0) return this._t("sameDay", this._fmtTime(at)); if (days === 1) return this._t("dayBefore", this._fmtTime(at));
      return `${this._t("before", this._t("days", days))}, ${this._fmtTime(at)}`;
    }
    if (m === 0) return this._t("atStart");
    if (m < 60 || m % 60) return this._t("before", this._t("minutes", m));
    if (m < 1440 || m % 1440) return this._t("before", this._t("hours", m / 60));
    if (m % 10080 === 0) return this._t("before", this._t("weeks", m / 10080));
    return this._t("before", m === 1440 ? this._t("day") : this._t("days", m / 1440));
  }

  _creatable() {
    if (!this._config.show_add || !this._hass) return [];
    const all = (this._config.entities || []).filter((e) => supports(this._hass, e, FEATURE.CREATE));
    // never offer to add to another calendar than the one being looked at
    return this._cal && !all.includes(this._cal) ? [] : all;
  }

  _editable(e) {
    return this._config.show_add && !!e.uid && isTimeTree(this._hass, e.entity) && supports(this._hass, e.entity, FEATURE.UPDATE);
  }

  // in the order of the TimeTree app
  _formLabels(entity) { return isTimeTree(this._hass, entity) ? labelsOf(this._hass, [entity]).sort((a, b) => Number(a.id) - Number(b.id)) : []; }

  _defaultLabel(entity) {
    const labels = this._formLabels(entity); if (!labels.length) return "";
    let last = null; try { last = localStorage.getItem(`${this._storageKey}:label:${entity}`); } catch (_) { /* ignore */ }
    const known = labels.find((l) => labelKey(l.id) === last);
    return labelKey((known || labels.reduce((a, b) => (Number(b.id) < Number(a.id) ? b : a))).id);
  }

  _newEvent(day) {
    const cals = this._creatable(); const entity = cals.includes(this._cal) ? this._cal : cals[0]; if (!entity) return;
    const now = new Date(); const today = dayKey(now);
    if (!day) {
      // the "+" in the header: today, or the day/week someone is looking at
      if (this._view === "month" && this._selDay) day = this._selDay;
      else if (this._view === "week" && this._week) day = dayKey(this._week);
      else day = today;
    }
    const start = day === today && now.getHours() < 23 ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1) : fromKeys(day, "09:00");
    const end = new Date(start.getTime() + 3600000);
    this._open = null;
    this._form = { mode: "new", entity, title: "", allDay: false, d1: dayKey(start), t1: timeKey(start), d2: dayKey(end), t2: timeKey(end),
      label: this._defaultLabel(entity), place: "", note: "", people: this._people(entity).some((p) => p.id === this._person) ? [this._person] : [], reminders: [], more: false, busy: false, sure: false, error: "", dirty: false };
    this._render(); this._focusTitle();
  }

  _editEvent(e) {
    if (!e || !this._editable(e) || e.recurring) return;
    const last = e.allDay ? addDays(e.end, -1) : e.end;
    this._form = { mode: "edit", entity: e.entity, uid: e.uid, title: e.summary, allDay: e.allDay,
      d1: dayKey(e.start), t1: e.allDay ? "09:00" : timeKey(e.start), d2: dayKey(last), t2: e.allDay ? "10:00" : timeKey(e.end),
      label: e.label ? labelKey(e.label.id) : "", place: e.location, note: e.description, people: e.people.map((p) => p.id), reminders: [...e.reminders], more: !!(e.location || e.description || e.reminders.length), busy: false, sure: false, error: "", dirty: false };
    this._form.before = this._formData(this._form);
    this._form.from = e;
    this._open = null;
    this._render(); this._focusTitle();
  }

  _focusTitle() {
    const el = this._dlgEl && this._dlgEl.querySelector("#tt-title");
    if (el) { el.focus({ preventScroll: true }); if (this._form.mode === "edit") el.setSelectionRange(el.value.length, el.value.length); }
  }

  // What the form says, in the shape of the actions' fields.
  _formData(f) {
    const times = f.allDay ? { start_date: f.d1, end_date: f.d2 && dayKey(addDays(fromKeys(f.d2), 1)) }
      : { start_date_time: isoLocal(fromKeys(f.d1, f.t1)), end_date_time: isoLocal(fromKeys(f.d2, f.t2)) };
    return { summary: f.title.trim(), ...times, label: f.label, location: f.place.trim(), description: f.note.trim(),
      people: [...f.people].sort(), reminders: [...f.reminders].sort((a, b) => a - b) };
  }

  _formHtml() {
    const f = this._form; const t = (k, ...a) => this._t(k, ...a);
    const labels = this._formLabels(f.entity);
    const color = (labels.find((l) => labelKey(l.id) === f.label) || {}).color;
    const cals = this._creatable();
    const off = f.busy ? " disabled" : "";
    const tt = isTimeTree(this._hass, f.entity); const people = this._people(f.entity);
    const toggle = (attr, value, on, face) => `<button type="button" class="lb" id="tt-${attr}-${esc(String(value)).replace(/[^\w-]/g, "_")}" aria-pressed="${on}" data-${attr}="${esc(String(value))}"${off}>${face}</button>`;
    const minutes = [...new Set([...(f.allDay ? [900, -540] : [0, 5, 10, 15, 30, 60, 1440]), ...f.reminders])].sort((a, b) => a - b);
    // Values are filled in by _wireForm: typing must not change this markup.
    return `<div class="backdrop" role="dialog" aria-modal="true" aria-labelledby="tt-h">
      <div class="sheet" style="${color ? `--c:${esc(color)}` : ""}"><div class="bar"></div><div class="inner">
        <div class="top"><h2 id="tt-h">${t(f.mode === "new" ? "add" : "editTitle")}</h2><button class="x" aria-label="${t("cancel")}">×</button></div>
        <form class="form" novalidate>
          <input id="tt-title" class="title" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" aria-label="${t("fTitle")}" placeholder="${esc(f.mode === "new" ? t("fTitleHint") : t("fTitle"))}"${off}>
          <button type="button" class="hintbtn" id="tt-hint" hidden></button>
          ${f.mode === "new" && cals.length === 1 && this._config.entities.length > 1 ? `<div class="target"><ha-icon icon="mdi:calendar-blank-outline"></ha-icon>${esc(this._entityName(f.entity))}</div>` : ""}
          ${f.mode === "new" && cals.length > 1 ? `<label class="f">${t("calendar")}<select id="tt-cal"${off}>${cals.map((id) => `<option value="${esc(id)}">${esc(this._entityName(id))}</option>`).join("")}</select></label>` : ""}
          ${labels.length ? `<div class="labels" role="radiogroup" aria-label="${t("label")}">${labels.map((l) => {
            const on = labelKey(l.id) === f.label;
            return `<button type="button" class="lb" id="tt-l${esc(labelKey(l.id)).replace(/[^\w-]/g, "_")}" role="radio" aria-checked="${on}" data-label="${esc(labelKey(l.id))}" style="--c:${esc(l.color)};--ct:${textOn(l.color)}"${off}><span class="sw"></span>${esc(l.name)}</button>`;
          }).join("")}</div>` : ""}
          ${tt && people.length > 1 ? `<div class="labels ppl" role="group" aria-label="${t("people")}">${people.map((p) => toggle("person2", p.id, f.people.includes(p.id), `<span class="av">${esc([...p.name][0].toUpperCase())}</span>${esc(p.name)}`)).join("")}</div>` : ""}
          <label class="switch"><span>${t("allDay")}</span><input id="tt-all" type="checkbox" role="switch"${f.allDay ? " checked" : ""}${off}></label>
          <div class="when">
            <label class="f">${t("from")}<span class="pair"><input id="tt-d1" type="date" required${off}>${f.allDay ? "" : `<input id="tt-t1" type="time" required aria-label="${t("from")}"${off}>`}</span></label>
            <label class="f">${t("to")}<span class="pair"><input id="tt-d2" type="date" required${off}>${f.allDay ? "" : `<input id="tt-t2" type="time" required aria-label="${t("to")}"${off}>`}</span></label>
          </div>
          ${f.more && tt ? `<div class="group"><span>${t("reminders")}</span><div class="labels rem" role="group" aria-label="${t("reminders")}">${minutes.map((m) => toggle("remind", m, f.reminders.includes(m), esc(this._reminderText(m, f.allDay)))).join("")}</div></div>` : ""}
          ${f.more ? `<label class="f">${t("fPlace")}<input id="tt-place" type="text" autocomplete="off"${off}></label>
          <label class="f">${t("fNote")}<textarea id="tt-note" rows="3"${off}></textarea></label>` : `<button type="button" class="linkbtn" id="tt-more">+ ${t("more2")}</button>`}
          ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ""}
          ${f.sure ? `<div class="err">${t("removeHint")}</div>` : ""}
          <div class="actions">
            ${f.mode === "edit" && !f.unsure && supports(this._hass, f.entity, FEATURE.DELETE) ? `<button type="button" class="btn danger${f.sure ? " sure" : ""}" id="tt-del"${off}><ha-icon icon="mdi:delete-outline"></ha-icon>${t(f.sure ? "removeSure" : "remove")}</button>` : ""}
            <span class="grow"></span>
            <button type="button" class="btn" id="tt-cancel"${off}>${t("cancel")}</button>
            ${f.unsure ? `<button type="button" class="btn primary" id="tt-look">${t("look")}</button>`
              : `<button type="submit" class="btn primary" id="tt-save"${off}>${t(f.busy ? "saving" : "save")}</button>`}
          </div>
        </form>
      </div></div></div>`;
  }

  _wireForm(bd) {
    const f = this._form; const $ = (id) => bd.querySelector(`#${id}`);
    const bind = (id, key, after) => {
      const el = $(id); if (!el) return;
      el.value = f[key];
      el.addEventListener("input", () => { f[key] = el.value; f.dirty = true; if (after) after(); });
    };
    const show = () => { for (const [id, k] of [["tt-d1", "d1"], ["tt-t1", "t1"], ["tt-d2", "d2"], ["tt-t2", "t2"]]) { const el = $(id); if (el && el.value !== f[k]) el.value = f[k]; } };
    // Moving the start keeps the length. While a field is being cleared and
    // retyped there is no valid start, so measure from the last valid one.
    const good = { d1: f.d1, t1: f.t1 };
    const startMoved = () => { if (!f.d1 || !f.t1) return; moveEnd(good.d1, good.t1); good.d1 = f.d1; good.t1 = f.t1; };
    const moveEnd = (d1, t1) => {
      if (!d1 || !t1 || !f.d1 || !f.t1 || !f.d2 || !f.t2) return;
      if (f.allDay) f.d2 = dayKey(addDays(fromKeys(f.d1), Math.max(0, Math.round((fromKeys(f.d2) - fromKeys(d1)) / 86400000))));
      else {
        const len = fromKeys(f.d2, f.t2) - fromKeys(d1, t1); const end = new Date(fromKeys(f.d1, f.t1).getTime() + (len >= 0 ? len : 3600000));
        f.d2 = dayKey(end); f.t2 = timeKey(end);
      }
      show();
    };
    // reminders mean something else for all-day events: keep one choice for each
    const setAllDay = (on) => {
      if (f.allDay === on) return;
      f.kept = { ...f.kept, [f.allDay]: f.reminders }; f.allDay = on; f.reminders = f.kept[on] || [];
    };
    let idea = null;
    const hint = $("tt-hint");
    const think = () => {
      idea = f.mode === "new" ? readTitle(f.title, this._locale(), toLocalDate(new Date())) : null;
      hint.hidden = !idea;
      if (idea) {
        const parts = [idea.day ? this._relDay(fromKeys(idea.day), toLocalDate(new Date())) || this._fmtDay(fromKeys(idea.day)) : "", idea.start ? `${idea.start}${idea.end ? `–${idea.end}` : ""}` : ""];
        hint.textContent = this._t("take", parts.filter(Boolean).join(", "));
      }
    };
    const accept = () => {
      const len = Math.max(0, fromKeys(f.d2, f.t2) - fromKeys(f.d1, f.t1)) || 3600000;
      if (idea.day) f.d1 = idea.day;
      if (idea.start) { f.t1 = idea.start; setAllDay(false); }
      let end = new Date(fromKeys(f.d1, f.t1).getTime() + len);
      if (idea.end) { end = fromKeys(f.d1, idea.end); if (end <= fromKeys(f.d1, f.t1)) end = addDays(end, 1), end = fromKeys(dayKey(end), idea.end); }
      f.d2 = dayKey(end); f.t2 = timeKey(end); f.title = idea.title; f.dirty = true;
      this._dlgHtml = null; this._refreshForm(); this._focusTitle();
    };
    bind("tt-title", "title", () => {
      think();
      // the same title as an event on the card: most likely the same label
      const twin = !f.labelPicked && f.mode === "new" && this._events.find((e) => e.label && e.entity === f.entity && e.summary.trim().toLowerCase() === f.title.trim().toLowerCase());
      if (twin && labelKey(twin.label.id) !== f.label) { f.label = labelKey(twin.label.id); this._render(); }
    });
    think();
    hint.addEventListener("click", accept);
    // Enter takes the suggestion first, the next Enter saves
    $("tt-title").addEventListener("keydown", (ev) => { if (ev.key === "Enter" && idea) { ev.preventDefault(); accept(); } });
    bind("tt-d1", "d1", startMoved); bind("tt-t1", "t1", startMoved);
    bind("tt-d2", "d2"); bind("tt-t2", "t2"); bind("tt-place", "place"); bind("tt-note", "note");
    bind("tt-cal", "entity", () => { f.label = this._defaultLabel(f.entity); f.people = []; this._render(); });
    $("tt-all").addEventListener("change", (ev) => { setAllDay(ev.target.checked); f.dirty = true; this._render(); });
    bd.querySelectorAll("[data-label]").forEach((el) => el.addEventListener("click", () => { f.label = el.dataset.label; f.labelPicked = f.dirty = true; this._render(); }));
    const flip = (attr, key, read) => bd.querySelectorAll(`[data-${attr}]`).forEach((el) => el.addEventListener("click", () => {
      const v = read(el.getAttribute(`data-${attr}`)); f[key] = f[key].includes(v) ? f[key].filter((x) => x !== v) : [...f[key], v]; f.dirty = true; this._render();
    }));
    flip("person2", "people", String); flip("remind", "reminders", Number);
    if ($("tt-more")) $("tt-more").addEventListener("click", () => { f.more = true; this._render(); });
    $("tt-cancel").addEventListener("click", () => this._closeDialog());
    if ($("tt-look")) $("tt-look").addEventListener("click", () => { this._closeDialog(); this._maybeFetch(true); });
    if ($("tt-del")) $("tt-del").addEventListener("click", () => { 
      // the confirmation appears in the same place: a double tap must not confirm it
      if (!f.sure) { f.sure = Date.now(); this._render(); } else if (Date.now() - f.sure > 600) this._removeEvent();
    });
    bd.querySelector("form").addEventListener("submit", (ev) => { ev.preventDefault(); this._saveEvent(); });
  }

  _refreshForm() {
    // redraw with new values although the markup may be the same
    const bd = this._dlgEl && this._dlgEl.querySelector(".backdrop"); if (!bd) return;
    const tpl = document.createElement("template"); this._dlgHtml = this._formHtml(); tpl.innerHTML = this._dlgHtml;
    bd.querySelector(".inner").replaceWith(tpl.content.querySelector(".inner")); this._wireDialog(bd);
  }

  async _saveEvent() {
    const f = this._form; if (!f || f.busy || f.unsure) return;
    const fail = (msg) => { f.error = msg; f.busy = false; this._render(); };
    if (!f.title.trim()) { fail(this._t("needTitle")); this._focusTitle(); return; }
    if (!f.d1 || !f.d2 || (!f.allDay && (!f.t1 || !f.t2)) || fromKeys(f.d2, f.allDay ? "" : f.t2) < fromKeys(f.d1, f.allDay ? "" : f.t1)) { fail(this._t("badTimes")); return; }
    const data = this._formData(f); const tt = isTimeTree(this._hass, f.entity);
    let call;
    if (f.mode === "new") {
      for (const k of ["label", "location", "description", "people", "reminders"]) if (!data[k].length || (!tt && !["location", "description"].includes(k))) delete data[k];
      call = [tt ? "timetree" : "calendar", "create_event", data];
    } else {
      const changed = {};
      for (const k of ["summary", "label", "location", "description"]) if (data[k] !== f.before[k] && !(k === "label" && !data[k])) changed[k] = data[k];
      for (const k of ["people", "reminders"]) if (JSON.stringify(data[k]) !== JSON.stringify(f.before[k])) changed[k] = data[k];
      if (changed.people) changed.people_before = f.before.people;
      const times = ["start_date", "end_date", "start_date_time", "end_date_time"].filter((k) => data[k] !== undefined);
      if (times.some((k) => data[k] !== f.before[k])) for (const k of times) changed[k] = data[k];
      if (!Object.keys(changed).length) { this._closeDialog(); return; }
      call = ["timetree", "update_event", { uid: f.uid, ...changed }];
    }
    if (f.mode === "new" && f.labelPicked) { try { localStorage.setItem(`${this._storageKey}:label:${f.entity}`, f.label); } catch (_) { /* ignore */ } }
    await this._send(call, "saved");
  }

  async _removeEvent() { const f = this._form; if (f && !f.busy) await this._send(["timetree", "delete_event", { uid: f.uid }], "removed"); }

  async _send([domain, service, data], done) {
    const f = this._form; f.busy = true; f.error = ""; this._render();
    try {
      await this._hass.callService(domain, service, { entity_id: f.entity, ...data }, undefined, false);
    } catch (err) {
      const why = this._failure(err);
      f.busy = false; f.sure = false; f.unsure = why.unsure; f.error = why.text;
      if (f.unsure) this._maybeFetch(true);
      if (this._form === f) this._render();
      return;
    }
    if (this._form === f) {
      this._form = null;
      if (f.from && done === "saved" && this._draft && this._draft.text.trim()) this._open = f.from; // the comment is still unsent
      else this._draft = null;
    }
    if (f.mode === "new") {
      // a new event hidden by a filter looks as if it had not been saved
      if (this._cal) this._cal = f.entity;
      if (!f.people.includes(this._person)) this._person = null;
      const label = this._formLabels(f.entity).find((l) => labelKey(l.id) === f.label);
      if (label && this._hidden.delete(this._chipKey(label))) this._saveHidden();
    }
    this._notify(this._t(done));
    await this._maybeFetch(true);
    if (f.from && this._open === f.from) { this._open = this._events.find((x) => x.entity === f.entity && x.uid === f.uid) || this._open; this._render(); }
  }

  _dialogHtml(now) {
    if (this._form) return this._formHtml();
    const e = this._open; if (!e) return "";
    const t = (k, ...a) => this._t(k, ...a);
    const sameDay = dayKey(e.start) === dayKey(e.allDay ? new Date(e.end.getTime() - 1) : e.end);
    let when;
    if (e.allDay) {
      const endIncl = new Date(e.end.getTime() - 86400000);
      when = sameDay || endIncl <= e.start ? `${this._fmtLong(e.start)} · ${t("allDay")}` : `${this._fmtLong(e.start)} – ${this._fmtLong(endIncl)}`;
    } else {
      when = sameDay ? `${this._fmtLong(e.start)}<br>${this._fmtTime(e.start)} – ${this._fmtTime(e.end)} · ${this._duration(e)}`
        : `${this._fmtLong(e.start)}, ${this._fmtTime(e.start)}<br>${t("until")} ${this._fmtLong(e.end)}, ${this._fmtTime(e.end)}`;
    }
    const running = e.start <= now && e.end > now;
    const rows = [
      ["mdi:clock-outline", t("when"), `${when}${running ? `<span class="live">${t("running")}</span>` : ""}`],
      e.location ? ["mdi:map-marker-outline", t("where"), `<a href="https://maps.google.com/?q=${encodeURIComponent(e.location)}" target="_blank" rel="noopener noreferrer">${esc(e.location)}</a>`] : null,
      e.people.length ? ["mdi:account-multiple-outline", t("people"), esc(e.people.map((p) => p.name).join(", "))] : null,
      e.reminders.length ? ["mdi:bell-outline", t("reminders"), esc([...e.reminders].sort((a, b) => a - b).map((m) => this._reminderText(m, e.allDay)).join(", "))] : null,
      e.label ? ["mdi:tag-outline", t("label"), `<span class="tag" style="--c:${esc(e.label.color)}"><span class="sw"></span>${esc(e.label.name)}</span>`] : null,
      e.description ? ["mdi:text", t("notes"), `<div class="pre">${linkify(e.description)}</div>`] : null,
      e.media ? ["mdi:image-multiple-outline", t("media"), `${esc(t("photos", e.media))} · <span class="hint">${t("photosHint")}</span>`] : null,
      this._commentsHtml(e),
      ["mdi:calendar", t("calendar"), esc(e.entityName)],
    ].filter(Boolean);
    return `<div class="backdrop" role="dialog" aria-modal="true">
      <div class="sheet" style="--c:${esc(e.color)}"><div class="bar"></div><div class="inner">
        <div class="top"><h2>${esc(e.summary)}</h2><button class="x" aria-label="${t("close")}">×</button></div>
        <div class="rows">${rows.map(([ic, k, v]) => `<ha-icon icon="${ic}"></ha-icon><div><div class="k">${k}</div><div class="v">${v}</div></div>`).join("")}</div>
        ${this._commentHtml(e)}
        ${this._editable(e) ? `<div class="actions">${e.recurring ? `<span class="hint">${t("series")}</span>`
          : `<span class="grow"></span><button class="btn" id="tt-edit"><ha-icon icon="mdi:pencil-outline"></ha-icon>${t("edit")}</button>`}</div>` : ""}
      </div></div></div>`;
  }
}

/* ---------- visual editor ---------- */

class TimeTreeCardEditor extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: "open" }); this._config = { ...DEFAULTS }; }

  setConfig(config) {
    this._config = { ...DEFAULTS, ...config };
    if (config.entity && !config.entities) this._config.entities = [config.entity];
    this._config.labels = (this._config.labels || []).map(labelKey);
    this._render();
  }
  set hass(hass) { this._hass = hass; this._render(); }

  _labelOptions() {
    const entities = this._config.entities || []; const out = new Map();
    for (const e of entities) for (const l of labelsOf(this._hass, [e])) {
      const value = entities.length > 1 ? `n:${String(l.name).trim().toLowerCase()}` : labelKey(l.id);
      if (!out.has(value)) out.set(value, { value, label: l.name });
    }
    return [...out.values()];
  }

  get _schema() {
    const de = lang(this._hass) === "de"; const L = (d, e) => (de ? d : e);
    const labels = this._labelOptions();
    const schema = [
      { name: "entities", selector: { entity: { multiple: true, filter: { domain: "calendar" } } } },
      { type: "grid", name: "", schema: [
        { name: "view", selector: { select: { mode: "dropdown", options: [
          { value: "agenda", label: L("Agenda", "Agenda") }, { value: "today", label: L("Heute & Morgen", "Today & tomorrow") },
          { value: "week", label: L("Woche", "Week") }, { value: "month", label: L("Monat", "Month") } ] } } },
        { name: "tabs", selector: { boolean: {} } },
      ] },
      { type: "grid", name: "", schema: [
        { name: "title", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
      ] },
      { type: "grid", name: "", schema: [
        { name: "days", selector: { number: { min: 1, max: 60, mode: "slider", unit_of_measurement: L("Tage", "days") } } },
        { name: "max_events", selector: { number: { min: 1, max: 100, mode: "box" } } },
        { name: "layout", selector: { select: { mode: "dropdown", options: [
          { value: "auto", label: L("Automatisch", "Auto") }, { value: "list", label: L("Liste", "List") }, { value: "columns", label: L("Tages-Spalten", "Day columns") } ] } } },
        { name: "tap_action", selector: { select: { mode: "dropdown", options: [
          { value: "dialog", label: L("Termin-Details", "Event details") }, { value: "more-info", label: L("Entitäten-Dialog", "Entity more-info") }, { value: "none", label: L("Nichts", "Nothing") } ] } } },
        { name: "accent_color", selector: { text: {} } },
        { name: "weather_entity", selector: { entity: { filter: { domain: "weather" } } } },
        { name: "auto_return", selector: { number: { min: 0, max: 60, mode: "slider", unit_of_measurement: "min" } } },
      ] },
    ];
    if (labels.length) {
      schema.push({ name: "labels", selector: { select: { multiple: true, mode: "list", options: labels } } });
    }
    schema.push({ type: "grid", name: "", schema: [
      { name: "label_filter", selector: { boolean: {} } },
      { name: "calendar_filter", selector: { boolean: {} } },
      { name: "person_filter", selector: { boolean: {} } },
      { name: "show_add", selector: { boolean: {} } },
      { name: "show_label", selector: { boolean: {} } },
      { name: "show_header", selector: { boolean: {} } },
      { name: "show_icon", selector: { boolean: {} } },
      { name: "show_all_day", selector: { boolean: {} } },
      { name: "show_location", selector: { boolean: {} } },
      { name: "show_description", selector: { boolean: {} } },
      { name: "relative_days", selector: { boolean: {} } },
      { name: "compact", selector: { boolean: {} } },
      { name: "show_comments", selector: { boolean: {} } },
      { name: "show_sync", selector: { boolean: {} } },
      { name: "show_memos", selector: { boolean: {} } },
      { name: "new_year", selector: { boolean: {} } },
    ] });
    schema.push({ name: "empty_text", selector: { text: {} } });
    return schema;
  }

  _label(schema) {
    const de = lang(this._hass) === "de";
    const map = de ? {
      entities: "Kalender", title: "Titel", icon: "Icon", days: "Zeitraum", max_events: "Max. Termine", layout: "Darstellung",
      tap_action: "Beim Antippen", accent_color: "Akzentfarbe (z. B. #2ecc84)", labels: "Nur diese Labels anzeigen",
      label_filter: "Label-Filter auf der Karte", show_label: "Label am Termin", show_header: "Kopfzeile", show_icon: "Icon anzeigen",
      show_all_day: "Ganztägige anzeigen", show_location: "Ort anzeigen", show_description: "Beschreibung anzeigen",
      relative_days: "Heute / Morgen", compact: "Kompakt", empty_text: "Text wenn keine Termine",
      view: "Ansicht", tabs: "Reiter zum Umschalten", show_comments: "Kommentare im Detail", show_sync: "Aktualisiert-Anzeige & Knopf",
      show_add: "Termine anlegen & bearbeiten", show_memos: "Memos unter dem Kalender", new_year: "Silvester-Countdown & Feuerwerk", calendar_filter: "Kalender-Filter auf der Karte", person_filter: "Personen-Filter auf der Karte", weather_entity: "Wetter neben den Tagen", auto_return: "Zurück zu heute nach (0 = nie)",
    } : {
      entities: "Calendars", title: "Title", icon: "Icon", days: "Range", max_events: "Max. events", layout: "Layout",
      tap_action: "On tap", accent_color: "Accent colour (e.g. #2ecc84)", labels: "Only show these labels",
      label_filter: "Label filter on the card", show_label: "Label on event", show_header: "Header", show_icon: "Show icon",
      show_all_day: "Show all-day events", show_location: "Show location", show_description: "Show description",
      relative_days: "Today / Tomorrow", compact: "Compact", empty_text: "Text when empty",
      view: "View", tabs: "Tabs to switch views", show_comments: "Comments in details", show_sync: "Last update & refresh button",
      show_add: "Create & edit events", show_memos: "Memos below the calendar", new_year: "New Year's countdown & fireworks", calendar_filter: "Calendar filter on the card", person_filter: "Person filter on the card", weather_entity: "Weather next to the days", auto_return: "Back to today after (0 = never)",
    };
    return map[schema.name] || schema.name;
  }

  async _render() {
    if (!this.shadowRoot) return;
    if (!customElements.get("ha-form")) {
      try { const helpers = await window.loadCardHelpers(); const el = helpers.createCardElement({ type: "entities", entities: [] });
        if (el && el.constructor && el.constructor.getConfigElement) await el.constructor.getConfigElement(); } catch (_) { /* ignore */ }
      await customElements.whenDefined("ha-form").catch(() => {});
    }
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const value = { ...ev.detail.value };
        if (JSON.stringify(value.labels || []) !== JSON.stringify(this._config.labels || [])) {
          const offered = new Set(this._labelOptions().map((o) => o.value));
          value.labels = (value.labels || []).filter((l) => offered.has(l)); // drop leftovers nobody can see
        }
        for (const k of Object.keys(value)) if (JSON.stringify(value[k]) === JSON.stringify(DEFAULTS[k])) delete value[k];
        value.type = `custom:${CARD_TAG}`;
        this._config = { ...DEFAULTS, ...value };
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: value }, bubbles: true, composed: true }));
        this._render(); // labels list depends on the chosen entities
      });
      this.shadowRoot.innerHTML = "";
      this.shadowRoot.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema;
    this._form.data = this._config;
    this._form.computeLabel = (s) => this._label(s);
  }
}

if (!customElements.get(CARD_TAG)) customElements.define(CARD_TAG, TimeTreeCard);
if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, TimeTreeCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === CARD_TAG)) {
  window.customCards.push({ type: CARD_TAG, name: "TimeTree Agenda",
    description: "Agenda, today & tomorrow, week or month view for any calendar – label filters, tabs and event details with TimeTree comments.",
    preview: true, documentationURL: "https://github.com/tmsbyr87/TimeTree-HA#dashboard-card",
    // Home Assistant 2026.6+: offered in the card picker for TimeTree calendars
    getEntitySuggestion: (hass, entityId) => {
      if (!entityId.startsWith("calendar.") || !isTimeTree(hass, entityId)) return null;
      const de = lang(hass) === "de";
      const card = (view) => ({ type: `custom:${CARD_TAG}`, entities: [entityId], view });
      return [{ label: de ? "Woche" : "Week", config: card("week") }, { label: "Agenda", config: card("agenda") }];
    } });
}
console.info(`%c TIMETREE-CARD %c ${CARD_VERSION} `, "color:#fff;background:#2ecc84;font-weight:700", "color:#2ecc84;background:#fff;font-weight:700"); // eslint-disable-line no-console
