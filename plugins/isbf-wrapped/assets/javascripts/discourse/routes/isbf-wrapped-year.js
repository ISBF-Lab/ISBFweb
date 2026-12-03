import DiscourseURL from "discourse/lib/url";
import DiscourseRoute from "discourse/routes/discourse";

export default class IsbfWrappedYearRoute extends DiscourseRoute {
  beforeModel(transition) {
    const { year } = transition.to.params;
    transition.abort();
    DiscourseURL.redirectTo(`/wrapped/${encodeURIComponent(year)}`);
  }
}
