# frozen_string_literal: true

require "tmpdir"

RSpec.describe "ISBF workbench access", type: :request do
  fab!(:admin)
  fab!(:user)

  it "exposes one enabled-by-default switch and persists administrator changes" do
    sign_in(admin)

    get "/admin/plugins.json"
    plugin =
      response.parsed_body.fetch("plugins").find { |entry| entry["name"] == "isbf-workbench" }
    expect(plugin).to include("enabled_setting" => "isbf_workbench_enabled", "enabled" => true)

    put "/admin/site_settings/isbf_workbench_enabled.json",
        params: {
          isbf_workbench_enabled: false,
        }
    expect(response.status).to eq(204)
    expect(SiteSetting.isbf_workbench_enabled).to eq(false)

    put "/admin/site_settings/isbf_workbench_enabled.json", params: { isbf_workbench_enabled: true }
    expect(response.status).to eq(204)
    expect(SiteSetting.isbf_workbench_enabled).to eq(true)
  end

  it "rejects a member changing the switch" do
    sign_in(user)

    put "/admin/site_settings/isbf_workbench_enabled.json",
        params: {
          isbf_workbench_enabled: false,
        }

    expect(response.status).to eq(404)
    expect(SiteSetting.isbf_workbench_enabled).to eq(true)
  end

  it "redirects the workbench while disabled and serves it again when enabled" do
    skip "The calendar plugin provides the workbench route" unless defined?(IsbfCalendar)

    SiteSetting.isbf_workbench_enabled = false
    get "/isbf/workbench"
    expect(response).to redirect_to("/")
    expect(response.headers["Cache-Control"]).to include("no-store")

    get "/isbf/workbench", headers: { "Accept" => "*/*" }
    expect(response).to redirect_to("/")

    get "/isbf/workbench", headers: { "Accept" => "*/*", "X-Requested-With" => "XMLHttpRequest" }
    expect(response.status).to eq(404)

    get "/isbf/workbench.json"
    expect(response.status).to eq(404)

    SiteSetting.isbf_workbench_enabled = true
    get "/isbf/workbench"
    expect(response.status).to eq(200)
  end

  it "keeps the calendar and enabled guides available" do
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    if defined?(IsbfCalendar)
      get "/isbf/calendar"
      expect(response.status).to eq(200)
      get "/isbf/api/entries.json",
          params: {
            from: Time.utc(2026, 12, 1).iso8601,
            to: Time.utc(2027).iso8601,
          }
      expect(response.status).to eq(200)
    end

    if defined?(IsbfGuides)
      SiteSetting.isbf_guides_enabled = true
      get "/guides"
      expect(response.status).to eq(200)
    end
  end

  {
    "isbf-learning" => %w[/isbf/learning /isbf/library],
    "isbf-careers" => %w[/isbf/careers],
    "isbf-resume" => %w[/isbf/workbench/resume /isbf/workbench/resume/shares/1],
    "isbf-alumni" => %w[/isbf/alumni],
    "isbf-marketplace" => %w[/isbf/marketplace],
    "isbf-mbti" => %w[/isbf/mbti],
    "isbf-teamup" => %w[/isbf/teamup],
  }.each do |plugin, page_paths|
    it "redirects #{plugin} pages and returns 404 for their JSON requests" do
      skip "#{plugin} is unavailable" unless Discourse.plugins_by_name.key?(plugin)

      SiteSetting.isbf_workbench_enabled = false
      sign_in(user)

      page_paths.each do |page_path|
        get page_path
        expect(response).to redirect_to("/")
        get "#{page_path}.json"
        expect(response.status).to eq(404)
      end
    end
  end

  it "returns 404 for reading, downloading and writing workbench data" do
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    if defined?(IsbfLearning)
      get "/isbf/library/categories.json"
      expect(response.status).to eq(404)
      get "/isbf/learning/files/#{SecureRandom.uuid}"
      expect(response.status).to eq(404)
    end

    if defined?(IsbfResume)
      post "/isbf-resume/exports.json"
      expect(response.status).to eq(404)
    end

    if defined?(IsbfAlumni)
      get "/isbf/alumni/directory.json"
      expect(response.status).to eq(404)
    end

    if defined?(IsbfMbti)
      get "/isbf/api/mbti/questionnaires.json"
      expect(response.status).to eq(404)
    end
  end

  it "keeps an existing business topic readable and rejects creating a new one" do
    skip "The careers plugin is unavailable" unless defined?(IsbfCareers)

    category = Fabricate(:category)
    first_post = Fabricate(:post, topic: Fabricate(:topic, category: category))
    SiteSetting.isbf_careers_enabled = true
    SiteSetting.isbf_careers_publishing_enabled = true
    SiteSetting.isbf_careers_category_id = category.id
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    get "#{first_post.topic.relative_url}.json"
    expect(response.status).to eq(200)
    expect(response.parsed_body.dig("post_stream", "posts", 0, "id")).to eq(first_post.id)

    expect do
      post "/posts.json",
           params: {
             title: "Campus job opportunity",
             raw: "A new opening for a student intern at the campus library.",
             category: category.id,
           }
    end.not_to change { Topic.where(category_id: category.id).count }
    expect(response.status).to be_between(400, 499)
  end

  it "closes the dedicated careers filter and restores it when the workbench is re-enabled" do
    skip "The careers plugin is unavailable" unless defined?(IsbfCareers)

    category = Fabricate(:category)
    topic = Fabricate(:post, topic: Fabricate(:topic, category:)).topic
    SiteSetting.isbf_careers_enabled = true
    SiteSetting.isbf_careers_category_id = category.id
    sign_in(user)

    SiteSetting.isbf_workbench_enabled = false
    get "/filter.json", params: { q: "isbf-careers:all" }
    expect(response.status).to eq(200)
    expect(response.parsed_body.dig("topic_list", "topics")).to be_empty

    SiteSetting.isbf_workbench_enabled = true
    get "/filter.json", params: { q: "isbf-careers:all" }
    expect(response.status).to eq(200)
    expect(response.parsed_body.dig("topic_list", "topics").pluck("id")).to eq([topic.id])
  end

  it "serves images attached to existing visible posts and closes unbound images" do
    skip "The marketplace plugin is unavailable" unless defined?(IsbfMarketplace)

    category = Fabricate(:category)
    topic = Fabricate(:topic, category: category, user: user)
    Fabricate(:post, topic: topic, user: user)
    bound_id = SecureRandom.uuid
    draft_id = SecureRandom.uuid
    topic.custom_fields[IsbfMarketplace::IMAGES_FIELD] = [bound_id]
    topic.save_custom_fields
    SiteSetting.isbf_marketplace_enabled = true
    SiteSetting.isbf_marketplace_category_id = category.id
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    Dir.mktmpdir do |storage|
      IsbfMarketplace::Images.stubs(:root).returns(storage)
      { bound_id => topic.id, draft_id => nil }.each do |image_id, topic_id|
        PluginStore.set(
          IsbfMarketplace::STORE,
          "image:#{image_id}",
          {
            owner_id: user.id,
            bound: topic_id.present?,
            topic_id:,
            name: "photo.png",
            content_type: "image/png",
          },
        )
        File.binwrite(IsbfMarketplace::Images.path(image_id), "image bytes")
      end

      get "/isbf/marketplace/images/#{bound_id}"
      expect(response.status).to eq(200)
      expect(response.body).to eq("image bytes")

      get "/isbf/marketplace/images/#{draft_id}"
      expect(response.status).to eq(404)
    end
  end

  it "closes the configured forum assistant page and API for members" do
    unless defined?(DiscourseAi::ForumAssistant::Configuration)
      skip "The forum assistant is unavailable"
    end

    SiteSetting.ai_forum_assistant_restrict_members = true
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    get "/discourse-ai/ai-bot/conversations"
    expect(response).to redirect_to("/")
    get "/discourse-ai/ai-bot/forum-assistant/status.json"
    expect(response.status).to eq(404)
    post "/discourse-ai/ai-bot/forum-assistant/conversations.json", params: { raw: "A question" }
    expect(response.status).to eq(404)
  end

  it "closes old assistant conversations through native topic URLs and leaves ordinary messages readable" do
    unless defined?(DiscourseAi::ForumAssistant::Configuration)
      skip "The forum assistant is unavailable"
    end

    recipient = Fabricate(:user)
    assistant = Fabricate(:ai_agent)
    assistant_topic = Fabricate(:private_message_topic, user: user, recipient:)
    message_topic = Fabricate(:private_message_topic, user: user, recipient:)
    [assistant_topic, message_topic].each { |topic| Fabricate(:post, topic:, user:) }
    assistant_topic.custom_fields["ai_agent_id"] = assistant.id
    assistant_topic.save_custom_fields
    SiteSetting.ai_forum_assistant_agent = assistant.id.to_s
    SiteSetting.ai_forum_assistant_restrict_members = true
    SiteSetting.isbf_workbench_enabled = false
    sign_in(user)

    get "#{assistant_topic.relative_url}.json"
    expect(response.status).to be_in([403, 404])
    get "#{message_topic.relative_url}.json"
    expect(response.status).to eq(200)

    SiteSetting.isbf_workbench_enabled = true
    get "#{assistant_topic.relative_url}.json"
    expect(response.status).to eq(200)
  end
end
