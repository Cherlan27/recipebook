## ADDED Requirements

### Requirement: Failed logins are limited per client address
After 20 failed logins from one client address within 15 minutes, further logins from it SHALL answer `429` with a `Retry-After` header in seconds, for any username and without a password check, until fewer than 20 failures lie within the last 15 minutes. A successful login SHALL NOT remove earlier failures of the address. Logins rejected with `429` SHALL NOT count. The limit per username SHALL stay as it is. The start of the limit SHALL give one entry in the container log.

#### Scenario: Many usernames from one address
- **GIVEN** 20 failed logins from one address in one minute, each with another username
- **WHEN** a login with a correct username and password follows from this address
- **THEN** it answers `429` with a `Retry-After` header, no cookie is set and no password hash is verified

#### Scenario: Other addresses are not affected
- **GIVEN** 20 failed logins from one address
- **WHEN** a correct login comes from another address
- **THEN** it succeeds

#### Scenario: Limit ends when failures are old
- **GIVEN** 20 failed logins from one address, the first one 15 minutes ago and the others later
- **WHEN** a correct login comes from this address
- **THEN** it succeeds

#### Scenario: Success does not clear the address
- **GIVEN** 19 failed logins from one address, then a successful one
- **WHEN** one more login fails and another login follows
- **THEN** the last login answers `429`

#### Scenario: Log entry
- **WHEN** 20 logins from one address fail and 3 more are rejected
- **THEN** the log has exactly one entry about the start of the limit per address, without any entered username or password

### Requirement: Client addresses come only from the own proxy
The application SHALL take the client address from forwarding headers only when the request comes from its own proxy. The proxy SHALL replace forwarding headers sent by clients.

#### Scenario: Forged address header through the proxy
- **GIVEN** the deployment containers run
- **WHEN** 20 failed logins with 20 different forged `X-Forwarded-For` values reach the proxy from one client, and one more login follows
- **THEN** the last login answers `429`
- **AND** this is verified by `make check-proxy`
