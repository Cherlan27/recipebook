## ADDED Requirements

### Requirement: Photo location is configurable per deployment
The application SHALL store photos in the folder given by `RECIPEBOOK_UPLOAD_PATH`, and without it in a default folder inside the data folder of the backend project. It SHALL create the folder at startup. When the folder cannot be created or written to, startup SHALL fail with an error that names the path. In the container the folder SHALL lie on the same persistent storage as the database.

#### Scenario: Deployment supplies a photo location
- **WHEN** the application starts with `RECIPEBOOK_UPLOAD_PATH` set to a folder that does not exist
- **THEN** the folder exists after the start and uploaded photos are stored there

#### Scenario: Photo location is not usable
- **WHEN** the application starts with `RECIPEBOOK_UPLOAD_PATH` pointing below an existing file
- **THEN** startup fails with an error that names the path

#### Scenario: Photo survives a new container
- **GIVEN** a photo uploaded to the deployed application
- **WHEN** the container is built and created again with the same storage
- **THEN** the photo is still shown
- Verified manually on the Raspberry Pi after the deployment.

### Requirement: Photos fit into the memory of the application
Processing a photo at the pixel limit SHALL NOT exceed the memory limit of the application container.

#### Scenario: Largest photos in the container
- **GIVEN** the application container runs with its memory limit of 512 MB
- **WHEN** a progressive JPEG of 64 million pixels, a PNG with transparency of 16 million pixels and a WebP of 16 million pixels are uploaded at the same time
- **THEN** each answer is `200` and the container was not restarted
- **AND** this is verified by `make check-proxy`

## MODIFIED Requirements

### Requirement: Large requests are rejected before the application
The proxy SHALL answer requests with a body larger than 1 MB with `413`. Only on the photo address of a recipe SHALL it accept bodies up to 16 MB.

#### Scenario: Body too large
- **GIVEN** the deployment containers run
- **WHEN** a login request with a body of 2 MB is sent
- **THEN** the answer is `413`
- **AND** this is verified by `make check-proxy`

#### Scenario: Photo through the proxy
- **GIVEN** the deployment containers run and the user is logged in
- **WHEN** a photo of more than 1 MB is sent to the photo address of a recipe
- **THEN** the answer is `200`, and the photo is served over HTTPS
- **AND** this is verified by `make check-proxy`

#### Scenario: Photo body too large
- **GIVEN** the deployment containers run
- **WHEN** a body of 17 MB is sent to the photo address of a recipe
- **THEN** the answer is `413`
- **AND** this is verified by `make check-proxy`

### Requirement: Answers carry security headers
Every answer of the application SHALL carry a Content-Security-Policy that allows scripts only from the own origin, images only from the own origin, `data:` and `blob:` addresses, and forbids framing, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: same-origin`. When the secure cookie is switched on, it SHALL also carry `Strict-Transport-Security` with a duration of one year. The user interface SHALL work without a CSP error.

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

#### Scenario: Preview under the security headers
- **WHEN** the user chooses a photo in the form of the built application
- **THEN** the preview shows it without a CSP error
- **AND** this is verified by `make check-ui`
