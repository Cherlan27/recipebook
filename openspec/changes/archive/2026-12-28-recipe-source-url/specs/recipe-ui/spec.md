## ADDED Requirements

### Requirement: The recipe page shows the source
The detail view of a recipe with a source SHALL show "Source" and a link beside the tags. The link text SHALL be the domain without a leading `www.`, and the link SHALL open the stored address in a new tab without giving that page access to the app. Screen readers SHALL get the addition "(opens in a new tab)". Without a source the page SHALL look as before.

#### Scenario: Recipe with a source
- **GIVEN** a recipe with the tags "main" and "pasta" and the source `https://www.example.com/soup?id=7`
- **WHEN** its detail view is opened
- **THEN** it shows the tags, "Source" and the link "example.com" to `https://www.example.com/soup?id=7`
- **AND** the link has `target="_blank"` and `rel="noopener noreferrer"`, and its accessible name is "example.com (opens in a new tab)"

#### Scenario: Shown domain
- **THEN** the shown domain is `example.com` for `HTTPS://WWW.Example.com:8443/Soup`, `käse.example.de` for `https://käse.example.de`, and `192.168.1.5` for `http://192.168.1.5:8080/soup`

#### Scenario: Source without tags
- **GIVEN** a recipe with a source and no tags
- **WHEN** its detail view is opened
- **THEN** it shows the source and no empty tag list

#### Scenario: Recipe without a source
- **WHEN** the detail view of a recipe without a source is opened
- **THEN** it shows no "Source" and no link to another page
- **AND** the distances between tiles, tags and the plan row are the same as without this feature

#### Scenario: Layout of the source at each width
- **GIVEN** recipes with a short domain, with six tags, and with a domain of more than 60 characters
- **WHEN** their detail views are opened at 320, 390, 768 and 1280 px
- **THEN** the page does not scroll sideways, and the link is at least 44 px high
- **AND** a source that fits stands on the line of the tags; otherwise it stands below them and does not overlap them
- **AND** a domain that is wider than the line is cut with "…", and the icon stays visible

### Requirement: The source is entered in the form
The form SHALL have the optional field "Source" below the tags, with the placeholder "e.g. www.example.com/soup" and the hint "Web address of the original recipe. Leave it empty if there is none." It SHALL send the trimmed text, or an empty source when the field is empty. A change of the field SHALL count as an unsaved change.

#### Scenario: Recipe with a source is created
- **WHEN** the user enters a name and `www.example.com/soup` as source and creates the recipe
- **THEN** the API receives `source_url` `"www.example.com/soup"`
- **AND** the detail view links to `https://www.example.com/soup`

#### Scenario: Source is changed and removed
- **GIVEN** the edit form of a recipe with the source `https://www.example.com/soup`
- **THEN** the field shows the full address
- **WHEN** the user clears the field and saves
- **THEN** the API receives an empty source, and the detail view shows no "Source"

#### Scenario: Source is refused
- **GIVEN** the user entered a name, a tag and the source "Omas Kochbuch, Seite 12"
- **WHEN** the user saves and the API answers `422` for `source_url`
- **THEN** the message appears under "Source" and in the summary at the top, whose link leads to the field
- **AND** the field is marked as invalid and connected to the hint and the message
- **AND** all entered values are still in the form

#### Scenario: Leaving with a changed source
- **GIVEN** the user changed only the source
- **WHEN** the user activates "Cancel"
- **THEN** the question "Discard your changes?" appears

### Requirement: The source layout follows the approved mockups
The source in the form and on the recipe page SHALL match the mockups in `docs/design/issue-44-recipe-source-url/` at 390, 768 and 1280 px. Its texts SHALL have a contrast of at least 4.5:1.

#### Scenario: Contrast of the source
- **WHEN** a recipe page with a source and the form are shown
- **THEN** the label "Source", the link and the hint have a contrast of at least 4.5:1

#### Scenario: Manual acceptance of the source
- **GIVEN** the application runs locally
- **WHEN** a recipe gets a source, is opened, and loses the source again at 390, 768 and 1280 px
- **THEN** the pages match the mockups, and the link opens the original in a new tab
- Verified manually by the product owner before merge.
