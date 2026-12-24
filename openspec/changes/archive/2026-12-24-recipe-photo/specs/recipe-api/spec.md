## ADDED Requirements

### Requirement: Recipe answers name the photo
Every entry of the list answer and every answer in the format of the detail endpoint SHALL contain `photo`: a text that changes with every new photo, or `null` without a photo. Creating and replacing a recipe SHALL ignore `photo` in the body, and replacing a recipe SHALL keep its photo.

#### Scenario: Recipes with and without a photo
- **GIVEN** recipe A with a photo and recipe B without one
- **WHEN** a client requests the list and both details
- **THEN** `photo` is the same text in the list entry and the detail of A, and `null` for B

#### Scenario: Recipe with a photo is replaced
- **GIVEN** a recipe with a photo
- **WHEN** a client puts a new name for the recipe
- **THEN** the answer has the new name and the same `photo` as before
