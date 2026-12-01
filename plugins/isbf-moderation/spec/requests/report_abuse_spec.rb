# frozen_string_literal: true

RSpec.describe "ISBF report restrictions", type: :request do
  fab!(:reporter) { Fabricate(:user, trust_level: 1) }
  fab!(:author, :user)
  fab!(:chat_message)

  before do
    freeze_time(Time.now.change(usec: 0))
    set_report_abuse_enabled(true)
    SiteSetting.chat_enabled = true
    SiteSetting.chat_allowed_groups = Group::AUTO_GROUPS[:everyone]
    SiteSetting.chat_message_flag_allowed_groups = Group::AUTO_GROUPS[:everyone]
    sign_in(reporter)
  end

  def flag_post(target, **options)
    post "/post_actions.json",
         params: { id: target.id, post_action_type_id: PostActionType.types[:off_topic] }.merge(
           options,
         )
  end

  def severely_report(target, reason: "This post raises a serious community concern.")
    post "/isbf/moderation/severe-reports.json",
         params: {
           post_id: target.id,
           reason: reason,
           confirmed: true,
         },
         as: :json
  end

  def flag_chat(message)
    RateLimiter.enable
    post "/chat/api/channels/#{message.chat_channel_id}/messages/#{message.id}/flags",
         params: {
           flag_type_id: ReviewableScore.types[:off_topic],
         }
  ensure
    RateLimiter.disable
  end

  it "pauses all report entry points after the tenth submission and resumes them at expiry" do
    started_at = Time.now
    original = Fabricate(:post, user: author)
    reply = Fabricate(:post, topic: original.topic, user: author)
    pm_topic = Fabricate(:private_message_topic, user: author, recipient: reporter)
    pm_post = Fabricate(:private_message_post, topic: pm_topic, user: author)
    severe_post = Fabricate(:post, user: author)

    flag_post(original.topic, flag_topic: true)
    expect(response).to have_http_status(:ok)
    flag_post(reply)
    expect(response).to have_http_status(:ok)
    flag_post(pm_post)
    expect(response).to have_http_status(:ok)
    messages = [chat_message, *Fabricate.times(3, :chat_message)]
    messages.each do |message|
      flag_chat(message)
      expect(response).to have_http_status(:ok)
    end
    severely_report(severe_post)
    expect(response).to have_http_status(:ok)
    Fabricate
      .times(2, :post, user: author)
      .each do |target|
        flag_post(target)
        expect(response).to have_http_status(:ok)
      end

    blocked_post = Fabricate(:post, user: author)
    blocked_message = Fabricate(:chat_message, chat_channel: chat_message.chat_channel)
    restriction_message =
      I18n.t("isbf_moderation.report_restricted", time_left: RateLimiter.time_left(1.hour.to_i))

    flag_post(blocked_post)
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body["errors"]).to eq([restriction_message])
    severely_report(blocked_post)
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body["errors"]).to eq([restriction_message])
    flag_chat(blocked_message)
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body["errors"]).to eq([restriction_message])

    expect(ReviewableScore.where(user: reporter).count).to eq(10)
    expect(blocked_post.reload).not_to be_hidden
    log = UserHistory.find_by!(target_user: reporter, custom_type: "isbf_report_restriction")
    expect(log.details).to include("rule: burst", "count: 10", (started_at + 1.hour).iso8601)

    freeze_time(started_at + 1.hour)
    flag_post(blocked_post)
    expect(response).to have_http_status(:ok)
  end

  it "deduplicates severe upgrades and retries and counts reports later withdrawn" do
    SiteSetting.isbf_report_abuse_burst_threshold = 3
    first = Fabricate(:post, user: author)
    withdrawn = Fabricate(:post, user: author)

    flag_post(first)
    expect(response).to have_http_status(:ok)
    flag_post(first)
    expect(response).to have_http_status(:forbidden)
    severely_report(first)
    expect(response).to have_http_status(:ok)
    receipt = response.parsed_body
    severely_report(first)
    expect(response.parsed_body).to eq(receipt)

    flag_post(withdrawn)
    expect(response).to have_http_status(:ok)
    delete "/post_actions/#{withdrawn.id}.json",
           params: {
             post_action_type_id: PostActionType.types[:off_topic],
           }
    expect(response).to have_http_status(:ok)

    next_post = Fabricate(:post, user: author)
    severely_report(next_post, reason: "")
    expect(response).to have_http_status(:bad_request)
    flag_post(next_post)
    expect(response).to have_http_status(:ok)

    severely_report(first)
    expect(response.parsed_body).to eq(receipt)
    flag_post(Fabricate(:post, user: author))
    expect(response).to have_http_status(:forbidden)
  end

  it "starts counting afresh on enable and uses a sliding submission window" do
    SiteSetting.isbf_report_abuse_burst_threshold = 2
    set_report_abuse_enabled(false)
    Fabricate
      .times(2, :post, user: author)
      .each do |target|
        flag_post(target)
        expect(response).to have_http_status(:ok)
      end

    freeze_time(1.minute.from_now)
    set_report_abuse_enabled(true)
    flag_post(Fabricate(:post, user: author))
    expect(response).to have_http_status(:ok)

    freeze_time(10.minutes.from_now)
    Fabricate
      .times(2, :post, user: author)
      .each do |target|
        flag_post(target)
        expect(response).to have_http_status(:ok)
      end
    target = Fabricate(:post, user: author)
    flag_post(target)
    expect(response).to have_http_status(:forbidden)

    set_report_abuse_enabled(false)
    flag_post(target)
    expect(response).to have_http_status(:ok)

    freeze_time(1.second.from_now)
    set_report_abuse_enabled(true)
    flag_post(Fabricate(:post, user: author))
    expect(response).to have_http_status(:ok)
  end

  it "allows replies, likes, and normal private messages during a reporting restriction" do
    SiteSetting.isbf_report_abuse_burst_threshold = 1
    flag_post(Fabricate(:post, user: author))
    expect(response).to have_http_status(:ok)

    target = Fabricate(:post, user: author)
    flag_post(target)
    expect(response).to have_http_status(:forbidden)
    post "/post_actions.json",
         params: {
           id: target.id,
           post_action_type_id: PostActionType.types[:like],
         }
    expect(response).to have_http_status(:ok)
    post "/posts.json",
         params: {
           topic_id: target.topic_id,
           raw: "Here is my reply to this topic.",
         }
    expect(response).to have_http_status(:ok)
    post "/posts.json",
         params: {
           archetype: Archetype.private_message,
           title: "A message to an author",
           raw: "This is an ordinary private message.",
           target_recipients: author.username,
         }
    expect(response).to have_http_status(:ok)
  end

  it "exposes the switch and lets an administrator change the scan interval" do
    original_provider = SiteSetting.provider
    SiteSetting.provider = SiteSettings::DbProvider.new(SiteSetting)
    sign_in(Fabricate(:admin))

    get "/admin/site_settings.json"
    expect(response).to have_http_status(:ok)
    names = response.parsed_body["site_settings"].pluck("setting")
    expect(names).to include("isbf_report_abuse_enabled", "isbf_report_abuse_scan_interval_minutes")

    put "/admin/site_settings/isbf_report_abuse_scan_interval_minutes.json",
        params: {
          isbf_report_abuse_scan_interval_minutes: 3,
        }
    expect(response).to have_http_status(:no_content)
    expect(SiteSetting.isbf_report_abuse_scan_interval_minutes).to eq(3)
  ensure
    SiteSetting.provider = original_provider
  end
end
