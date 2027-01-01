# christmas-greeting Specification

## Purpose
Describes when the Christmas greeting appears, what it shows, and how people close it or turn it off for the day.

## Requirements

### Requirement: Greeting on the Christmas days
On December 24, 25 and 26 of every year, by the local date of the device, the interface SHALL show the greeting above the first page that opens after the app is loaded, if a person is logged in. It SHALL decide this once per page load, when that first page opens; the login page does not count as a page here. The greeting SHALL NOT appear above the login page.

#### Scenario: Days with a greeting
- **GIVEN** "Anna" is logged in
- **WHEN** the app is loaded on December 24, 25 or 26, at the first or the last minute of the day
- **THEN** the greeting appears

#### Scenario: Days without a greeting
- **GIVEN** "Anna" is logged in
- **WHEN** the app is loaded on December 23 or 27, or on the 24th of another month
- **THEN** no greeting appears

#### Scenario: Loaded again
- **GIVEN** the greeting was closed on December 24 with "Continue", Escape or a tap
- **WHEN** the app is loaded again on the same day
- **THEN** the greeting appears again

#### Scenario: Login after the start
- **GIVEN** December 24 and no valid session
- **WHEN** a recipe address is opened and the user logs in
- **THEN** the login page appears without the greeting, and after the login the greeting appears above the recipe

#### Scenario: Page change after closing
- **GIVEN** the greeting was closed
- **WHEN** the user opens another page, or logs out and in again without loading the app again
- **THEN** no greeting appears

#### Scenario: Christmas starts while the app is open
- **GIVEN** the app was loaded on December 23
- **WHEN** the user opens another page on December 24 without loading the app again
- **THEN** no greeting appears

#### Scenario: Backend unreachable at the start
- **GIVEN** December 24, and the backend does not answer when the app is loaded
- **WHEN** the backend is back and the user opens another page
- **THEN** no greeting appears, neither before nor after

### Requirement: Content and closing
The greeting SHALL cover the whole window and show a Santa, the heading "Hoho, Merry Christmas", the button "Continue" and, as small text in the bottom right corner, the button "Don't show again today". It SHALL be a modal dialog named by its heading; the picture SHALL be hidden from screen readers. While it is open, the focus SHALL stay inside and the page behind it SHALL NOT scroll or take the focus. "Continue", Escape and a click or tap anywhere outside the buttons SHALL close it.

#### Scenario: Greeting is open
- **WHEN** the greeting appears
- **THEN** a modal dialog named "Hoho, Merry Christmas" is open, "Continue" has the focus, and Tab does not reach the page behind it

#### Scenario: Closing
- **GIVEN** the greeting is open above `#/recipes/5`
- **WHEN** the user presses "Continue", presses Escape, or taps an empty place or the Santa
- **THEN** the greeting is gone, recipe 5 is visible and usable, and the address is unchanged

#### Scenario: Layout
- **WHEN** the greeting is open at 320 x 568, 390 x 844, 568 x 320 and 1280 x 850 px
- **THEN** it covers the window, nothing scrolls sideways, the Santa, the heading and both buttons are completely visible, and both buttons are at least 44 px high and do not overlap, with "Don't show again today" in the bottom right corner

### Requirement: Not again today
"Don't show again today" SHALL close the greeting and SHALL keep it away on this device for the rest of the local day, for every person who uses this browser. If the browser cannot store or read this choice, the app SHALL work as without it.

#### Scenario: Turned off for today
- **GIVEN** the greeting is open on December 24
- **WHEN** the user presses "Don't show again today" and loads the app again on the same day
- **THEN** the greeting closes and does not appear again

#### Scenario: Next day
- **GIVEN** the user pressed "Don't show again today" on December 24
- **WHEN** the app is loaded on December 25
- **THEN** the greeting appears

#### Scenario: Storage is not available
- **GIVEN** reading and writing the browser storage fail
- **WHEN** the app is loaded on December 24 and the user presses "Don't show again today"
- **THEN** the greeting appears and closes, and the app works without an error

### Requirement: The Santa laughs
When the greeting appears, the head and the mouth of the Santa SHALL move for at most 5 seconds; then he SHALL keep smiling without motion. If the system asks for reduced motion, he SHALL NOT move.

#### Scenario: Laughing
- **WHEN** the greeting appears
- **THEN** the animations of head and mouth run and end within 5 seconds

#### Scenario: Reduced motion
- **GIVEN** the system setting for reduced motion is on
- **WHEN** the greeting appears
- **THEN** the Santa has no animation
