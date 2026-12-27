# Spec Delta

## REMOVED Requirements

### Requirement: Dots mark qadha days
**Reason**: The new design shows which prayers were made up on a day, which dots of one colour could not.
**Migration**: Replaced by "Marks show what was made up each day". The number done stays visible, and is announced to screen readers. No data changes.

## ADDED Requirements

### Requirement: Marks show what was made up each day
The calendar SHALL mark every day on which at least one qadha (prayer or fasting) was recorded, using the Asia/Jakarta (WIB) day boundary. A marked day SHALL show one dot per prayer made up, in that prayer's colour and in prayer order, and one moon per fast made up. When more than 10 qadha were done that day, it SHALL show their number instead. Misses, adjustments and baseline entries SHALL NOT produce a mark.

#### Scenario: Qadha logged
- **WHEN** a Subuh qadha was logged at 05:00 WIB on the 12th
- **THEN** the 12th shows one dot in the Subuh colour, and the 11th is not marked

#### Scenario: Several prayers and a fast
- **WHEN** a Subuh, an Asr and a fasting qadha were recorded on the 12th
- **THEN** the 12th shows a Subuh dot, an Asr dot and a moon

#### Scenario: Same prayer several times
- **WHEN** Subuh was made up 4 times on a day
- **THEN** the day shows 4 Subuh dots, and opening the day lists all 4 entries

#### Scenario: Too many for dots
- **WHEN** 11 qadha were recorded on a day
- **THEN** the day shows the number 11 and no dots or moon

#### Scenario: Only a miss or adjustment
- **WHEN** a day has only a miss or an adjustment entry
- **THEN** that day is not marked

#### Scenario: Fasting qadha
- **WHEN** a fasting qadha was recorded for the 5th
- **THEN** the 5th shows a moon

#### Scenario: Entry with a larger amount
- **WHEN** one entry records 2 units of Subuh qadha on a day
- **THEN** the day shows 2 Subuh dots and is announced as 2 qadha

#### Scenario: Screen reader
- **WHEN** a screen reader reads a marked day
- **THEN** it announces how many qadha were done
