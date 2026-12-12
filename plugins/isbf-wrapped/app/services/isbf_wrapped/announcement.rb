# frozen_string_literal: true

module ::IsbfWrapped
  # One notification per member per edition, sent once an admin lists the year in
  # isbf_wrapped_notify_years. Each run reaches only members who have not had it yet, so the
  # hourly sweep picks up new members. Custom notifications are neither emailed nor pushed.
  module Announcement
    MESSAGE = "isbf_wrapped.ready"
    BATCH_SIZE = 500

    def self.years
      SiteSetting.isbf_wrapped_notify_years.split("|").map(&:strip).compact_blank.uniq
    end

    def self.deliver_all
      years.each do |year|
        edition = Edition.find(year)
        deliver(edition) if edition
      end
    end

    def self.deliver(edition)
      DistributedMutex.synchronize("isbf_wrapped_announce_#{edition.year}", validity: 15.minutes) do
        recipients(edition).find_in_batches(batch_size: BATCH_SIZE) do |users|
          users.each { |user| notify(user, edition) }
        end
      end
    end

    def self.recipients(edition)
      Population
        .members
        .where("users.suspended_till IS NULL OR users.suspended_till < ?", Time.zone.now)
        .where(<<~SQL, edition.year)
          NOT EXISTS (
            SELECT 1 FROM isbf_wrapped_deliveries
            WHERE user_id = users.id AND year = ?
          )
        SQL
    end

    def self.notify(user, edition)
      Notification.transaction(requires_new: true) do
        claimed = DB.exec(<<~SQL, user_id: user.id, year: edition.year)
          INSERT INTO isbf_wrapped_deliveries (user_id, year)
          VALUES (:user_id, :year)
          ON CONFLICT DO NOTHING
        SQL
        next if claimed.zero?

        # A worker running the previous version may have sent this after the backfill.
        if Notification
             .where(user_id: user.id, notification_type: Notification.types[:custom])
             .where(
               "data::jsonb ->> 'message' = ? AND data::jsonb ->> 'isbf_wrapped_year' = ?",
               MESSAGE,
               edition.year.to_s,
             )
             .exists?
          next
        end

        create_notification(user, edition)
      end
    end

    def self.create_notification(user, edition)
      title, description =
        I18n.with_locale(user.effective_locale) do
          name = edition.name || I18n.t("isbf_wrapped.onebox.default_name")
          [
            I18n.t("isbf_wrapped.notification.title", name:),
            I18n.t("isbf_wrapped.notification.description", year: edition.year),
          ]
        end
      Notification.create!(
        user_id: user.id,
        notification_type: Notification.types[:custom],
        data: {
          message: MESSAGE,
          isbf_wrapped_year: edition.year,
          url: edition.path,
          title:,
          description:,
        }.to_json,
      )
    end
    private_class_method :create_notification
  end
end
