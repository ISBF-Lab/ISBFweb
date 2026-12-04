import { service } from "@ember/service";
import DiscourseRoute from "discourse/routes/discourse";
import { isForumAssistantHidden } from "../lib/forum-assistant-visibility";

export default class DiscourseAiBotConversationsRoute extends DiscourseRoute {
  @service currentUser;
  @service router;
  @service site;

  queryParams = {
    agent: { replace: true },
    llm: { replace: true },
    conversation: { replace: false },
  };

  beforeModel(transition) {
    if (isForumAssistantHidden(this.siteSettings)) {
      return this.router.replaceWith("/");
    }

    if (!this.currentUser && !this.site.ai_bot_anonymous_preview) {
      transition.send("showLogin");
    }
  }
}
