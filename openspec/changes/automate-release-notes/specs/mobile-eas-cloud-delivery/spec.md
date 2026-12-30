# Spec Delta

## MODIFIED Requirements

### Requirement: Cloud builds cover both platforms and are submitted for internal testing

The workflow SHALL run `eas build --platform all --profile production --non-interactive --no-wait --auto-submit`. Each finished build SHALL be submitted with the `production` submit profile: iOS to TestFlight and Android to the Play internal track. The trigger SHALL NOT pass `--what-to-test` or any other submission changelog, because EAS rejects a submission changelog outside the Enterprise plan. The workflow SHALL NOT generate release notes or write App Store version metadata; that happens when the build reaches `main`. The workflow SHALL NOT submit for App Store review or promote beyond the Play internal track. GitHub SHALL provide only `EXPO_TOKEN`; EAS environment/file secrets, signing credentials and submission credentials remain EAS-owned.

#### Scenario: Successful trigger

- **WHEN** all preconditions pass
- **THEN** iOS and Android EAS builds are queued with auto-submit and the workflow exits without waiting for them

#### Scenario: Store submission

- **WHEN** the builds complete on EAS
- **THEN** the iOS build is uploaded to TestFlight and the Android build to the Play internal track
- **AND** no App Store review submission or Play promotion beyond the internal track occurs

#### Scenario: No submission changelog

- **WHEN** the iOS build is submitted to TestFlight
- **THEN** the submission carries no changelog and no store text is written from `dev`
