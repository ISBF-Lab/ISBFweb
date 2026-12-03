# frozen_string_literal: true

require "rails_helper"
require "digest"
require "tmpdir"

RSpec.describe IsbfWrapped::PagesController do
  fab!(:user)

  let(:font_path) { "static/Inter-AbCd1234.woff2" }

  around do |example|
    Dir.mktmpdir("wrapped-web") do |directory|
      @web = Pathname.new(directory)
      @web.join("dist/static").mkpath
      files = { "index.html" => "<!doctype html><title>Wrapped</title>", font_path => "font bytes" }
      manifest =
        files.to_h do |path, body|
          file = "dist/#{path}"
          @web.join(file).write(body)
          [path, { file:, sha256: Digest::SHA256.hexdigest(body) }]
        end
      @web.join("asset-manifest.json").write(manifest.to_json)
      stub_const(IsbfWrapped::Assets, :ROOT, @web) { example.run }
    end
  end

  before { SiteSetting.isbf_wrapped_enabled = true }

  describe "#latest" do
    it "redirects the member to the latest configured and enabled edition" do
      sign_in(user)
      SiteSetting.isbf_wrapped_years = "2026|2027"

      get "/wrapped"

      expect(response).to redirect_to("/wrapped/2026")
    end
  end

  describe "#show" do
    it "preserves the destination when a guest opens a valid edition" do
      [true, false].each do |login_required|
        SiteSetting.login_required = login_required

        get "/wrapped/2026?from=home"

        expect(response).to redirect_to("/login")
        expect(cookies[:destination_url]).to end_with("/wrapped/2026?from=home")
      end
    end

    it "serves the standalone build under the strict policy and without caching" do
      sign_in(user)

      get "/wrapped/2026"

      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("text/html")
      expect(response.body).to eq(@web.join("dist/index.html").read)
      expect(response.headers["Cache-Control"]).to eq("no-store")
      expect(response.headers["Content-Security-Policy"]).to eq(
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'none'",
      )
    end

    it "returns 404 for a missing or disabled edition" do
      sign_in(user)

      get "/wrapped/2027"
      expect(response).to have_http_status(:not_found)

      SiteSetting.isbf_wrapped_years = "2027"
      get "/wrapped/2026"
      expect(response).to have_http_status(:not_found)

      SiteSetting.isbf_wrapped_enabled = false
      get "/wrapped"
      expect(response).to have_http_status(:not_found)
    end

    it "returns 503 when the build has not been delivered" do
      sign_in(user)
      @web.join("asset-manifest.json").unlink

      get "/wrapped/2026"

      expect(response).to have_http_status(:service_unavailable)
      expect(response.headers["Cache-Control"]).to eq("no-store")
    end
  end

  describe "#asset" do
    it "returns 404 for guest asset requests even with JSON or XHR headers" do
      SiteSetting.login_required = true

      get "/wrapped/#{font_path}",
          headers: {
            "X-Requested-With" => "XMLHttpRequest",
            :Accept => "application/json",
          }

      expect(response).to have_http_status(:not_found)
    end

    it "serves allowlisted hashed assets with the intended MIME type and private cache" do
      sign_in(user)

      get "/wrapped/#{font_path}"

      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("font/woff2")
      expect(response.body).to eq("font bytes")
      expect(response.headers["Cache-Control"].split(/,\s*/)).to contain_exactly(
        "private",
        "max-age=31536000",
        "immutable",
      )
      expect(response.headers["X-Content-Type-Options"]).to eq("nosniff")
      expect(response.headers["Referrer-Policy"]).to eq("strict-origin-when-cross-origin")
    end

    it "returns 404 for source, HTML, unlisted and symlinked files" do
      sign_in(user)
      @web.join("private.txt").write("private bytes")
      font = @web.join("dist", font_path)
      font.unlink
      font.make_symlink(@web.join("private.txt"))

      [
        font_path,
        "static/src/main.js",
        "static/index.html",
        "static/missing-AbCd1234.js",
      ].each do |path|
        get "/wrapped/#{path}"
        expect(response).to have_http_status(:not_found)
      end
    end
  end
end
