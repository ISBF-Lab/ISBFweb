# frozen_string_literal: true

module ::Jobs
  # Reaches members who joined after the announcement went out.
  class IsbfWrappedNotifySweep < ::Jobs::Scheduled
    every 1.hour

    def execute(_args)
      ::IsbfWrapped::Announcement.deliver_all if ::IsbfWrapped::Announcement.years.any?
    end
  end
end
