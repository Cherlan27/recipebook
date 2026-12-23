## ADDED Requirements

### Requirement: The overview shows photos on the cards
A card of a recipe with a photo SHALL show the small version on top, over the full width of the card. A card without a photo SHALL show no photo area below 640 px. From 640 px it SHALL show a placeholder of the same height if at least one listed recipe has a photo, and no photo area if none has one. A photo that cannot be loaded SHALL be replaced by the placeholder. Photos SHALL have an empty alternative text, because the name is next to them.

#### Scenario: Recipes with and without a photo
- **GIVEN** the list contains a recipe with a photo and one without
- **WHEN** the overview is opened at 390 px and at 1280 px
- **THEN** the first card shows its photo at both widths
- **AND** the second card has no photo area at 390 px and a placeholder at 1280 px, and the names in one row are aligned

#### Scenario: No recipe has a photo
- **GIVEN** no listed recipe has a photo
- **WHEN** the overview is opened at 1280 px
- **THEN** no card has a photo area

#### Scenario: Photo cannot be loaded on the overview
- **GIVEN** a recipe with a photo whose image request fails
- **WHEN** the overview is opened
- **THEN** its card shows the placeholder instead of a broken image

### Requirement: The recipe page shows the photo
The detail view of a recipe with a photo SHALL show the large version with the alternative text "Photo of <name>", above the title below 640 px and beside it from 640 px. The height SHALL be 140 px below 640 px, 210 px from 640 px and 240 px from 1024 px, for landscape and portrait photos. Without a photo the page SHALL look as before. If the photo cannot be loaded, the area SHALL show "Photo could not be loaded".

#### Scenario: Landscape and portrait photo
- **GIVEN** one recipe with a landscape and one with a portrait photo
- **WHEN** their detail views are opened at 390, 768 and 1280 px
- **THEN** the photo area is 140, 210 and 240 px high for both, filled without distortion

#### Scenario: Recipe without a photo
- **WHEN** the detail view of a recipe without a photo is opened
- **THEN** it shows no photo and no placeholder

#### Scenario: Photo cannot be loaded on the recipe page
- **GIVEN** a recipe with a photo whose image request fails
- **WHEN** its detail view is opened
- **THEN** it shows "Photo could not be loaded" and the rest of the recipe

### Requirement: A photo is chosen in the form
The form SHALL have a section "Photo" with a preview. Without a photo it SHALL offer "Choose photo", with a stored photo "Replace photo" and "Remove photo", with a newly chosen photo "Choose another" and "Undo", and after removing "Keep photo" and "Choose photo". "Undo" and "Keep photo" SHALL return to the stored photo, or to no photo if there is none. Nothing SHALL be sent before the form is saved. A changed photo SHALL count as an unsaved change.

#### Scenario: Photo for a new recipe
- **GIVEN** the user filled the name and chose a photo, which the preview shows
- **WHEN** the user activates "Create recipe"
- **THEN** the recipe is created, then the photo is uploaded, and the detail view shows it

#### Scenario: New photo is undone
- **GIVEN** the edit form of a recipe with a photo, and a newly chosen photo
- **WHEN** the user activates "Undo"
- **THEN** the preview shows the stored photo, and leaving the form asks nothing

#### Scenario: Photo is removed
- **GIVEN** the edit form of a recipe with a photo
- **WHEN** the user activates "Remove photo" and then "Save changes"
- **THEN** the form first says "The photo will be removed when you save", and after saving the recipe has no photo

#### Scenario: Leaving with a chosen photo
- **GIVEN** the user only chose a photo
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears, and discarding sends nothing

### Requirement: Unsuitable files are refused in the form
The form SHALL refuse a file above 15 MB and a file that is not a JPEG, PNG or WebP as soon as it is chosen, with the message at the photo, and keep the previous photo. The message SHALL be announced by screen readers and connected to the choose button together with the hint on formats and size. The focus SHALL stay on the choose button.

#### Scenario: File too large
- **GIVEN** a recipe with a photo
- **WHEN** the user chooses a JPEG of 22 MB
- **THEN** the form says "This photo is 22 MB. Choose one up to 15 MB." and still shows the current photo
- **AND** the message has the role `alert`, and the focus is on "Replace photo"

#### Scenario: Wrong file type
- **WHEN** the user chooses a PDF
- **THEN** the form says "This file type does not work. Choose a JPEG, PNG or WebP photo."

#### Scenario: Suitable file after an error
- **GIVEN** the form shows an error at the photo
- **WHEN** the user chooses a suitable photo
- **THEN** the error disappears and the preview shows the photo

### Requirement: A failed photo does not cost the recipe
While the photo is sent, the submit button SHALL be disabled and show "Uploading photo …". If the recipe was saved but the photo was not, the form SHALL stay open with the focused alert "The recipe is saved, but the photo is not" and the reason. It SHALL then offer "Leave without photo", which opens the detail view and asks only if a field other than the photo was changed since. After a failed connection it SHALL offer "Try again"; after a refusal by the server it SHALL drop the file, ask for another one and offer "Save changes". A repeated save SHALL first send changed fields and SHALL never create a second recipe.

#### Scenario: Upload fails and is repeated
- **GIVEN** a new recipe whose photo upload fails because of the connection
- **WHEN** the user activates "Try again" and the upload works
- **THEN** the API received exactly one create request, no replace request and two uploads
- **AND** the detail view shows the photo

#### Scenario: Field is changed before the repeated save
- **GIVEN** the alert after a failed upload
- **WHEN** the user changes the ingredients and activates "Try again"
- **THEN** the recipe is replaced with the new ingredients, then the photo is uploaded

#### Scenario: Server refuses the photo
- **GIVEN** a chosen photo that the server answers with `422`
- **WHEN** the recipe is saved
- **THEN** the alert shows "This photo could not be read. Choose another one.", the preview is back to the stored photo or empty, and there is no "Try again"

#### Scenario: Leave without photo
- **GIVEN** the alert after a failed upload and no other change
- **WHEN** the user activates "Leave without photo"
- **THEN** the detail view of the saved recipe opens without a question

#### Scenario: Session ends before the upload
- **GIVEN** the recipe was created and the upload answers `401`
- **WHEN** the user logs in again in the dialog
- **THEN** the photo is uploaded, and no second recipe is created

### Requirement: The photo layout follows the approved mockups
The photo parts of the overview, the recipe page and the form SHALL match the mockups in `docs/design/issue-4-recipe-photo/` at 390, 768 and 1280 px. No page SHALL scroll sideways from 320 px. The photo buttons SHALL be at least 44 px high, and texts SHALL have a contrast of at least 4.5:1.

#### Scenario: Layout at each width
- **WHEN** the overview, a recipe page and the form with a photo are opened at 320, 390, 768 and 1280 px
- **THEN** nothing scrolls sideways, and the photo buttons are at least 44 px high

#### Scenario: Manual acceptance of the photos
- **GIVEN** the application runs with real photos
- **WHEN** the product owner creates, replaces and removes a photo on a phone, once from the camera and once from the gallery
- **THEN** the pages and states match the mockups, and the photos are the right way up
- Verified manually by the product owner.
