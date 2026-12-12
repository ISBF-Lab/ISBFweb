# frozen_string_literal: true

namespace :isbf_learning do
  namespace :files do
    desc "Report private attachment references, disk usage and quota without writing"
    task report: :environment do
      puts JSON.pretty_generate(IsbfLearning::FileMaintenance.new.report)
    end

    desc "Manually observe legacy files and remove unbound attachments after seven days"
    task cleanup: :environment do
      maintenance = IsbfLearning::FileMaintenance.new
      result = maintenance.cleanup!
      puts JSON.pretty_generate(cleanup: result, report: maintenance.report)
      if result[:failed].positive?
        abort "Some private attachments could not be removed. Retry after checking storage."
      end
    end
  end
end
