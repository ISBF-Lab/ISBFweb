import getURL from "discourse/lib/get-url";
import { getRenderDirector } from "discourse/lib/notification-types-manager";
import { withPluginApi } from "discourse/lib/plugin-api";

const MESSAGE = "isbf_wrapped.ready";

export default {
  name: "isbf-wrapped-notifications",
  after: "avatar-frame-notifications",

  initialize() {
    withPluginApi((api) => {
      // A notification type has a single renderer, so extend the one already registered for
      // custom notifications; every other custom notification keeps its own rendering.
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
  },
};
