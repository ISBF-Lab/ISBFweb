# frozen_string_literal: true

module ::Jobs
  class IsbfWrappedNotify < ::Jobs::Base
    def execute(_args)
      ::IsbfWrapped::Announcement.deliver_all
    end
  end
end
