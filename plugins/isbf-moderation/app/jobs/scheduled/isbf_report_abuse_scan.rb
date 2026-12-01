# frozen_string_literal: true

module Jobs
  class IsbfReportAbuseScan < ::Jobs::Scheduled
    every 1.minute

    def execute(_args)
      ::IsbfModeration::ReportAbuse.scan!
    end
  end
end
