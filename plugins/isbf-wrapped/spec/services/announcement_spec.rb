# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::Announcement do
  fab!(:member, :user)
  fab!(:other_member, :user)
  fab!(:suspended) { Fabricate(:user, suspended_till: 1.week.from_now, suspended_at: 1.day.ago) }

  let(:edition) { IsbfWrapped::Edition.find("2026") }

  def wrapped_notifications
    Notification
      .where(notification_type: Notification.types[:custom])
      .select { |notification| notification.data_hash[:message] == described_class::MESSAGE }
  end

  before do
    SiteSetting.isbf_wrapped_enabled = true
    SiteSetting.default_locale = "zh_CN"
  end

  it "sends nothing until the year is listed" do
    described_class.deliver_all

    expect(wrapped_notifications).to be_empty
  end

  it "notifies each member once per year, with a link and no other data" do
    pool_user = Fabricate(:wrapped_pool_account).user
    SiteSetting.isbf_wrapped_notify_years = "2026"

    2.times { described_class.deliver_all }

    recipients = wrapped_notifications.map(&:user_id)
    expect(recipients).to include(member.id, other_member.id)
    expect(recipients).not_to include(pool_user.id, suspended.id)
    expect(recipients).to eq(recipients.uniq)
    expect(wrapped_notifications.first.data_hash).to include(
      url: "/wrapped/2026",
      isbf_wrapped_year: 2026,
      title: "ISBF-One 元年",
      description: "2026 年度回顾上线了",
    )
  end

  it "reaches members who join after the first run" do
    SiteSetting.isbf_wrapped_notify_years = "2026"
    described_class.deliver_all
    newcomer = Fabricate(:user)

    Jobs::IsbfWrappedNotifySweep.new.execute({})

    expect(wrapped_notifications.count { |n| n.user_id == newcomer.id }).to eq(1)
  end

  it "skips a listed year that is not enabled" do
    SiteSetting.isbf_wrapped_notify_years = "2026|2030"
    SiteSetting.isbf_wrapped_enabled = false

    described_class.deliver_all

    expect(wrapped_notifications).to be_empty
  end

  it "starts sending when the setting changes" do
    expect_enqueued_with(job: :isbf_wrapped_notify) do
      SiteSetting.isbf_wrapped_notify_years = "2026"
    end
  end
end
