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
        .where.not(id: delivered(edition).select(:user_id))
    end

    def self.delivered(edition)
      marker = Notification.sanitize_sql_like(%("isbf_wrapped_year":#{edition.year}))
      Notification.where(notification_type: Notification.types[:custom]).where(
        "data LIKE ?",
        "%#{marker}%",
      )
    end

    def self.notify(user, edition)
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
  end
end
