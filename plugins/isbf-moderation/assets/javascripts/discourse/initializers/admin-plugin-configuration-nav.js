import { withPluginApi } from "discourse/lib/plugin-api";

const PLUGIN_ID = "isbf-moderation";
const MODES_ROUTE = "adminPlugins.show.isbf-moderation-modes";

export default {
  name: "isbf-moderation-admin-plugin-configuration-nav",

  initialize(container) {
    if (!container.lookup("service:current-user")?.admin) {
      return;
    }

    withPluginApi((api) => {
      api.addAdminPluginConfigurationNav(PLUGIN_ID, [
        {
          label: "isbf_moderation.admin.modes.title",
          route: MODES_ROUTE,
          description: "isbf_moderation.admin.modes.description",
        },
      ]);

      api.addAdminSidebarSectionLink("plugins", {
        name: "isbf-ai-moderation-modes",
        label: "isbf_moderation.admin.modes.sidebar_label",
        route: MODES_ROUTE,
        routeModels: [PLUGIN_ID],
        icon: "gear",
      });
    });
  },
};
