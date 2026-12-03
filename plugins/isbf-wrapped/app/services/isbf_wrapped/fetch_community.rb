# frozen_string_literal: true

module ::IsbfWrapped
  class FetchCommunity
    include Service::Base

    try do
      model :report
      step :publish_community_report
    end

    private

    def fetch_report(edition:)
      CommunityReport.new(edition)
    end

    def publish_community_report(report:)
      context[:payload] = Cache.community(report)
    end
  end
end
