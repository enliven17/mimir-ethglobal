import test from "node:test";
import assert from "node:assert/strict";

import { parseDeadline } from "../../scripts/oracle-chat";

test("deadlines: empty means already passed, relative and ISO forms parse, junk is refused", () => {
  const now = Date.UTC(2026, 10, 29, 12);
  assert.equal(parseDeadline("", now), now / 1000 - 60);
  assert.equal(parseDeadline("+2h", now), now / 1000 + 7200);
  assert.equal(parseDeadline("-1d", now), now / 1000 - 86400);
  assert.equal(parseDeadline("2026-12-01T00:00Z", now), Date.UTC(2026, 11, 1) / 1000);
  assert.equal(parseDeadline("soon", now), null);
});
