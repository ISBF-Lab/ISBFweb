import { getOwner } from "@ember/owner";
import { visit } from "@ember/test-helpers";
import { test } from "qunit";
import { getRenderDirector } from "discourse/lib/notification-types-manager";
import { acceptance } from "discourse/tests/helpers/qunit-helpers";

function render(owner, data) {
  return getRenderDirector(
    "custom",
    { notification_type: 14, data },
    owner.lookup("service:current-user"),
    owner.lookup("service:site-settings"),
    owner.lookup("service:site")
  );
}

acceptance("ISBF wrapped | Notification", function (needs) {
  needs.user();

  test("an announcement opens the year; other custom notifications keep their renderer", async function (assert) {
    await visit("/");
    const owner = getOwner(this);

    const wrapped = render(owner, {
      message: "isbf_wrapped.ready",
      url: "/wrapped/2026",
      title: "ISBF-One 元年",
      description: "2026 年度回顾上线了",
    });
    assert.strictEqual(wrapped.linkHref, "/wrapped/2026");
    assert.strictEqual(wrapped.label, "ISBF-One 元年");
    assert.strictEqual(wrapped.description, "2026 年度回顾上线了");
    assert.strictEqual(wrapped.icon, "circle-notch");

    const other = render(owner, { message: "some_plugin.other", title: "x" });
    assert.notStrictEqual(other.icon, "circle-notch");
    assert.notStrictEqual(other.linkHref, "/wrapped/2026");
  });
});
