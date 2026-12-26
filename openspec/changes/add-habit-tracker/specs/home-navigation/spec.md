## REMOVED Requirements

### Requirement: No tab navigation
**Reason**: The app now has two top-level pages, Qadha and Habits.
**Migration**: See "Bottom navigation".

## ADDED Requirements

### Requirement: Bottom navigation
The system SHALL show a bottom navigation bar with the tabs Qadha and Habits on those two pages, mark the current tab, and not cover page content or toasts. Settings and History SHALL NOT show it.

#### Scenario: Switch page
- **WHEN** the user taps Habits on the Qadha page
- **THEN** the Habits page opens and its tab is marked as current

#### Scenario: Drill-down screen
- **WHEN** the user opens Settings
- **THEN** no bottom navigation bar is shown and the back control is available
