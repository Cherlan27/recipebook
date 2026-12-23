## MODIFIED Requirements

### Requirement: Header with account and logout
Every page after login SHALL show a header with the brand as a link to the overview, a navigation with "Recipes" and "Calendar", the username and "Log out". The navigation SHALL mark the area of the current page, also without color; the recipe pages and the form belong to "Recipes".

#### Scenario: Header content
- **GIVEN** "Anna" is logged in
- **WHEN** the overview, a recipe and the form are opened
- **THEN** each shows the header with "Recipebook", "Anna" and "Log out"

#### Scenario: Logout
- **WHEN** "Log out" is pressed
- **THEN** the session is ended on the server, the login page appears without the expired notice, and the header is gone

#### Scenario: Logout with unsaved input
- **GIVEN** a recipe form with unsaved input
- **WHEN** "Log out" is pressed and "Keep editing" is chosen
- **THEN** the form stays with its input and no logout is sent

#### Scenario: Logout fails
- **GIVEN** the backend does not answer
- **WHEN** "Log out" is pressed
- **THEN** a message says that the logout failed, the previous page appears again, and the header still shows the username

#### Scenario: Navigation between the areas
- **WHEN** the user opens the overview and activates "Calendar" and then "Recipes"
- **THEN** the calendar and then the overview open, and the navigation marks the open area each time

#### Scenario: Navigation with unsaved input
- **GIVEN** a recipe form with unsaved input
- **WHEN** the user activates "Calendar" and chooses "Keep editing"
- **THEN** the form stays with its input

### Requirement: Login layout follows the approved mockups
The login page, its states and the dialog SHALL match the mockups in `docs/design/issue-5-login/`, the header with its navigation those in `docs/design/issue-33-week-calendar/`, at 390, 768 and 1280 px. The navigation SHALL be a row of its own below 1024 px and inside the header from 1024 px, and nothing SHALL scroll sideways from 320 px on. The colors SHALL follow `docs/design/issue-32-sage-colors/`. Touch targets SHALL be at least 44 px and text contrast at least 4.5:1. A long username SHALL be cut off with "…" and not push "Log out" out of the page.

#### Scenario: Manual acceptance of the login against the mockups
- **GIVEN** the application runs locally with an account "Anna" and one with a long username
- **WHEN** the login page, its error states, the header, and the dialog after an ended session are opened at 390, 768 and 1280 px
- **THEN** they match the mockups
- Verified manually by the product owner before merge.

#### Scenario: Navigation layout
- **GIVEN** a user with a long username
- **WHEN** the header is shown at 320, 390, 768, 1024 and 1280 px
- **THEN** the navigation is a row below the brand up to 1023 px and beside it from 1024 px, its links are at least 44 px high, and "Log out" stays visible
