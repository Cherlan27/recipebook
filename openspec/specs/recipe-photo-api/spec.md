# recipe-photo-api Specification

## Purpose
Stores one optional photo per recipe as two smaller versions without metadata, and serves, replaces and removes it, only for logged-in users.

## Requirements

### Requirement: A photo is stored for a recipe
`PUT /api/recipes/{id}/photo` SHALL take the bytes of an image as the request body, store it as the photo of the recipe and answer `200` with the recipe in the format of the detail endpoint, with a new value in `photo`. An unknown `id` SHALL answer `404` and store no file.

#### Scenario: First photo
- **GIVEN** a recipe without a photo
- **WHEN** a client puts a valid JPEG to its photo address
- **THEN** the answer is `200` and `photo` is not `null`
- **AND** `GET /api/recipes/{id}/photo` answers `200` with an image

#### Scenario: Photo is replaced
- **GIVEN** a recipe with a photo
- **WHEN** a client puts another valid image
- **THEN** `photo` has a different value than before
- **AND** the files of the old photo no longer exist

#### Scenario: Unknown recipe
- **WHEN** a client puts a valid JPEG for the recipe `id` 999 and no recipe has that `id`
- **THEN** the answer is `404` and the upload folder contains no file

### Requirement: Uploads are checked by their content
The upload SHALL accept JPEG, PNG and WebP, recognized by the content and not by the declared type. A JPEG with several pictures, as some phones write it, SHALL be accepted with its first picture. It SHALL answer `413` for more than 15 MB, `415` for any other content, and `422` for an image that cannot be decoded or has too many pixels: more than 64 million for JPEG, more than 16 million for PNG and WebP. An unreadable color profile SHALL NOT be an error. Each of these answers SHALL contain a message a person can read, and SHALL leave the recipe, its current photo and the upload folder unchanged.

#### Scenario: Accepted formats
- **WHEN** a client puts a JPEG, a PNG with transparency and a WebP, each to its own recipe
- **THEN** every answer is `200`

#### Scenario: Too large
- **WHEN** a client puts a body of 15 MB plus one byte
- **THEN** the answer is `413` with a message

#### Scenario: Other content with an image type
- **WHEN** a client puts a text with the content type `image/jpeg`
- **THEN** the answer is `415` with a message

#### Scenario: Damaged image
- **GIVEN** a recipe with a photo
- **WHEN** a client puts a JPEG that is cut off in the middle
- **THEN** the answer is `422` with a message
- **AND** the recipe still has its old photo

#### Scenario: Too many pixels
- **WHEN** a client puts a small PNG whose header declares 17 million pixels, one with 400 million pixels, and a JPEG with 65 million pixels
- **THEN** each answer is `422` with a message about the pixels, without decoding the image

#### Scenario: JPEG with several pictures
- **WHEN** a client puts an MPO file with two pictures
- **THEN** the answer is `200` and the stored versions show the first picture

#### Scenario: Broken color profile
- **WHEN** a client puts a valid JPEG with an unreadable color profile
- **THEN** the answer is `200`

### Requirement: Only smaller versions without metadata are kept
The system SHALL store two JPEG versions, with at most 1600 px and at most 800 px on the longest side, and SHALL NOT keep the original. It SHALL NOT enlarge an image. The versions SHALL be turned the right way up according to the metadata of the upload and SHALL contain no metadata, in particular no location and no comment.

#### Scenario: Large photo
- **WHEN** a client puts an image of 4000 × 3000 px
- **THEN** the stored versions have 1600 × 1200 px and 800 × 600 px
- **AND** the upload folder contains exactly these two files

#### Scenario: Small photo
- **WHEN** a client puts an image of 300 × 200 px
- **THEN** both versions have 300 × 200 px

#### Scenario: Rotated photo with a location
- **GIVEN** a JPEG of 400 × 300 px whose metadata say "rotated by 90 degrees" and contain GPS data and a comment
- **WHEN** a client puts it
- **THEN** both versions have 300 × 400 px with the content the right way up
- **AND** they contain no EXIF data and no comment

### Requirement: The photo is served to logged-in users
`GET /api/recipes/{id}/photo` SHALL answer `200` with the large version as `image/jpeg`, and with `size=small` the small version. It SHALL answer `404` when the recipe is unknown, has no photo or its file is missing, and `422` for another `size`. When the parameter `v` equals the current `photo` value, the browser SHALL be allowed to keep the answer privately for a year; otherwise the answer SHALL NOT be stored. All photo routes SHALL answer `401` without a session.

#### Scenario: Both sizes
- **GIVEN** a recipe with a photo made from 4000 × 3000 px
- **WHEN** a client requests its photo without `size` and with `size=small`
- **THEN** the answers are JPEG images with 1600 × 1200 px and 800 × 600 px

#### Scenario: Caching
- **GIVEN** a recipe with a photo
- **WHEN** a client requests it with the current value as `v`, and with an old value
- **THEN** the first answer has `Cache-Control` with `private` and `immutable`, the second `no-store`

#### Scenario: No photo
- **WHEN** a client requests the photo of a recipe without one, or of an unknown recipe
- **THEN** the answer is `404`

#### Scenario: Without a session
- **WHEN** a client without a session puts, requests or deletes a photo
- **THEN** the answer is `401` and nothing changes
- **AND** the body of the upload is not read

### Requirement: A photo can be removed
`DELETE /api/recipes/{id}/photo` SHALL remove the photo and its files and answer `204`, also when the recipe has no photo. An unknown `id` SHALL answer `404`. Deleting a recipe SHALL also delete the files of its photo. A file that cannot be deleted SHALL be logged and SHALL NOT make the request fail.

#### Scenario: Photo is removed
- **GIVEN** a recipe with a photo
- **WHEN** a client deletes the photo twice
- **THEN** both answers are `204`, `photo` is `null` and the upload folder is empty

#### Scenario: Recipe with a photo is deleted
- **GIVEN** a recipe with a photo
- **WHEN** a client deletes the recipe
- **THEN** the answer is `204` and the upload folder is empty

#### Scenario: File cannot be deleted
- **GIVEN** a recipe with a photo whose files cannot be deleted
- **WHEN** a client deletes the recipe
- **THEN** the answer is `204`, the recipe is gone and the log names the file
