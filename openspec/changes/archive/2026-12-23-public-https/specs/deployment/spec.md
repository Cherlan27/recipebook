## ADDED Requirements

### Requirement: Public access uses HTTPS only
The deployment SHALL serve the application under its public name with a valid TLS certificate that is renewed automatically, and SHALL redirect HTTP requests to HTTPS. Certificates SHALL survive a restart and a new deployment.

#### Scenario: HTTP is redirected
- **GIVEN** the deployment containers run
- **WHEN** the name is requested over HTTP
- **THEN** the answer redirects to the same path over HTTPS
- **AND** this is verified by `make check-proxy`

#### Scenario: Application over HTTPS
- **GIVEN** the deployment containers run
- **WHEN** the root path and `/api/recipes` are requested over HTTPS without a session
- **THEN** the first answers `200` with the user interface and the second `401`
- **AND** this is verified by `make check-proxy`

#### Scenario: Certificate survives a new container
- **GIVEN** the proxy has a certificate
- **WHEN** the containers are removed and started again
- **THEN** the proxy uses the same certificate
- **AND** this is verified by `make check-proxy`

#### Scenario: Access from outside
- **GIVEN** the router forwards only ports 80 and 443
- **WHEN** a phone in the mobile network opens the public name
- **THEN** the browser accepts the certificate, the login works, and port 8090 does not answer
- **AND** this is verified manually after the deployment

#### Scenario: Address of the home connection changes
- **WHEN** the router gets a new public IPv4 address
- **THEN** the public name points to the new address after a few minutes
- **AND** this is verified manually by reconnecting the router

### Requirement: Private values stay out of the repository
The deployment SHALL read the public name from a file on the device that is ignored by Git and by the image build. It SHALL refuse to start with an error that names the missing value, before it changes running containers.

#### Scenario: Name is missing
- **WHEN** the deployment is started without the public name
- **THEN** it exits with a non-zero code and names `RECIPEBOOK_DOMAIN`
- **AND** this is verified by `make check-proxy`

### Requirement: Large requests are rejected before the application
The proxy SHALL answer requests with a body larger than 1 MB with `413`.

#### Scenario: Body too large
- **GIVEN** the deployment containers run
- **WHEN** a login request with a body of 2 MB is sent
- **THEN** the answer is `413`
- **AND** this is verified by `make check-proxy`

### Requirement: Slow uploads cannot use up the device
The proxy SHALL end a request whose body is not complete 30 seconds after it started. The memory of the application container SHALL be limited to 512 MB, and the container SHALL start again by itself after it was stopped by this limit.

#### Scenario: Body arrives too slowly
- **GIVEN** the deployment containers run
- **WHEN** a client without a session sends a request body one byte at a time and does not finish it
- **THEN** the proxy closes the connection after about 30 seconds, and other requests are answered meanwhile
- **AND** this is verified by `make check-proxy`

#### Scenario: Memory limit of the application
- **WHEN** the deployment configuration is read
- **THEN** the application container has a memory limit of 512 MB and the restart policy `unless-stopped`
- **AND** this is verified by `make check-proxy`

### Requirement: Answers carry security headers
Every answer of the application SHALL carry a Content-Security-Policy that allows scripts only from the own origin and forbids framing, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: same-origin`. When the secure cookie is switched on, it SHALL also carry `Strict-Transport-Security` with a duration of one year. The user interface SHALL work without a CSP error.

#### Scenario: Headers on all kinds of answers
- **WHEN** the user interface, `/health`, an API endpoint without a session and an unknown path are requested
- **THEN** each answer has the four headers

#### Scenario: HSTS only with HTTPS
- **WHEN** an answer is given with the secure cookie switched on, and another with the default configuration
- **THEN** only the first has `Strict-Transport-Security`

#### Scenario: User interface under the policy
- **WHEN** the browser checks run against the built application
- **THEN** all pass and no page logs a CSP error
- **AND** a script from another origin and an inline script are blocked

#### Scenario: API documentation in development
- **WHEN** the API documentation is switched on and `/docs` is requested
- **THEN** the answer has no Content-Security-Policy, and other paths still have it

### Requirement: The deployment allows no other origin
The deployment SHALL set an empty list of allowed cross-origin origins.

#### Scenario: Development origin in the deployment
- **GIVEN** the deployment containers run
- **WHEN** a request with `Origin: http://localhost:5173` is sent
- **THEN** the answer has no `Access-Control-Allow-Origin` header
- **AND** this is verified by `make check-proxy`

## MODIFIED Requirements

### Requirement: Application is reachable from other devices on the local network
Devices in the home network SHALL reach the application under its public HTTPS name. The unencrypted application port SHALL be reachable only from the host machine itself.

#### Scenario: Another device in the home network opens the application
- **WHEN** a device in the same local network opens the public HTTPS name
- **THEN** the application responds with the user interface
- **AND** this is verified manually after the deployment

#### Scenario: Unencrypted port in the home network
- **GIVEN** the deployment containers run
- **WHEN** the application port is requested at the loopback address of the host and at its network address
- **THEN** only the loopback address answers
- **AND** this is verified by `make check-proxy` from the published port bindings, and manually on the Raspberry Pi
