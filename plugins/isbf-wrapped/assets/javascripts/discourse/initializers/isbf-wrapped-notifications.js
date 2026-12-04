import getURL from "discourse/lib/get-url";
import { getRenderDirector } from "discourse/lib/notification-types-manager";
import { withPluginApi } from "discourse/lib/plugin-api";

const MESSAGE = "isbf_wrapped.ready";

export default {
  name: "isbf-wrapped-notifications",

  initialize() {
    withPluginApi((api) => {
      // A notification type has a single renderer. Registering once every initializer has run
      // lets this class extend whatever other plugins registered for custom notifications,
      // without naming (and so depending on) any of them.
      queueMicrotask(() => {
        const Previous = getRenderDirector("custom", { data: {} }).constructor;

        api.registerNotificationTypeRenderer(
          "custom",
          () =>
            class extends Previous {
              get isWrapped() {
                return this.notification.data?.message === MESSAGE;
              }

              get linkHref() {
                return this.isWrapped
                  ? getURL(this.notification.data.url)
                  : super.linkHref;
              }

              get icon() {
                return this.isWrapped ? "circle-notch" : super.icon;
              }

              get label() {
                return this.isWrapped
                  ? this.notification.data.title
                  : super.label;
              }

              get description() {
                return this.isWrapped
                  ? this.notification.data.description
                  : super.description;
              }

              get linkTitle() {
                return this.isWrapped
                  ? this.notification.data.title
                  : super.linkTitle;
              }
            }
        );
      });
    });
  },
};
