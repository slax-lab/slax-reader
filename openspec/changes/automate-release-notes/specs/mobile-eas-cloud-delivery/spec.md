# Spec Delta

## MODIFIED Requirements

### Requirement: Cloud builds cover both platforms and are submitted for internal testing

The workflow SHALL run `eas build --platform all --profile production --non-interactive --no-wait --auto-submit`. Each finished build SHALL be submitted with the `production` submit profile: iOS to TestFlight and Android to the Play internal track. When generated iOS notes are available the trigger SHALL pass them as the TestFlight "What to Test"; a failed or missing notes job SHALL NOT prevent the trigger. The workflow SHALL NOT write App Store version metadata; that happens when the build reaches `main`. Android notes SHALL be published only in the workflow summary and artifact. The workflow SHALL NOT submit for App Store review or promote beyond the Play internal track. GitHub SHALL provide only `EXPO_TOKEN` and `DEEPSEEK_API_KEY`; EAS environment/file secrets, signing credentials and submission credentials remain EAS-owned.

#### Scenario: Successful trigger

- **WHEN** all preconditions pass
- **THEN** iOS and Android EAS builds are queued with auto-submit and the workflow exits without waiting for them

#### Scenario: Store submission

- **WHEN** the builds complete on EAS
- **THEN** the iOS build is uploaded to TestFlight and the Android build to the Play internal track
- **AND** no App Store review submission or Play promotion beyond the internal track occurs

#### Scenario: Notes generation fails

- **WHEN** the notes job fails
- **THEN** the EAS builds are still triggered without "What to Test" text and no store text is written
