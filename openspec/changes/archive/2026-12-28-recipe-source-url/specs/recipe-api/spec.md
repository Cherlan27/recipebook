## ADDED Requirements

### Requirement: A recipe can name its source
Creating and replacing a recipe SHALL accept an optional `source_url`. Every answer in the format of the detail endpoint SHALL contain `source_url`: the stored address, or `null` without a source. A `source_url` that is missing, `null`, empty or only whitespace SHALL be stored as `null`. The entries of the list answer SHALL NOT contain `source_url`.

#### Scenario: Recipe with a source is created
- **WHEN** a client posts a valid recipe with `source_url` `"https://www.example.com/soup?id=7#steps"`
- **THEN** the answer is `201` with the same `source_url`
- **AND** `GET /api/recipes/{id}` returns the same `source_url`
- **AND** its entry in the list has no `source_url` key

#### Scenario: Source is removed
- **GIVEN** three recipes with a source
- **WHEN** a client replaces them with `source_url` `null`, `"  "` and without `source_url`
- **THEN** every answer is `200` with `source_url` `null`

### Requirement: The address of a source is completed and checked
The system SHALL trim the address and SHALL put `https://` in front when it does not start with `http://` or `https://` in any case. It SHALL store the result only if it is a web address: without whitespace, without a user name, with a host that is an IPv4 address or a name of at least two labels, and with a valid port if one is given. Otherwise create and replace SHALL answer `422`, name `source_url` with the message "This is not a web address. Enter only the address, for example www.example.com/soup." and store nothing.

#### Scenario: Missing scheme is added
- **WHEN** a client posts recipes with the `source_url` `" www.example.com/soup "`, `"example.com"` and `"example.com:8443/soup"`
- **THEN** the stored addresses are `"https://www.example.com/soup"`, `"https://example.com"` and `"https://example.com:8443/soup"`

#### Scenario: Complete addresses stay as they are
- **WHEN** a client posts recipes with the `source_url` `"http://192.168.1.5:8080/soup"`, `"HTTPS://Example.com/Soup"` and `"https://käse.example.de/rezept"`
- **THEN** the stored addresses are the same texts

#### Scenario: Other text is rejected
- **WHEN** a client posts a valid recipe with one of the `source_url` values `"Omas Kochbuch, Seite 12"`, `"Kochbuch"`, `"S.12"`, `"Soup https://www.example.com/soup"`, `"https://"`, `"https://localhost/soup"`, `"https://example.com:99999/soup"`
- **THEN** the answer is `422` and names only `source_url`, with the message for the user
- **AND** no recipe is stored

#### Scenario: Unsafe addresses are rejected
- **WHEN** a client posts a valid recipe with one of the `source_url` values `"javascript:alert(1)"`, `"JavaScript://example.com/%0aalert(1)"`, `"data:text/html,<b>x</b>"`, `"mailto:anna@example.com"`, `"ftp://example.com/soup"`, `"https://example.com@evil.example"`, `"https://example.com\\@evil.example"`
- **THEN** the answer is `422` and names only `source_url`
- **AND** no recipe is stored

#### Scenario: Rejected replace keeps the stored source
- **GIVEN** a recipe with the source `"https://www.example.com/soup"`
- **WHEN** a client replaces it with a new name and `source_url` `"Kochbuch"`
- **THEN** the answer is `422`, and the recipe keeps its name and source
