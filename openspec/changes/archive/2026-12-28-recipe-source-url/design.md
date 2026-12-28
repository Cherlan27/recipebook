## Context

See proposal.md for the motivation. Texts, layout and states are in `docs/design/issue-44-recipe-source-url/` (README, pages, `source.css`, `ux-review.md`).

## Goals / Non-Goals

**Goals:** a stored source is always a link that is safe to click.

**Non-Goals:** proving that an address exists; a limit on its length.

## Decisions

**D1 – Only the server checks and completes the address.** The form sends the trimmed text, or `null` when it is empty. The `422` of the API is shown at the field, as for the other fields. Rejected: a second check in the browser, because two copies of the rule can drift apart.

**D2 – One rule for every input.** `normalize_source_url` in `app/schemas/source_url.py`: trim; empty becomes `None`; without `http://` or `https://` at the start (any case) put `https://` in front; then check the result. So `javascript:alert(1)` becomes `https://javascript:alert(1)` and fails the check, and no list of forbidden schemes is needed. The result is valid when all of this holds:
- no whitespace and no control characters
- no user name (`@` before the path) and no backslash before the path; browsers read a backslash as a slash
- the host is an IPv4 address, or a name of at least two labels separated by dots; labels have letters (also umlauts), digits and hyphens; the last label is not only digits
- a port, if given, is a number from 1 to 65535

The path, query and fragment stay as entered. The error is a `PydanticCustomError`, because a `ValueError` would put "Value error, " in front of the text.

**D3 – The page reads the domain from the stored text.** `sourceDomain` in `display.ts` takes the host without the port and without a leading `www.`, in lower case. Rejected: `new URL().hostname`, because it turns `käse.de` into `xn--kse-qla.de`.

**D4 – Names.** Column and API field `source_url`; form field and element id `source`; `fieldFromLoc` maps between them, as for `time_minutes`.
