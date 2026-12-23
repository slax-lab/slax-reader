## Purpose

Defines how the Reader Web snapshot side panel responds to its keyboard shortcut, so a reader can always open and close it with the same keys without losing native redo.

## ADDED Requirements

### Requirement: macOS shortcut works in every field without taking redo

On macOS, a snapshot page with at least one side panel SHALL toggle the side panel on Control+Shift+Z wherever focus is, including text fields. Command+Shift+Z SHALL NOT toggle the side panel and SHALL keep its native behavior.

#### Scenario: Close the panel from the AI Chat box on macOS

- **WHEN** a macOS reader opens the side panel with Control+Shift+Z and focus moves into the AI Chat message box
- **AND** the reader presses Control+Shift+Z again
- **THEN** the side panel closes

#### Scenario: Native redo on macOS

- **WHEN** a macOS reader presses Command+Shift+Z in any text field
- **THEN** the side panel does not change and the field receives the key

### Requirement: Windows and Linux shortcut works in side-panel fields

On Windows and Linux, a snapshot page with at least one side panel SHALL toggle the side panel on Ctrl+Shift+Z when focus is outside editable fields or in a text field inside the side panel. When focus is in an editable field outside the side panel, the shortcut SHALL leave the key to the field's native behavior.

#### Scenario: Close the panel from the AI Chat box on Windows

- **WHEN** a Windows reader opens the side panel with Ctrl+Shift+Z and focus moves into the AI Chat message box
- **AND** the reader presses Ctrl+Shift+Z again
- **THEN** the side panel closes

#### Scenario: Redo outside the panel on Windows

- **WHEN** focus is in an editable field outside the side panel, such as the article title editor, and a Windows reader presses Ctrl+Shift+Z
- **THEN** the side panel does not change and the field receives the key

### Requirement: Repeated toggling

The side-panel shortcut SHALL alternate the panel between open and closed on every press without the reader moving focus, and closing the panel SHALL NOT leave focus on a control inside the hidden panel.

#### Scenario: Toggle several times in a row

- **WHEN** a reader presses the side-panel shortcut several times in a row while the AI Chat box auto-focuses on opening
- **THEN** the panel opens and closes on every press
- **AND** after each close, focus is not inside the side panel
