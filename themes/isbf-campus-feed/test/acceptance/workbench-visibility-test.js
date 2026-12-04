import { visit } from "@ember/test-helpers";
import { test } from "qunit";
import {
  acceptance,
  publishToMessageBus,
} from "discourse/tests/helpers/qunit-helpers";
import {
  disableLoadMoreObserver,
  enableLoadMoreObserver,
} from "discourse/ui-kit/d-load-more";

acceptance("ISBF workbench visibility", function (needs) {
  needs.user();
  needs.settings({ isbf_workbench_enabled: true, isbf_guides_enabled: true });
  needs.hooks.beforeEach(function () {
    disableLoadMoreObserver();
    // Theme QUnit omits the styles that keep the workbench canvas out of flow.
    this.workbenchGeometry = document.createElement("style");
    this.workbenchGeometry.textContent =
      ".isbf-workbench-grid__items { position: relative; } .isbf-workbench-grid__canvas { position: absolute; }";
    document.head.append(this.workbenchGeometry);
  });
  needs.hooks.afterEach(function () {
    this.workbenchGeometry.remove();
    enableLoadMoreObserver();
  });
  needs.pretender((server, helper) => {
    server.get("/filter.json", () =>
      helper.response({ users: [], topic_list: { topics: [] } })
    );
    server.get("/isbf/reposts/counts", () => helper.response({ counts: {} }));
    server.get("/review/count.json", () => helper.response({ count: 0 }));
    server.post("/isbf/views/impressions", () =>
      helper.response({ success: true })
    );
  });

  test("the switch removes both workbench links and gives guides the mobile slot", async function (assert) {
    const sidebarWorkbench = '.isbf-v2-side a[href="/isbf/workbench"]';
    const mobileWorkbench = '.isbf-v2-mobile-nav a[href="/isbf/workbench"]';
    const mobileGuides = '.isbf-v2-mobile-nav a[href="/guides"]';

    await visit("/latest");
    assert.dom(sidebarWorkbench).exists("desktop shows the workbench");
    assert.dom(mobileWorkbench).exists("mobile shows the workbench");

    await publishToMessageBus("/client_settings", {
      name: "isbf_workbench_enabled",
      value: false,
    });
    assert.dom(sidebarWorkbench).doesNotExist("desktop hides the workbench");
    assert.dom(mobileWorkbench).doesNotExist("mobile hides the workbench");
    assert.dom(mobileGuides).exists("guides have a direct mobile entry");
    assert
      .dom('.isbf-v2-mobile-nav a[href="/isbf/calendar"]')
      .exists("mobile still offers the calendar");

    await publishToMessageBus("/client_settings", {
      name: "isbf_workbench_enabled",
      value: true,
    });
    assert.dom(sidebarWorkbench).exists("desktop restores the workbench");
    assert.dom(mobileWorkbench).exists("mobile restores the workbench");
    assert.dom(mobileGuides).doesNotExist("guides return to their usual entry");
  });

  test("a member already on the workbench is sent home when it closes", async function (assert) {
    await visit("/isbf/workbench");
    assert.dom(".isbf-v2-workbench").exists("the workbench starts open");

    await publishToMessageBus("/client_settings", {
      name: "isbf_workbench_enabled",
      value: false,
    });

    assert
      .dom(".isbf-v2-shell--feed")
      .exists("the member is back on the home feed");
    assert.dom(".isbf-v2-workbench").doesNotExist("the workbench is closed");
  });
});
