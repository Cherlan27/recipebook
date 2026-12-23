## MODIFIED Requirements

### Requirement: Login layout follows the approved mockups
The login page, its states, the header and the dialog SHALL match the mockups in `docs/design/issue-5-login/` at 390, 768 and 1280 px. The colors SHALL follow `docs/design/issue-32-sage-colors/`. Touch targets SHALL be at least 44 px and text contrast at least 4.5:1. A long username SHALL be cut off with "…" and not push "Log out" out of the page.

#### Scenario: Manual acceptance of the login against the mockups
- **GIVEN** the application runs locally with an account "Anna" and one with a long username
- **WHEN** the login page, its error states, the header, and the dialog after an ended session are opened at 390, 768 and 1280 px
- **THEN** they match the mockups
- Verified manually by the product owner before merge.
