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
