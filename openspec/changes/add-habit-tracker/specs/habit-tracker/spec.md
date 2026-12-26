## ADDED Requirements

### Requirement: Addiction-free days
The system SHALL let the user track any number of addictions, each with a name and a start day, and show the days since that start day.

#### Scenario: Relapse
- **WHEN** the user taps Relapsed on an addiction with 10 free days
- **THEN** its count becomes 0, its longest streak shows 10 days, and the user can undo

### Requirement: Daily habits
The system SHALL let the user record, for today or any of the previous six days, which of the five prayers were on time, Quran pages, book pages, and which rooms were tidied.

#### Scenario: Fill in a past day
- **WHEN** the user picks yesterday and marks Fajr
- **THEN** Fajr is recorded for yesterday and today is unchanged

### Requirement: Editable rooms
The system SHALL let the user add and remove rooms in the tidying section.

#### Scenario: Remove a room
- **WHEN** the user removes a room
- **THEN** it is no longer offered, and past streaks do not change

### Requirement: Streaks
The system SHALL show consecutive done days per daily habit. A day is done with all five prayers on time, at least one page read, or at least one room tidied. Today not being done yet SHALL NOT break the streak.

#### Scenario: Today still open
- **WHEN** the user read Quran on the last two days but not yet today
- **THEN** the streak shows 2 days

### Requirement: Habits stay on the device
The system SHALL store habits only in the browser, per user, include them in the data export, and delete them with the account.

#### Scenario: Export
- **WHEN** the user exports their data
- **THEN** the file contains their habits
