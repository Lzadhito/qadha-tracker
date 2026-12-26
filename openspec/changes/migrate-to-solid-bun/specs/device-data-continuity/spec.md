# Spec Delta

## Purpose

Defines what a user keeps on their device, and which links keep working, when the app is updated to a new version, so that an update never costs them data or a sign-in.

## ADDED Requirements

### Requirement: Sign-in survives an update
The system SHALL keep a signed-in user signed in after the app updates to a new version.

#### Scenario: Update while signed in
- **WHEN** a signed-in user accepts an update and the app reloads
- **THEN** the home page opens without asking them to sign in or repeat onboarding

### Requirement: Unsynced logs survive an update
The system SHALL keep logs and undos that have not reached the server when the app updates, show them after the update, and sync each of them exactly once.

#### Scenario: Update with pending logs
- **WHEN** a user logs two qadha offline and then opens the updated app
- **THEN** both logs are shown and counted, and each is recorded once on the server after reconnecting

#### Scenario: Pending undo
- **WHEN** a user undoes a synced qadha offline and then opens the updated app
- **THEN** the qadha still shows as undone and is removed from the server after reconnecting

### Requirement: On-device profile survives an update
The system SHALL keep the personal data that is stored only on the device, the chosen language, and the last known remaining counts when the app updates.

#### Scenario: Profile and language
- **WHEN** a user with a saved name and Indonesian as language opens the updated app
- **THEN** the name is still filled in in Settings and the app is in Indonesian

#### Scenario: Offline after an update
- **WHEN** a user who has updated opens the app offline
- **THEN** the last known remaining counts are shown

### Requirement: Existing links keep working
The system SHALL keep serving every existing in-app address, including the sign-in callback used by magic-link emails and Google sign-in.

#### Scenario: Magic link sent before the update
- **WHEN** a user opens a still-valid magic link that was emailed before the update
- **THEN** they are signed in and land on the home page or onboarding

#### Scenario: Installed app
- **WHEN** a user opens the app from a home screen icon that was added before the update
- **THEN** the updated app opens standalone, and no second install is needed
