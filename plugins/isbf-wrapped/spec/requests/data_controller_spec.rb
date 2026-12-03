# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::DataController do
  fab!(:user) { Fabricate(:user, created_at: Time.utc(2026, 10, 4)) }
  fab!(:other) { Fabricate(:user, created_at: Time.utc(2026, 10, 4)) }

  let(:headers) { { :Accept => "application/json", "X-Requested-With" => "XMLHttpRequest" } }
  let(:community_path) { "/wrapped/2026/community.json" }
  let(:personal_path) { "/wrapped/2026/me.json" }

  before do
    SiteSetting.isbf_wrapped_enabled = true
    freeze_time Time.utc(2026, 12, 3, 10)
  end

  describe "#community" do
    it "returns 403 to guests and 404 for unpublished editions" do
      [true, false].each do |login_required|
        SiteSetting.login_required = login_required
        get community_path, headers: { Accept: "application/json" }
        expect(response).to have_http_status(:forbidden)
      end

      get("/wrapped/2027/community.json", headers:)
      expect(response).to have_http_status(:not_found)
    end

    it "accepts the browser's non-XHR request and follows the v1 fixture" do
      sign_in(user)

      get community_path, headers: { Accept: "application/json" }

      expect(response).to have_http_status(:ok)
      expect(response.headers["Cache-Control"].split(/,\s*/)).to contain_exactly(
        "private",
        "no-cache",
      )
      fixture = JSON.parse(IsbfWrapped::Assets::ROOT.join("fixtures/community.one.json").read)
      expect(response.parsed_body.keys).to match_array(fixture.keys)
      expect(response.parsed_body).to include(
        "schema" => fixture.fetch("schema"),
        "version" => fixture.fetch("version"),
        "window" => fixture.fetch("window"),
        "resolution" => fixture.fetch("resolution"),
        "environment" => "test",
      )
      expect(response.parsed_body.fetch("hours").size).to eq(6)
      expect(response.parsed_body.fetch("series").last).to eq(
        "starts_on" => "2026-12-27",
        "posts" => nil,
        "future" => true,
      )
      expect(response.body).not_to match(/"(?:user_id|username|title)"\s*:/)
      expect(Discourse.redis.smembers("isbf_wrapped:revealed:v1:2026")).to be_empty
    end

    it "returns unavailable if a required count cannot be computed" do
      sign_in(user)
      IsbfWrapped::Population.stubs(:members).raises(ActiveRecord::ConnectionNotEstablished)

      get(community_path, headers:)

      expect(response).to have_http_status(:service_unavailable)
      expect(response.parsed_body).to eq("status" => "unavailable")
    end

    it "caches the community result for a given privacy threshold" do
      sign_in(user)
      get(community_path, headers:)
      expect(response.parsed_body.dig("content", "topics")).to eq(0)

      Fabricate(:post, user:, created_at: 1.day.ago)
      get(community_path, headers:)
      expect(response.parsed_body.dig("content", "topics")).to eq(0)

      SiteSetting.isbf_wrapped_min_cell_size = 6
      get(community_path, headers:)
      expect(response.parsed_body).to include("min_cell_size" => 6)
      expect(response.parsed_body.dig("content", "topics")).to eq(1)
    end
  end

  describe "#me" do
    it "returns 404 on GET and 403 for guests" do
      post(personal_path, headers:)
      expect(response).to have_http_status(:forbidden)

      sign_in(user)
      get(personal_path, headers:)
      expect(response).to have_http_status(:not_found)
      expect(Discourse.redis.smembers("isbf_wrapped:revealed:v1:2026")).to be_empty
    end

    it "requires a browser session even when a valid API key authenticates the user" do
      key = Fabricate(:api_key, user:)
      api_headers = headers.merge("Api-Key" => key.key, "Api-Username" => user.username)
      get(community_path, headers: api_headers)
      expect(response).to have_http_status(:ok)

      post(personal_path, headers: api_headers)
      expect(response).to have_http_status(:forbidden)
      expect(Discourse.redis.smembers("isbf_wrapped:revealed:v1:2026")).to be_empty
    end

    context "with CSRF protection enabled" do
      before { ActionController::Base.allow_forgery_protection = true }
      after { ActionController::Base.allow_forgery_protection = false }

      it "requires a valid session token and records the reveal after success" do
        sign_in(user)
        post(personal_path, headers:)
        expect(response).to have_http_status(:forbidden)
        expect(Discourse.redis.smembers("isbf_wrapped:revealed:v1:2026")).to be_empty

        sign_in(user)
        get("/session/csrf.json", headers:)
        csrf = response.parsed_body.fetch("csrf")
        post personal_path, headers: headers.merge("X-CSRF-Token" => csrf)

        expect(response).to have_http_status(:ok)
        expect(response.headers["Cache-Control"].split(/,\s*/)).to contain_exactly(
          "private",
          "no-store",
        )
        expect(Discourse.redis.smembers("isbf_wrapped:revealed:v1:2026")).to eq([user.id.to_s])
      end
    end

    it "ignores other user IDs and isolates each member's cached report" do
      Fabricate(:post, user:, created_at: 10.days.ago)
      sign_in(user)

      post(personal_path, params: { user_id: other.id }, headers:)

      expect(response).to have_http_status(:ok)
      fixture = JSON.parse(IsbfWrapped::Assets::ROOT.join("fixtures/me.ok.json").read)
      expect(response.parsed_body.keys).to match_array(fixture.keys)
      expect(response.parsed_body).to include("has_posts" => true, "topics" => 1)
      expect(response.body).not_to match(/"(?:user_id|username|title)"\s*:/)

      sign_in(other)
      post(personal_path, params: { user_id: user.id }, headers:)

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body).to include("has_posts" => false, "topics" => 0)
    end

    context "with rate limiting enabled" do
      before { RateLimiter.enable }

      it "enforces the minute limit per member even when the response is cached" do
        sign_in(user)
        5.times do
          post(personal_path, headers:)
          expect(response).to have_http_status(:ok)
        end

        post(personal_path, headers:)
        expect(response).to have_http_status(:too_many_requests)
        expect(response.headers["Retry-After"].to_i).to be_between(1, 60)
        expect(response.headers["Cache-Control"]).to include("no-store")

        sign_in(other)
        post(personal_path, headers:)
        expect(response).to have_http_status(:ok)
      end

      it "enforces the configured hourly limit across minute windows" do
        SiteSetting.isbf_wrapped_personal_rate_limit_per_hour = 1
        sign_in(user)
        post(personal_path, headers:)
        expect(response).to have_http_status(:ok)

        freeze_time 61.seconds.from_now
        post(personal_path, headers:)
        expect(response).to have_http_status(:too_many_requests)
        expect(response.headers["Retry-After"].to_i).to be_between(1, 3599)
      end
    end
  end
end
