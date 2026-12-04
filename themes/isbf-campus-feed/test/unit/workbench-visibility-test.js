import { module, test } from "qunit";
import { isClosedWorkbenchPage } from "../../discourse/lib/workbench-visibility";

module("ISBF | Unit | Lib | workbench-visibility", function () {
  test("only the closed workbench pages are redirected", function (assert) {
    const settings = { isbf_workbench_enabled: false };

    for (const path of [
      "/isbf/workbench/?old=1#cards",
      "/isbf/workbench/resume/shares/2",
      "/isbf/alumni/",
      "/isbf/library",
      "/isbf/mbti",
    ]) {
      assert.true(isClosedWorkbenchPage(settings, path), `${path} is closed`);
    }
    for (const path of [
      "/isbf/calendar",
      "/guides/overview",
      "/t/an-existing-post/27",
      "/isbf/alumni/registration-config",
    ]) {
      assert.false(isClosedWorkbenchPage(settings, path), `${path} stays open`);
    }
    assert.true(
      isClosedWorkbenchPage(settings, undefined, "isbfResumeShares.show"),
      "named transitions to nested pages are also redirected"
    );
    assert.false(
      isClosedWorkbenchPage({}, "/isbf/workbench"),
      "an absent setting preserves the default visibility"
    );
  });
});
