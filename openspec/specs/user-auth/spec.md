# user-auth Specification

## Purpose
Describes who can use the application: accounts, login sessions, protection of the API, and how the operator manages accounts.

## Requirements

### Requirement: The API needs a login
Every API endpoint except `GET /health` and `POST /api/auth/login` SHALL answer `401` when the request has no valid session, before it reads or changes data. This SHALL also hold for endpoints added later.

#### Scenario: Request without a session
- **WHEN** any registered API endpoint except the two public ones is requested without a session cookie
- **THEN** it answers `401`
- **AND** the check covers every registered endpoint automatically, including `/api/recipes` and `/api/tags`

#### Scenario: Write without a session changes nothing
- **GIVEN** a stored recipe
- **WHEN** it is deleted without a session
- **THEN** the answer is `401` and the recipe still exists

#### Scenario: Unknown session token
- **WHEN** a request carries a session cookie with an unknown token
- **THEN** it answers `401`

#### Scenario: Health stays public
- **WHEN** `GET /health` is requested without a session
- **THEN** it answers `200`

#### Scenario: Shared recipe book
- **GIVEN** two accounts, and a recipe created by the first
- **WHEN** the second account lists the recipes and changes that recipe
- **THEN** both requests succeed

### Requirement: Login creates a session
`POST /api/auth/login` SHALL take `username` and `password`. With correct values it SHALL answer `200` with `{"username": ...}` and set a session cookie that is `HttpOnly`, `SameSite=Lax`, valid for the path `/` and 30 days. The username SHALL be compared without regard to case and surrounding spaces. The cookie SHALL be `Secure` when the deployment switches this on.

#### Scenario: Correct login
- **GIVEN** the account "Anna"
- **WHEN** she logs in as " anna " with the correct password
- **THEN** the answer is `200` with the username "Anna"
- **AND** the cookie has `HttpOnly`, `SameSite=Lax`, `Path=/` and a lifetime of 30 days
- **AND** the recipe list answers `200` with this cookie

#### Scenario: Secure cookie by configuration
- **WHEN** a login succeeds with the secure cookie switched on, and another with the default configuration
- **THEN** only the first cookie has the `Secure` attribute

#### Scenario: Current user
- **WHEN** `GET /api/auth/me` is requested with a valid session
- **THEN** it answers `200` with the username

### Requirement: A failed login does not reveal accounts
A wrong password, an unknown username, a blocked account and an overlong value SHALL give the same `401` answer with the same body and no cookie.

#### Scenario: Same answer for every reason
- **GIVEN** an account and a blocked account
- **WHEN** a login fails because of a wrong password, an unknown username, the blocked account with its correct password, and an overlong password
- **THEN** all four answers have the status `401` and equal bodies, and none sets a cookie

#### Scenario: Unknown username also costs a password check
- **WHEN** a login uses an unknown username
- **THEN** one password hash is verified, as for a known username

### Requirement: Secrets are stored only as hashes
The database SHALL store passwords only as Argon2id hashes and session tokens only as hashes.

#### Scenario: Database content
- **WHEN** an account was created and has logged in
- **THEN** the stored password value is an Argon2id hash
- **AND** neither the password nor the token from the cookie occurs in the `users` and `sessions` tables

### Requirement: Sessions expire and are extended by use
A session SHALL end 30 days after its last extension. Use of a session SHALL extend it to 30 days again when its last extension is at least one day old, and send the cookie with the new lifetime.

#### Scenario: Expired session
- **GIVEN** a session that was last extended 30 days ago
- **WHEN** it is used
- **THEN** the answer is `401`

#### Scenario: Use extends the session
- **GIVEN** a session that was extended 29 days ago
- **WHEN** it is used, and used again 29 days later
- **THEN** both answers are `200`
- **AND** the first answer sets the cookie again

#### Scenario: No write on every request
- **GIVEN** a session that was extended one hour ago
- **WHEN** it is used
- **THEN** its stored end does not change and no cookie is set

#### Scenario: Login removes expired sessions
- **GIVEN** an expired session
- **WHEN** any account logs in
- **THEN** the expired session is no longer stored

### Requirement: Logout ends the session
`POST /api/auth/logout` SHALL delete the session of the request, clear the cookie and answer `204`. Other sessions of the account SHALL stay valid.

#### Scenario: Token does not work after logout
- **GIVEN** one account with sessions on two devices
- **WHEN** the first device logs out
- **THEN** the old token of the first device gives `401`
- **AND** the second device still gets `200`

### Requirement: Repeated failed logins are slowed down
After 5 failed logins in a row for one username, further logins for it SHALL answer `429` with a `Retry-After` header in seconds for 30 seconds, without a password check. After the wait, each further failure SHALL start a new wait. A successful login or 15 minutes without a failure SHALL reset the count. Unknown usernames SHALL be treated the same way.

#### Scenario: Sixth attempt has to wait
- **GIVEN** 5 failed logins for "anna"
- **WHEN** a sixth login with the correct password follows 10 seconds later
- **THEN** it answers `429` with `Retry-After: 20` and no cookie

#### Scenario: Login after the wait
- **GIVEN** 5 failed logins for "anna"
- **WHEN** the correct password is sent after 30 seconds
- **THEN** the login succeeds and the count is reset

#### Scenario: Failure after the wait
- **GIVEN** 5 failed logins for "anna" and 30 seconds passed
- **WHEN** one more login fails
- **THEN** the next login answers `429`

#### Scenario: Count resets after 15 minutes
- **GIVEN** 4 failed logins for "anna", the last one 15 minutes ago
- **WHEN** another login fails
- **THEN** the next login is checked and does not answer `429`

#### Scenario: Unknown username is slowed down too
- **WHEN** 6 logins for an unknown username follow each other
- **THEN** the sixth answers `429`

#### Scenario: Other accounts are not affected
- **GIVEN** 5 failed logins for "anna"
- **WHEN** "ben" logs in with the correct password
- **THEN** the login succeeds

### Requirement: Logins are logged without secrets
The container log SHALL contain an entry for every successful login, every failed login, and every start of a wait. An entry SHALL name the account if it exists. For an unknown username the entry SHALL say so without the entered value, because people sometimes type a password into the username field. No entry SHALL contain a password or a session token. Logins rejected with `429` SHALL NOT add entries of their own.

#### Scenario: Successful and failed login in the log
- **GIVEN** the account "Anna"
- **WHEN** a login for "anna" fails and the next one succeeds
- **THEN** the log has one warning about the failure and one info entry about the success, both with "Anna"
- **AND** neither the passwords nor the session token occur in the log

#### Scenario: Unknown username in the log
- **WHEN** a login uses an unknown username
- **THEN** the log has a warning about an unknown username, without the entered username and password

#### Scenario: Start of a wait in the log
- **WHEN** 5 logins for "anna" fail and 3 more are rejected with `429`
- **THEN** the log has 5 warnings about failures and one about the wait, and none for the rejected logins

### Requirement: The operator manages accounts with a command
A command on the server SHALL add an account, set a new password, block an account and unblock it. It SHALL ask for a password twice without showing it and never take it as an argument. A password SHALL have 12 to 128 characters, a username 1 to 50 characters after trimming. A new password and blocking SHALL end all sessions of the account. An error SHALL be named, change nothing and give a non-zero exit code.

#### Scenario: Add an account
- **WHEN** the operator adds "Anna" and enters a valid password twice
- **THEN** the exit code is 0 and Anna can log in

#### Scenario: Username already used
- **GIVEN** the account "Anna"
- **WHEN** the operator adds "anna"
- **THEN** the command names the conflict, exits with a non-zero code, and no account is added

#### Scenario: Invalid password input
- **WHEN** the two passwords differ, or the password has 11 characters
- **THEN** the command names the reason, exits with a non-zero code, and no account is added

#### Scenario: New password ends sessions
- **GIVEN** Anna is logged in
- **WHEN** the operator sets a new password for her
- **THEN** her session gives `401`, the old password fails, and the new one works

#### Scenario: Block and unblock
- **GIVEN** Anna is logged in
- **WHEN** the operator blocks her account
- **THEN** her session gives `401` and her login fails
- **AND** after unblocking she can log in again, but the old session stays invalid

#### Scenario: Unknown account
- **WHEN** the operator sets a password for, blocks or unblocks an unknown username
- **THEN** the command names it and exits with a non-zero code

#### Scenario: Command in the container on the Raspberry Pi
- **GIVEN** the application is deployed on the Raspberry Pi
- **WHEN** the operator adds an account with the command from the README
- **THEN** the password is not shown and the account can log in from another device
- **AND** this is verified manually as part of the deployment check

### Requirement: Upgrade keeps recipes
The upgrade SHALL add the account and session tables and leave recipes and tags unchanged.

#### Scenario: Upgrade of a database with recipes
- **GIVEN** a database of the previous release with a recipe and a tag
- **WHEN** the application starts with the new release
- **THEN** the recipe and the tag are unchanged, and `users` and `sessions` exist and are empty

### Requirement: API documentation is off by default
`/docs`, `/redoc` and `/openapi.json` SHALL answer `404` unless the configuration switches them on.

#### Scenario: Default configuration
- **WHEN** the three addresses are requested with the default configuration
- **THEN** each answers `404`

#### Scenario: Switched on for development
- **WHEN** the application is created with the documentation switched on
- **THEN** `/openapi.json` answers `200`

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
