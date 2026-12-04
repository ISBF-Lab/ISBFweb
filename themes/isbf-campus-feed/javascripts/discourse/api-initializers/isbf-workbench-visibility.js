import { registerDestructor } from "@ember/destroyable";
import { apiInitializer } from "discourse/lib/api";
import { isClosedWorkbenchPage } from "../lib/workbench-visibility";

export default apiInitializer((api) => {
  const messageBus = api.container.lookup("service:message-bus");
  const router = api.container.lookup("service:router");
  const siteSettings = api.container.lookup("service:site-settings");

  function guardTransition(transition) {
    if (
      !transition.isAborted &&
      isClosedWorkbenchPage(
        siteSettings,
        transition.intent?.url,
        transition.to?.name
      )
    ) {
      transition.abort();
      router.replaceWith("/");
    }
  }

  function updateSetting({ name, value, scoped_to }) {
    if (name !== "isbf_workbench_enabled" || scoped_to?.theme_id) {
      return;
    }

    siteSettings.isbf_workbench_enabled = value;
    if (
      isClosedWorkbenchPage(
        siteSettings,
        router.currentURL ?? "",
        router.currentRouteName
      )
    ) {
      router.replaceWith("/");
    }
  }

  router.on("routeWillChange", guardTransition);
  messageBus.subscribe("/client_settings", updateSetting);
  registerDestructor(router, () => {
    router.off("routeWillChange", guardTransition);
    messageBus.unsubscribe("/client_settings", updateSetting);
  });
});
