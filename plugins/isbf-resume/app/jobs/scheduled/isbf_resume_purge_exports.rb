# frozen_string_literal: true

module ::Jobs
  class IsbfResumePurgeExports < ::Jobs::Scheduled
    every 1.hour

    def execute(_args)
      ::IsbfResume::Export.purge_expired!
    end
  end
end
