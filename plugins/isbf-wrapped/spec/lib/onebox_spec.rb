# frozen_string_literal: true

require "rails_helper"

RSpec.describe IsbfWrapped::Onebox do
  let(:base) { Discourse.base_url }

  def card(path)
    url = "#{base}#{path}"
    described_class.card(url, Discourse.route_for(url))
  end

  def inline(path)
    url = "#{base}#{path}"
    described_class.inline(url, Discourse.route_for(url))
  end

  before do
    SiteSetting.isbf_wrapped_enabled = true
    SiteSetting.default_locale = "zh_CN"
  end

  it "builds a card from the edition alone" do
    html = card("/wrapped/2026")

    expect(html).to include(%(href="#{base}/wrapped/2026"), "元年", "ISBF-One 2026 年度回顾", "打开")
    expect(card("/wrapped")).to eq(html)
    expect(inline("/wrapped/2026")).to eq(url: "#{base}/wrapped/2026", title: "ISBF-One 元年 2026")
  end

  it "writes the card in the site language whoever pastes the link" do
    I18n.with_locale(:en) { expect(card("/wrapped/2026")).to include("年度回顾", "打开") }
  end

  it "leaves disabled years, unknown years and data routes as plain links" do
    expect(card("/wrapped/2030")).to be_nil
    expect(card("/wrapped/2026/community.json")).to be_nil
    expect(card("/wrapped/static/index.js")).to be_nil

    SiteSetting.isbf_wrapped_enabled = false
    expect(card("/wrapped/2026")).to be_nil
    expect(inline("/wrapped/2026")).to be_nil
  end

  it "is what a post shows for the pasted link" do
    expect(Oneboxer.preview("#{base}/wrapped/2026", invalidate_oneboxes: true)).to include(
      "isbf-wrapped-onebox",
    )
  end
end
