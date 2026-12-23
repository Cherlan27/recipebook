# meal-plan-api Specification

## Purpose
Stores which recipe is planned for which day in one plan shared by all accounts, and keeps past entries as a history, also when a recipe is renamed or deleted.

## Requirements

### Requirement: Planned recipes of a period can be read
`GET /api/plan?from=<date>&to=<date>` SHALL answer all entries from `from` to `to`, both included, sorted by date and, within a day, in the order they were added. Each entry SHALL have `id`, `date` (`YYYY-MM-DD`), `recipe_id`, `name` and `time_minutes`. A missing or invalid date, or `from` after `to`, SHALL answer `422`.

#### Scenario: Week with entries
- **GIVEN** "Lasagne" is planned for 2026-12-21, "Curry" and then "Tomatensuppe" for 2026-12-27, and "Pfannkuchen" for 2026-12-28
- **WHEN** a client requests `/api/plan?from=2026-12-21&to=2026-12-27`
- **THEN** the answer is `200` with "Lasagne", "Curry" and "Tomatensuppe" in this order

#### Scenario: Period without entries
- **WHEN** a client requests a period without entries
- **THEN** the answer is `200` with an empty list

#### Scenario: Invalid period
- **WHEN** a client requests `/api/plan` without `to`, with `from=2026-02-30`, or with `from` after `to`
- **THEN** the answer is `422`

### Requirement: A recipe can be planned for a day
`POST /api/plan` with `date` and `recipe_id` SHALL store an entry and answer `201` with it. Past dates SHALL be allowed. A day SHALL hold any number of recipes, but each recipe only once: adding it again SHALL store nothing and answer `200` with the existing entry. An unknown recipe SHALL answer `404`, an invalid body `422`; both store nothing.

#### Scenario: Several recipes on one day
- **WHEN** a client plans two different recipes for 2026-12-24
- **THEN** both answers are `201` and the day has both entries

#### Scenario: Same recipe twice on one day
- **GIVEN** recipe 4 is planned for 2026-12-24
- **WHEN** a client plans recipe 4 for 2026-12-24 again
- **THEN** the answer is `200` with the existing entry and the day still has one entry

#### Scenario: Unknown recipe or invalid date
- **WHEN** a client plans recipe 999, which does not exist, or sends the date `2026-02-30`
- **THEN** the answer is `404` for the recipe and `422` for the date, and nothing is stored

### Requirement: A planned recipe can be removed
`DELETE /api/plan/{id}` SHALL remove the entry and answer `204`; the recipe SHALL remain. An unknown `id` SHALL answer `404`.

#### Scenario: Entry is removed
- **GIVEN** a planned recipe
- **WHEN** a client deletes its entry
- **THEN** the answer is `204`, the entry is gone and the recipe still exists

#### Scenario: Unknown entry
- **WHEN** a client deletes an entry that does not exist
- **THEN** the answer is `404`

### Requirement: Entries follow the recipe and survive it
An entry SHALL show the current name of its recipe. When the recipe is deleted, its entries SHALL remain with the last name, `recipe_id` `null` and `time_minutes` `null`. The database SHALL enforce this also for a delete that bypasses the API.

#### Scenario: Recipe is renamed
- **GIVEN** "Curry" is planned for 2026-12-24
- **WHEN** the recipe is renamed to "Rotes Curry"
- **THEN** the entry has the name "Rotes Curry"

#### Scenario: Recipe is deleted
- **GIVEN** "Curry" is planned for 2026-12-01 and 2026-12-24
- **WHEN** the recipe is deleted through the API
- **THEN** both entries remain with the name "Curry" and `recipe_id` `null`

#### Scenario: Recipe row is deleted directly in the database
- **GIVEN** a planned recipe
- **WHEN** its row is deleted with a direct database statement
- **THEN** the entry remains with the name and without a recipe

### Requirement: The planned dates of a recipe can be read
`GET /api/recipes/{id}/planned-dates` SHALL answer all dates on which the recipe is planned, in ascending order. An unknown recipe SHALL answer `404`.

#### Scenario: Dates in ascending order
- **GIVEN** recipe 4 is planned for 2026-12-29 and 2026-12-03
- **WHEN** a client requests its planned dates
- **THEN** the answer is `["2026-12-03", "2026-12-29"]`

#### Scenario: Recipe that was never planned
- **WHEN** a client requests the planned dates of a recipe without entries, and of an unknown recipe
- **THEN** the answers are `200` with an empty list and `404`

### Requirement: Planning needs a login and an upgrade keeps the data
All endpoints of the plan SHALL answer `401` without a valid session. Upgrading an existing database SHALL add the storage for the plan and SHALL NOT change recipes, tags or accounts.

#### Scenario: Without a session
- **WHEN** a client without a session calls an endpoint of the plan
- **THEN** the answer is `401` and nothing is read or stored

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database of the previous version with recipes, tags and accounts
- **WHEN** the application starts
- **THEN** all of them are unchanged and the plan is empty
