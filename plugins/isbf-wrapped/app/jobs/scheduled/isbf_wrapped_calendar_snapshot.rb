# frozen_string_literal: true

module ::Jobs
  class IsbfWrappedCalendarSnapshot < ::Jobs::Scheduled
    every 1.minute

    def execute(_args)
      now = Time.current
      ::IsbfWrapped::Edition.enabled.each do |edition|
        ::IsbfWrapped::CalendarSnapshot.capture(edition, now:)
      rescue ActiveRecord::ActiveRecordError, Redis::BaseError => error
        Rails.logger.warn("Wrapped #{edition.year} calendar snapshot unavailable (#{error.class})")
      end
    end
  end
end
