# Spec Delta

## MODIFIED Requirements

### Requirement: One-tap logging for today
The system SHALL log one qadha for a prayer, dated today, when the user taps that prayer's `+Qadha` button, without opening any sheet or dialog. The button SHALL be a sun in that prayer's sky colour with a touch area of at least 44 by 44 px and a spoken label naming the action and the prayer. `+Qadha` in this specification means this button.

#### Scenario: Tap logs immediately
- **WHEN** the user taps `+Qadha` on the Dhuhr card
- **THEN** one Dhuhr qadha dated today is recorded, the card shows it as logged today, and no sheet opens

#### Scenario: Works offline
- **WHEN** the user taps `+Qadha` while the device has no network
- **THEN** the log appears immediately and syncs later, exactly as other log actions do

#### Scenario: Screen reader
- **WHEN** a screen reader focuses the button on the Dhuhr card
- **THEN** it announces a button that logs a Dhuhr qadha, in the app's language
