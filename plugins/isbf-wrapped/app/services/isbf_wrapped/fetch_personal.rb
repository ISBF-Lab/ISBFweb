# frozen_string_literal: true

module ::IsbfWrapped
  class FetchPersonal
    include Service::Base

    try do
      policy :eligible_member
      model :report
      step :reveal_personal_report
    end

    private

    def eligible_member(guardian:)
      guardian.user && Population.members.exists?(id: guardian.user.id)
    end

    def fetch_report(edition:, guardian:)
      PersonalReport.new(edition, guardian.user)
    end

    def reveal_personal_report(report:)
      context[:payload] = Cache.personal(report)
      Cache.record_reveal(report)
    end
  end
end
