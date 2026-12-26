# Spec Delta

## REMOVED Requirements

### Requirement: Dots mark qadha days
**Reason**: The new design shows which prayers were made up on a day, which dots and a number could not.
**Migration**: Replaced by "Marks show what was made up each day". The number done is still announced to screen readers and visible when the day is opened. No data changes.

## ADDED Requirements

### Requirement: Marks show what was made up each day
The calendar SHALL mark every day on which at least one qadha (prayer or fasting) was recorded, using the Asia/Jakarta (WIB) day boundary. A marked day SHALL show one line in the prayer's colour for each of the five prayers made up that day, and a moon when a fast was made up. A prayer made up several times SHALL show one line. Misses, adjustments and baseline entries SHALL NOT produce a mark.

#### Scenario: Qadha logged
- **WHEN** a Subuh qadha was logged at 05:00 WIB on the 12th
- **THEN** the 12th shows one line in the Subuh colour, and the 11th is not marked

#### Scenario: Several prayers and a fast
- **WHEN** a Subuh, an Asr and a fasting qadha were recorded on the 12th
- **THEN** the 12th shows the Subuh and Asr lines and a moon

#### Scenario: Same prayer several times
- **WHEN** Subuh was made up 4 times on a day
- **THEN** the day shows one Subuh line, and opening the day lists all 4 entries

#### Scenario: Only a miss or adjustment
- **WHEN** a day has only a miss or an adjustment entry
- **THEN** that day is not marked

#### Scenario: Fasting qadha
- **WHEN** a fasting qadha was recorded for the 5th
- **THEN** the 5th shows a moon

#### Scenario: Entry with a larger amount
- **WHEN** one entry records 2 units of Subuh qadha on a day
- **THEN** the day shows one Subuh line and is announced as 2 qadha

#### Scenario: Screen reader
- **WHEN** a screen reader reads a marked day
- **THEN** it announces how many qadha were done
