# frozen_string_literal: true

RSpec.describe Jobs::IsbfReportAbuseScan do
  fab!(:reporter) { Fabricate(:user, trust_level: 1) }
  fab!(:moderator)

  before do
    freeze_time(Time.now.change(usec: 0))
    set_report_abuse_enabled(true)
  end

  def flag_score(
    status,
    reviewed_at: Time.current,
    reviewed_by: moderator,
    created_at: Time.current
  )
    reviewable = Fabricate(:reviewable_flagged_post, created_by: reporter, reviewable_scores: [])
    Fabricate(
      :reviewable_score,
      reviewable: reviewable,
      reviewable_score_type: PostActionType.types[:off_topic],
      status: status,
      user: reporter,
      reviewed_at: reviewed_at,
      reviewed_by: reviewed_by,
      created_at: created_at,
    )
  end

  def restrictions
    UserHistory.where(target_user: reporter, custom_type: "isbf_report_restriction")
  end

  it "counts explicit rejections at the configured interval and uses fresh evidence after expiry" do
    enabled_at = Time.now
    4.times { flag_score(:disagreed) }
    flag_score(:disagreed, reviewed_at: 1.second.ago)
    flag_score(:disagreed, reviewed_by: Discourse.system_user)
    flag_score(:ignored)
    flag_score(:pending, reviewed_at: nil, reviewed_by: nil)
    flag_score(:disagreed).update!(status: :agreed)

    described_class.new.execute({})
    expect(restrictions).to be_empty

    freeze_time(enabled_at + 1.minute)
    flag_score(:disagreed, created_at: enabled_at - 1.day)
    described_class.new.execute({})
    expect(restrictions).to be_empty

    SiteSetting.isbf_report_abuse_scan_interval_minutes = 1
    described_class.new.execute({})
    log = restrictions.sole
    expect(log.details).to include("rule: rejection", "count: 5", 24.hours.from_now.utc.iso8601)

    target = Fabricate(:post)
    expect(PostActionCreator.off_topic(reporter, target).forbidden).to eq(true)

    freeze_time(24.hours.from_now)
    described_class.new.execute({})
    expect(restrictions.pluck(:id)).to eq([log.id])
    expect(PostActionCreator.off_topic(reporter, target)).to be_success
  end

  it "counts a rejected chat report and uses the later of the two restriction deadlines" do
    SiteSetting.isbf_report_abuse_rejection_window_days = 1
    SiteSetting.isbf_report_abuse_rejection_threshold = 1
    SiteSetting.isbf_report_abuse_burst_threshold = 1
    SiteSetting.chat_enabled = true
    SiteSetting.chat_allowed_groups = Group::AUTO_GROUPS[:everyone]
    SiteSetting.chat_message_flag_allowed_groups = Group::AUTO_GROUPS[:everyone]
    flag_score(:disagreed)
    freeze_time(2.days.from_now)
    submitted_at = Time.now

    result =
      Chat::ReviewQueue.new.flag_message(
        Fabricate(:chat_message),
        reporter.guardian,
        ReviewableScore.types[:off_topic],
      )
    expect(result[:success]).to eq(true)
    expect(restrictions.sole.details).to include("rule: burst")
    expect(result[:reviewable].perform(moderator, :disagree)).to be_success
    expect(result[:reviewable_score].reload).to be_disagreed
    described_class.new.execute({})

    expect(restrictions.count).to eq(2)
    expect(restrictions.order(:id).last.details).to include("rule: rejection", "count: 1")

    target = Fabricate(:post)
    freeze_time(submitted_at + 1.hour)
    expect(PostActionCreator.off_topic(reporter, target).forbidden).to eq(true)
    freeze_time(submitted_at + 24.hours)
    expect(PostActionCreator.off_topic(reporter, target)).to be_success
  end
end
