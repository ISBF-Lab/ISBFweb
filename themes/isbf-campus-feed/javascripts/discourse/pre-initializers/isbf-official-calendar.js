import EmberObject from "@ember/object";
import { themePrefix } from "virtual:theme";
import { ajax } from "discourse/lib/ajax";
import { popupAjaxError } from "discourse/lib/ajax-error";
import { withPluginApi } from "discourse/lib/plugin-api";
import Composer from "discourse/models/composer";
import { i18n } from "discourse-i18n";
import { extendComposerMethod } from "../lib/composer-model-extensions";
import {
  canonicalCalendarItems,
  isOfficialCalendarComposer,
  OFFICIAL_CALENDAR_DIGEST,
  OFFICIAL_CALENDAR_FIELD,
} from "../lib/official-calendar";

function snapshot(items) {
  return JSON.stringify(items, (key, value) =>
    key === "starts_at" || key === "ends_at" ? Date.parse(value) : value
  );
}

function loadPublication(model, source, draft) {
  const published = canonicalCalendarItems(
    source?.[OFFICIAL_CALENDAR_FIELD] ?? []
  );
  const pending = draft?.[OFFICIAL_CALENDAR_FIELD];
  const digest = source?.[OFFICIAL_CALENDAR_DIGEST];
  // Never give an old draft permission to replace a newer publication.
  const base = pending ? (draft[OFFICIAL_CALENDAR_DIGEST] ?? "") : digest;
  model.setProperties({
    [OFFICIAL_CALENDAR_DIGEST]: base,
    isbfCalendarBaseline:
      pending && base !== digest ? null : snapshot(published),
  });
  model.setOfficialCalendarItems(pending ?? published);
}

async function resolveConflict(service) {
  const model = service.model;
  const postId = model.post.id;
  const pending = model[OFFICIAL_CALENDAR_FIELD];
  if (
    !(await service.dialog.confirm({
      message: i18n(themePrefix("isbf_v2.schedule_conflict")),
      confirmButtonLabel: themePrefix("isbf_v2.schedule_reload"),
    }))
  ) {
    return;
  }
  try {
    const latest = await ajax(`/posts/${postId}.json`);
    if (
      service.model === model &&
      model.post?.id === postId &&
      model[OFFICIAL_CALENDAR_FIELD] === pending &&
      latest[OFFICIAL_CALENDAR_DIGEST] &&
      Array.isArray(latest[OFFICIAL_CALENDAR_FIELD])
    ) {
      loadPublication(model, latest);
    }
  } catch (error) {
    popupAjaxError(error);
  }
}

export default {
  name: "isbf-official-calendar",
  after: "isbf-official-composer",
  before: "inject-discourse-objects",

  initialize() {
    withPluginApi((api) => {
      for (const field of [OFFICIAL_CALENDAR_FIELD, OFFICIAL_CALENDAR_DIGEST]) {
        api.addModelField("composer", field, { defaultValue: null });
        Composer.serializeToDraft(field, field);
      }

      api.addModelGetter(
        "composer",
        "isbfOfficialCalendarPayload",
        function () {
          if (!isOfficialCalendarComposer(this, this.site)) {
            return;
          }
          const items = canonicalCalendarItems(
            this[OFFICIAL_CALENDAR_FIELD] ?? []
          );
          if (this.creatingTopic) {
            return JSON.stringify(items);
          }
          if (snapshot(items) !== this.isbfCalendarBaseline) {
            return JSON.stringify({
              base_digest: this[OFFICIAL_CALENDAR_DIGEST] ?? "",
              items,
            });
          }
        }
      );

      api.addModelMethod(
        "composer",
        "setOfficialCalendarItems",
        function (items) {
          this.set(OFFICIAL_CALENDAR_FIELD, items);
          const dirty = this.creatingTopic
            ? items.length > 0
            : Boolean(this.isbfOfficialCalendarPayload);
          if (this.setDraftFieldDirty) {
            this.setDraftFieldDirty(OFFICIAL_CALENDAR_FIELD, dirty);
          } else if (this.editingFirstPost) {
            // Older composers only detect extension edits via metaData.
            const metadata = { ...this.metaData };
            if (dirty) {
              metadata[OFFICIAL_CALENDAR_FIELD] = true;
            } else {
              delete metadata[OFFICIAL_CALENDAR_FIELD];
            }
            this.set("metaData", EmberObject.create(metadata));
          }
        }
      );
      Composer.serializeOnCreate(
        OFFICIAL_CALENDAR_FIELD,
        "isbfOfficialCalendarPayload"
      );
      Composer.serializeOnUpdate(
        OFFICIAL_CALENDAR_FIELD,
        "isbfOfficialCalendarPayload"
      );

      extendComposerMethod(api, "serializeDraftData", function (next) {
        const draft = next();
        if (
          !this.setDraftFieldDirty &&
          draft.metaData?.[OFFICIAL_CALENDAR_FIELD]
        ) {
          draft.metaData = { ...draft.metaData };
          delete draft.metaData[OFFICIAL_CALENDAR_FIELD];
        }
        if (!this.isbfOfficialCalendarPayload) {
          delete draft[OFFICIAL_CALENDAR_FIELD];
          delete draft[OFFICIAL_CALENDAR_DIGEST];
        }
        return draft;
      });

      extendComposerMethod(api, "clearState", function (next, ...args) {
        const result = next(...args);
        this.setProperties({
          [OFFICIAL_CALENDAR_FIELD]: null,
          [OFFICIAL_CALENDAR_DIGEST]: null,
          isbfCalendarBaseline: null,
        });
        return result;
      });

      extendComposerMethod(api, "open", async function (next, opts) {
        const result = await next(opts);
        if (isOfficialCalendarComposer(this, this.site)) {
          if (this.editingFirstPost) {
            const source = this.post?.[OFFICIAL_CALENDAR_FIELD]
              ? this.post
              : this.topic;
            loadPublication(this, source, opts);
          } else {
            this.setOfficialCalendarItems(this[OFFICIAL_CALENDAR_FIELD] ?? []);
          }
        }
        return result;
      });

      api.addComposerSaveErrorCallback(function () {
        if (this.model?.editConflictType === "isbf_calendar_conflict") {
          resolveConflict(this);
          return true;
        }
      });
    });
  },
};
