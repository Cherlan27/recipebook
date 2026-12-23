# Deployment Specification

## Purpose

Describes how the application is packaged, configured and operated on hardware the owner controls, so that the recipe book can run in a home network without depending on any third-party cloud service.

## Requirements

### Requirement: User interface and API are served from a single origin
The application SHALL serve both the user interface and the API from one network port, so that browser clients reach both under the same origin and no cross-origin configuration is required for operation.

#### Scenario: Visitor opens the application
- **WHEN** a browser requests the root path of the deployed application
- **THEN** the application responds with the user interface

#### Scenario: User interface calls the API
- **WHEN** the loaded user interface requests an API endpoint
- **THEN** the request targets the same origin the interface was served from
- **AND** the response is returned without requiring a cross-origin permission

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

### Requirement: Database location is configurable per deployment
The application SHALL read the filesystem location of its database from configuration rather than deriving it only from the source layout, so that a deployment can place the database on storage that outlives the running instance.

#### Scenario: Deployment supplies a database location
- **WHEN** the application starts with `RECIPEBOOK_DATABASE_PATH` set to a filesystem path
- **THEN** the application reads and writes its database at that path

#### Scenario: No database location is supplied
- **WHEN** the application starts without `RECIPEBOOK_DATABASE_PATH` set
- **THEN** the application uses its default location inside the backend project directory

### Requirement: Application data survives restarts and redeployments
Data written by the application SHALL remain available after the application instance is restarted, and after it is rebuilt and started again from a new image, as long as the configured storage location is preserved.

#### Scenario: Instance is restarted
- **GIVEN** data has been written to the database
- **WHEN** the application instance is stopped and started again
- **THEN** the previously written data is still readable

#### Scenario: Instance is rebuilt from a new image
- **GIVEN** data has been written to the database
- **WHEN** a new application image is built and the instance is recreated from it against the same storage location
- **THEN** the previously written data is still readable

### Requirement: Unusable storage is reported as a diagnosable startup failure
When the configured database location cannot be created or written to, the application SHALL fail to start with an error that names the offending path, instead of failing during module import with an unrelated error.

#### Scenario: Configured data directory is not writable
- **WHEN** the application starts with `RECIPEBOOK_DATABASE_PATH` pointing into a directory it cannot create or write
- **THEN** startup fails with an error message that identifies the configured path
- **AND** the process exits with a non-zero status

### Requirement: Deployed instance reports its own health
The deployment SHALL expose the running instance's health to its supervisor, so that a broken instance is visible without a manual request.

#### Scenario: Instance is serving requests
- **WHEN** the supervisor checks the health of a running instance that answers `GET /health` with `200 OK`
- **THEN** the instance is reported as healthy

#### Scenario: Instance stops answering
- **WHEN** the supervisor checks the health of an instance that no longer answers `GET /health` successfully
- **THEN** the instance is reported as unhealthy

### Requirement: The same deployment artifact builds for the development machine and the target device
The deployment SHALL be buildable without source changes for both the `linux/amd64` architecture of the development machine and the `linux/arm64` architecture of the Raspberry Pi, so that a deployment can be verified locally before it is applied to the target device.

#### Scenario: Built on the development machine
- **WHEN** the deployment artifact is built on a `linux/amd64` host
- **THEN** the build succeeds and the resulting instance serves the user interface and answers `GET /health` with `200 OK`

#### Scenario: Built on the target device
- **WHEN** the same deployment artifact is built unchanged on a `linux/arm64` host
- **THEN** the build succeeds and the resulting instance serves the user interface and answers `GET /health` with `200 OK`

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
