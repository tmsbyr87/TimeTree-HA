# Changelog

All notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [Semantic Versioning](https://semver.org/). Detailed notes in English and German are on the [releases page](https://github.com/tmsbyr87/TimeTree-HA/releases).

## [1.9.0] – 2026-12-29

### Added
- Participants and reminders when creating and editing events, on the card and in `timetree.create_event` / `timetree.update_event`.
- Week view: move an event to another day by dragging, with undo.
- Write TimeTree comments in the event details, action `timetree.add_comment`.
- TimeTree memos with checklists below the calendar (`show_memos`) and as a sensor (disabled by default).
- 🎆 New Year's special: countdown on 31 December, fireworks at midnight (`new_year`).
- Repair notice when a calendar was deleted or is no longer shared with you.

### Fixed
- A calendar you lost access to no longer keeps the others from loading after a restart.

## [1.8.0] – 2026-12-29

### Added
- Create, edit and delete events on the dashboard card, in Home Assistant's calendar and in automations. Off by default, see *Create and edit events* under **Configure**.
- Actions `timetree.create_event`, `timetree.update_event` and `timetree.delete_event`, with labels.
- Card: calendar filter for several calendars (`calendar_filter`, #7) and person filter (`person_filter`).
- Card: forecast next to the days (`weather_entity`) and automatic return to today (`auto_return`).
- Members' birthdays as all-day events (option), participants in the event details.
- The card is suggested in the card picker for TimeTree calendars (Home Assistant 2026.6+).

### Changed
- On cards with several calendars, labels are matched by name instead of number. Labels hidden there are visible again once after the update.
- Calendars you left are no longer offered for selection.

### Fixed
- An expired TimeTree session was taken for a network problem and never renewed, so syncing stopped.
- Request timeouts and calendars without access no longer lead to needless logins.
- Deprecated Home Assistant calls when signing in again and when removing calendars.

## [1.7.0] – 2026-12-29

### Added
- Week view for the dashboard card (#7).
- The first day of the week set in the Home Assistant profile is respected.

### Fixed
- Syncing stopped after a temporary login failure until the integration was reloaded.
- Known events and labels stay visible until a sync has succeeded.
- The card keeps its events after a failed refresh and moves on at midnight.

## [1.6.7] – 2026-09-28

### Changed
- Maintenance only: HACS validation with all checks enabled, updated CI actions.

## [1.6.6] – 2026-09-27

### Changed
- `timetree.get_event_details` reports photos as a count instead of raw links.
- Log warnings contain event ids only, no titles.

### Fixed
- Events or comments with an invalid date no longer break the card.
- Links in notes end at quotes and brackets; timers are cleaned up with the card.

## [1.6.5] – 2026-09-27

### Added
- *Updated 3 min ago* and a refresh button on the card (`show_sync`), sensor *Last sync*.
- Configurable refresh interval (5–120 minutes).

### Fixed
- The card reloads right after every sync and no longer drops a throttled reload.

## [1.6.4] – 2026-09-27

### Fixed
- Event details open above the whole dashboard instead of being cut off by the card.

## [1.6.3] – 2026-09-27

### Fixed
- Event details no longer flicker on busy installations.

## [1.6.2] – 2026-09-27

### Added
- Reminder blueprint: pick labels from a list; `timetree_reminder` carries `label_entity_id`.
- Unedited blueprint copies are updated automatically.

## [1.6.1] – 2026-09-27

### Added
- Action `timetree.get_event_details`, photo count on the card.

## [1.6.0] – 2026-09-27

### Added
- Card views *Today & tomorrow* and *Month*, tabs, TimeTree comments in the event details.

### Security
- Comments go through an authenticated, rate-limited proxy.

## [1.5.0] – 2026-09-27

### Added
- Sensors *Events today* and *Next event*, one calendar per label, `timetree_reminder` event with blueprint.

## [1.4.0] – 2026-09-27

### Changed
- One entry per account with any number of calendars; older entries are converted automatically.

## [1.3.0] – 2026-09-27

### Added
- Redacted diagnostics, repair notice when TimeTree changes its API, continuous integration.

### Changed
- The calendar stays available with its last known events while TimeTree is unreachable.

## Before 1.3.0

Versions 1.0 to 1.2.1 had no tagged releases: calendar integration (1.0), dashboard card with visual editor (1.1), labels, filters and event details (1.2).

[1.9.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.7...v1.7.0
[1.6.7]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.6...v1.6.7
[1.6.6]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.5...v1.6.6
[1.6.5]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.4...v1.6.5
[1.6.4]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.3...v1.6.4
[1.6.3]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/tmsbyr87/TimeTree-HA/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/tmsbyr87/TimeTree-HA/releases/tag/v1.3.0
