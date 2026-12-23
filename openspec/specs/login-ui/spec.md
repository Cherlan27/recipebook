# login-ui Specification

## Purpose
Describes how people log in and out in the user interface, and what happens when a session has expired while they use it.

## Requirements

### Requirement: Pages need a login
Without a valid session the interface SHALL show the login page instead of any other page, and SHALL open the wanted page after the login. Only addresses inside the app SHALL be accepted as the wanted page.

#### Scenario: Deep link without a session
- **GIVEN** no valid session
- **WHEN** `#/recipes/5` is opened and the user logs in
- **THEN** the login page appears first, without the expired notice, and recipe 5 after the login

#### Scenario: Filters survive the login
- **GIVEN** no valid session
- **WHEN** `#/?q=soup&tags=main` is opened and the user logs in
- **THEN** the overview opens with the same search and tag

#### Scenario: Foreign address is ignored
- **WHEN** the user logs in on a login page whose wanted page is `//example.com` or `https://example.com`
- **THEN** the overview opens

#### Scenario: Backend unreachable at the start
- **GIVEN** the backend does not answer
- **WHEN** the overview is opened
- **THEN** it shows its hint that the backend is not reachable, not the login page

### Requirement: Login form
The login page SHALL show the fields "Username" and "Password", a "Show" button for the password, the button "Log in" and the hint for a forgotten password. The fields SHALL support password managers. The page SHALL show no header.

#### Scenario: Successful login
- **WHEN** the user enters correct values and presses Enter
- **THEN** the overview opens

#### Scenario: Empty fields
- **WHEN** the form is sent with both fields empty
- **THEN** "Enter your username." and "Enter your password." appear at the fields, and no request is sent

#### Scenario: Wrong credentials
- **WHEN** the API answers `401`
- **THEN** the alert "Login failed – The username or password is wrong." appears, the username stays, and the password is empty

#### Scenario: Too many attempts
- **WHEN** the API answers `429` with `Retry-After: 30`
- **THEN** the alert "Too many failed attempts" counts the seconds down visibly, and "Log in" is disabled
- **AND** screen readers get only the start text and, after 30 seconds, "You can try again now."; then "Log in" is enabled again

#### Scenario: Server not reachable
- **WHEN** the login request gets no answer or a server error
- **THEN** the alert "Login is not possible right now" appears and both inputs stay

#### Scenario: Login is running
- **WHEN** the login request is running
- **THEN** the button shows "Logging in …", the inputs are disabled, a status region announces it, and a second submit sends no request

#### Scenario: Show the password
- **WHEN** "Show" is pressed
- **THEN** the password is readable and the button is called "Hide", for screen readers "Hide password"; pressing it again hides the password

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

### Requirement: Expired session while reading
When a request of the overview or the detail view, the loading of the form, or a delete gets `401`, the interface SHALL show the login page with the notice "Please log in again" and return to the same page after the login. A delete SHALL not be repeated automatically.

#### Scenario: Session expired on a page
- **GIVEN** a user whose session has expired
- **WHEN** the overview, a recipe or the edit form requests its data
- **THEN** the login page with the notice appears, and the same page opens after the login

#### Scenario: Session expired on delete
- **GIVEN** an expired session on the detail page
- **WHEN** the user confirms the delete
- **THEN** the login page with the notice appears, and after the login the recipe is shown and not deleted

### Requirement: Expired session while saving keeps the input
When saving a recipe gets `401`, a login dialog SHALL open above the form, with the username filled in and the focus in the password field. The input SHALL stay. "Log in and save" SHALL log in and repeat the save.

#### Scenario: Log in and save
- **GIVEN** a form with input and an expired session
- **WHEN** the user saves, enters the password and presses "Log in and save"
- **THEN** the recipe is saved once with the input, and its page opens

#### Scenario: Wrong password in the dialog
- **WHEN** the login in the dialog gets `401`
- **THEN** the dialog stays open with the "Login failed" alert, the username stays, the password is empty, and the form keeps its input

#### Scenario: Not now
- **WHEN** the user presses "Not now" or Escape in the dialog
- **THEN** the dialog closes, the form keeps its input, and the next save opens the dialog again

#### Scenario: Keyboard in the dialog
- **WHEN** the dialog opens and is closed again
- **THEN** the focus starts in the password field and returns to the save button

#### Scenario: Save fails after the login
- **WHEN** the repeated save gets a validation error
- **THEN** the dialog is closed and the form shows the error as usual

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
