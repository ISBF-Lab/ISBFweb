# frozen_string_literal: true

require "rails_helper"
require_relative "../../db/migrate/20261212103808_create_isbf_wrapped_deliveries"

RSpec.describe CreateIsbfWrappedDeliveries do
  it "backfills only distinct surviving annual announcements" do
    member = Fabricate(:user)
    other = Fabricate(:user)
    message = IsbfWrapped::Announcement::MESSAGE
    [2025, 2026, 2026, "invalid"].each do |year|
      Notification.create!(
        user: member,
        notification_type: Notification.types[:custom],
        data: { message:, isbf_wrapped_year: year }.to_json,
      )
    end
    Notification.create!(
      user: other,
      notification_type: Notification.types[:custom],
      data: { message: "other", isbf_wrapped_year: 2026 }.to_json,
    )
    Notification.create!(
      user: other,
      notification_type: Notification.types[:mentioned],
      data: { message:, isbf_wrapped_year: 2026 }.to_json,
    )

    freeze_time 2.hours.from_now
    migration = described_class.new
    migration.suppress_messages do
      migration.migrate(:down)
      migration.migrate(:up)
    end

    expect(
      DB
        .query("SELECT user_id, year FROM isbf_wrapped_deliveries")
        .map { |row| [row.user_id, row.year] },
    ).to contain_exactly([member.id, 2025], [member.id, 2026])
  end
end
