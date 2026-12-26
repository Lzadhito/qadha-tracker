# qadha-logging Specification

## Purpose

Defines how a user records qadha (make-up) prayers from the log screen so that the common cases, logging a prayer just done and backfilling a past day, take as few taps as possible, while staying local-first and reversible.

## Requirements

### Requirement: One-tap logging for today
The system SHALL log one qadha for a prayer, dated today, when the user taps that prayer's `+Qadha` button, without opening any sheet or dialog.

#### Scenario: Tap logs immediately
- **WHEN** the user taps `+Qadha` on the Dhuhr card
- **THEN** one Dhuhr qadha dated today is recorded, the card shows it as logged today, and no sheet opens

#### Scenario: Works offline
- **WHEN** the user taps `+Qadha` while the device has no network
- **THEN** the log appears immediately and syncs later, exactly as other log actions do

### Requirement: Undo after a one-tap log
The system SHALL show a confirmation toast with an `Undo` action after each one-tap log, naming the prayer and its anchor, and activating `Undo` SHALL remove that qadha as if it had not been logged.

#### Scenario: Undo from the toast
- **WHEN** the user taps `+Qadha` on Asr and then taps `Undo` on the toast
- **THEN** the Asr qadha for today is removed and the remaining count returns to its previous value

#### Scenario: Toast names the anchor
- **WHEN** the user logs Fajr at 18:00
- **THEN** the toast reads that Fajr was logged after Maghrib

#### Scenario: Toast ignored
- **WHEN** the user taps `+Qadha` and does nothing further
- **THEN** the toast dismisses on its own and the log stays

### Requirement: Per-prayer date picker remains available
The system SHALL provide a secondary control (a calendar icon) beside each prayer's `+Qadha` button that opens the day-first logging sheet restricted to that prayer. The sheet SHALL show the same day choices as the `Log by day` sheet (Today, Yesterday, other date or range) and a single row of "done after" cells for that prayer, and SHALL log one qadha per ticked cell on each chosen day with a single save action.

#### Scenario: Open the date sheet
- **WHEN** the user taps the calendar control on the Subuh card
- **THEN** a sheet opens titled for Subuh with the day choices and one row of five "done after" cells, and no other prayer is shown

#### Scenario: Plus Qadha unchanged
- **WHEN** the user taps `+Qadha` on the Subuh card
- **THEN** one Subuh qadha dated today is logged immediately and no sheet opens

#### Scenario: Backfill one prayer
- **WHEN** the user opens the Subuh sheet, keeps `Yesterday`, ticks Subuh after Zuhur and after Isya, and taps `Save`
- **THEN** two Subuh qadha dated yesterday are recorded, anchored to Zuhur and Isya

#### Scenario: Already-logged cells
- **WHEN** the chosen single day already has Subuh anchored to Zuhur
- **THEN** that cell appears checked and disabled and Save does not log it again

#### Scenario: Nothing selected
- **WHEN** no cell is ticked
- **THEN** the Save action is disabled

### Requirement: Today and Yesterday shortcuts
The system SHALL offer `Today` and `Yesterday` choices that do not require the calendar in the day-first sheet, both for all prayers (`Log by day`) and for a single prayer (the calendar icon on a prayer card).

#### Scenario: Log yesterday without the calendar
- **WHEN** the user opens the Maghrib sheet, keeps `Yesterday`, ticks one cell and taps `Save`
- **THEN** one Maghrib qadha dated yesterday (WIB) is recorded and the sheet closes

### Requirement: Anchor stored with each qadha
The system SHALL record on every qadha logged through one-tap logging the anchor for the prayer slot of the device clock at that moment, and SHALL accept qadha with no anchor (entries logged before anchors existed).

#### Scenario: One-tap stores the anchor
- **WHEN** the clock is in the Maghrib slot and the user taps `+Qadha` on Fajr
- **THEN** one Fajr qadha dated today is recorded with anchor Maghrib

#### Scenario: Offline
- **WHEN** the user logs while offline
- **THEN** the anchor is kept in the pending log and synced with it

#### Scenario: Old entries
- **WHEN** an entry was logged before anchors existed
- **THEN** it displays and counts as before, with no anchor

### Requirement: Today's count on each card
Each prayer card SHALL show how many qadha of that prayer are logged today, including pending ones, and SHALL show nothing when the count is zero.

#### Scenario: Three logs today
- **WHEN** the user has logged Fajr three times today
- **THEN** the Fajr card shows a count of 3

#### Scenario: Undo lowers the count
- **WHEN** the user undoes one of those logs
- **THEN** the Fajr card shows a count of 2

### Requirement: Anchor shown in history rows
History and day-entry rows SHALL show the anchor (for example "after Maghrib") for entries that have one, and SHALL look unchanged for entries that do not.

#### Scenario: Anchored entry
- **WHEN** a history row is a Fajr qadha with anchor Maghrib
- **THEN** the row shows that it was after Maghrib

### Requirement: Anchored day grid backfill
The system SHALL let the user choose a day or range of days, then show a grid of prayer made up by anchor, and log one qadha per ticked cell on each chosen day with a single save action. A single prayer MAY be ticked under several anchors.

#### Scenario: Fajr four times yesterday
- **WHEN** the user keeps `Yesterday`, ticks Fajr under Fajr, Dhuhr, Maghrib and Isha, and taps `Save`
- **THEN** four Fajr qadha dated yesterday are recorded, anchored to those four prayers

#### Scenario: Already-logged cells are shown, not re-logged
- **WHEN** the chosen single day already has Fajr anchored to Maghrib
- **THEN** that cell appears checked and disabled, other Fajr cells stay available, and Save does not log it again

#### Scenario: Range of days
- **WHEN** the user picks several days and ticks cells
- **THEN** each ticked cell is logged once on every chosen day, and no cell is shown as already logged

#### Scenario: Nothing selected
- **WHEN** no cell is ticked
- **THEN** the Save action is disabled

### Requirement: Paid-off prayers are hidden from the prayer list
The system SHALL NOT show a prayer's row on the log screen when its remaining qadha is zero or less, its remaining count has loaded, and it has not been logged today.

#### Scenario: Prayer already paid off
- **WHEN** the log screen loads and Subuh has 0 qadha remaining and no Subuh logged today
- **THEN** no Subuh row is shown and the other prayers with qadha remaining are shown

#### Scenario: Still loading
- **WHEN** the remaining counts have not loaded yet
- **THEN** all five prayer rows are shown

### Requirement: Row stays visible on the day it is paid off
The system SHALL keep a prayer's row visible while that prayer is logged today, even when its remaining qadha is zero, so the user can still undo it.

#### Scenario: Log the last qadha
- **WHEN** the user taps `+Qadha` on Asr and Asr's remaining goes from 1 to 0
- **THEN** the Asr row stays, shows it as logged today and "All paid off", and its undo control still works

#### Scenario: Undo restores the count
- **WHEN** the user undoes that Asr log
- **THEN** the Asr row shows 1 remaining

#### Scenario: Next day
- **WHEN** the user opens the log screen on a later day and Asr still has 0 remaining
- **THEN** no Asr row is shown

### Requirement: All-paid-off message
The system SHALL show a short message in place of the prayer list when no prayer row is visible.

#### Scenario: Every prayer paid off
- **WHEN** all five prayers have 0 remaining and none were logged today
- **THEN** the prayer list is replaced by a message saying all prayer qadha is paid off, and `Log by day` is still available
