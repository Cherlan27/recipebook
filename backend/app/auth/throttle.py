"""Slowing down failed logins (design D5, D6).

Counters live in memory, per case-folded username and per client address, also
for unknown names. A failure is counted before the hash check starts, so
parallel guesses cannot pass the limit. A restart clears the counters, which is
acceptable: an attacker only gains a fresh run of attempts.
"""

import math
from collections import OrderedDict, deque
from datetime import datetime

MAX_FAILURES = 5
WAIT_SECONDS = 30
RESET_SECONDS = 15 * 60
MAX_TRACKED_NAMES = 1000

# The limit per client address (design D6): a household shares one address, so
# it sits well above the limit per username.
ADDRESS_MAX_FAILURES = 20
ADDRESS_WINDOW_SECONDS = 15 * 60
MAX_TRACKED_ADDRESSES = 1000


class LoginThrottle:
    """Failed-login counters for up to 1000 names; the oldest name goes first."""

    def __init__(self) -> None:
        # key -> (failures in the current run, time of the last failure)
        self._failures: OrderedDict[str, tuple[int, datetime]] = OrderedDict()

    def reset(self) -> None:
        self._failures.clear()

    def check(self, key: str, now: datetime) -> int | None:
        """Seconds the attempt must wait, or None when it may run."""
        entry = self._failures.get(key)
        if entry is None:
            return None
        failures, last = entry
        if (now - last).total_seconds() >= RESET_SECONDS:
            # A long quiet time ends the run of failures (spec user-auth).
            del self._failures[key]
            return None
        if failures >= MAX_FAILURES:
            remaining = WAIT_SECONDS - (now - last).total_seconds()
            if remaining > 0:
                return math.ceil(remaining)
        return None

    def record_failure(self, key: str, now: datetime) -> bool:
        """Count one failure before the hash check; True when this failure puts the
        name into a wait. That is the 5th failure and every failure after the
        wait has passed while the run is still active (the 6th, 7th, ...)."""
        entry = self._failures.get(key)
        if entry is not None and (now - entry[1]).total_seconds() >= RESET_SECONDS:
            del self._failures[key]
            entry = None
        failures = (entry[0] if entry else 0) + 1
        self._failures.pop(key, None)
        self._failures[key] = (failures, now)
        while len(self._failures) > MAX_TRACKED_NAMES:
            self._failures.popitem(last=False)
        return failures >= MAX_FAILURES

    def clear(self, key: str) -> None:
        """A successful login ends the run of failures."""
        self._failures.pop(key, None)


class AddressThrottle:
    """Sliding window of failed logins per client address (design D6).

    Up to 1000 addresses are kept and the oldest address goes first. A failure
    counts before the hash check; a success takes back only this one attempt, so
    older failures of the address stay.
    """

    def __init__(self) -> None:
        # address -> the failures inside the window, oldest first
        self._failures: OrderedDict[str, deque[datetime]] = OrderedDict()

    def reset(self) -> None:
        self._failures.clear()

    def _recent(self, address: str, now: datetime) -> deque[datetime] | None:
        """The failures of the address inside the window, oldest ones dropped."""
        failures = self._failures.get(address)
        if failures is None:
            return None
        while failures and (now - failures[0]).total_seconds() >= ADDRESS_WINDOW_SECONDS:
            failures.popleft()
        if not failures:
            del self._failures[address]
            return None
        return failures

    def check(self, address: str, now: datetime) -> int | None:
        """Seconds the attempt must wait, or None when it may run."""
        failures = self._recent(address, now)
        if failures is None or len(failures) < ADDRESS_MAX_FAILURES:
            return None
        remaining = ADDRESS_WINDOW_SECONDS - (now - failures[0]).total_seconds()
        return math.ceil(remaining)

    def record_failure(self, address: str, now: datetime) -> bool:
        """Count one failure before the hash check; True when this failure is the
        20th and starts the limit for the address."""
        failures = self._recent(address, now)
        if failures is None:
            failures = deque()
            self._failures[address] = failures
        failures.append(now)
        self._failures.move_to_end(address)
        while len(self._failures) > MAX_TRACKED_ADDRESSES:
            self._failures.popitem(last=False)
        return len(failures) >= ADDRESS_MAX_FAILURES

    def take_back(self, address: str) -> None:
        """A successful login takes back only this one attempt; older failures stay."""
        failures = self._failures.get(address)
        if failures is not None:
            failures.pop()
            if not failures:
                del self._failures[address]


throttle = LoginThrottle()
address_throttle = AddressThrottle()