# Tasks

## 1. Preference reads

- [x] 1.1 Make the saved-article and Collection preference reads in `discoveryPreference` fail independently while staying concurrent, and report `failed` only when a read failed and no usable vector remains; verify with new domain tests for a failed Collection read, a failed saved-article read, and a failure with nothing usable

## 2. Theme-aware edge copy

- [x] 2.1 Add the theme preference from the `slax-color-mode` cookie to the `/discovery` edge-copy key and skip the copy for an unrecognized value; verify with new unit tests for a dark-theme key and an unrecognized cookie

## 3. Verification

- [x] 3.1 Run the API and Web unit tests, the Web type check, the API layer architecture test, and `openspec validate --all --strict`
- [x] 3.2 In a running Web environment, render `/discovery` anonymously with and without a dark theme cookie and confirm the payload preference differs, so the key must vary by theme; record the results in `validation.md`
- [x] 3.3 Obtain the change requester's hands-on acceptance of the `/discovery` behavior and record it in `validation.md`
