# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Learning resource pages", type: :request do
  fab!(:category)
  fab!(:admin)
  fab!(:member) { Fabricate(:user, active: true, approved: true, refresh_auto_groups: true) }
  let(:course) { IsbfLearning::Courses.create(admin, name: "Calculus", grade: 1) }

  before do
    SiteSetting.isbf_learning_enabled = true
    SiteSetting.isbf_learning_category_id = category.id
    category.set_permissions(trust_level_0: :full, staff: :full)
    category.save!
    sign_in(member)
  end

  def resource_post(number, catalog_entry = course)
    topic = Fabricate(:topic, title: "Calculus reference #{number}", category:)
    post = Fabricate(:post, topic:, user: admin)
    topic.custom_fields[IsbfLearning::COURSE_FIELD] = catalog_entry.fetch("id")
    topic.custom_fields[IsbfLearning::LINK_FIELD] = "https://example.org/notes/#{number}"
    topic.save_custom_fields
    post
  end

  def page(**params)
    get "/isbf/learning/resources.json", params: { course_id: course.fetch("id") }.merge(params)
    expect(response).to have_http_status(:ok)
    response.parsed_body
  end

  it "keeps catalog and association reads bounded from one result to a full page" do
    first = resource_post(1)
    expect(page.fetch("resources").sole.fetch("id")).to eq(first.topic_id)
    single = track_sql_queries { page }
    19.times { |number| resource_post(number + 2) }
    full = track_sql_queries { expect(page.fetch("resources").size).to eq(20) }

    tables =
      /FROM "(plugin_store_rows|topic_custom_fields|post_custom_fields|categories|posts|users|shared_drafts)"/
    expect(full.grep(tables).size).to be <= single.grep(tables).size + 1
  end

  it "keeps a stable boundary and excludes hidden resources" do
    posts = (1..21).map { |number| resource_post(number) }
    resource_post(22).update!(hidden: true)
    first = page
    second = page(page: 1)
    expect(first.fetch("has_more")).to eq(true)
    expect(second.fetch("has_more")).to eq(false)
    rows = first.fetch("resources") + second.fetch("resources")
    expect(rows.map { |item| item["id"] }).to eq(posts.reverse.map(&:topic_id))
    expect(rows).to all(include("can_delete" => false))
  end

  it "filters removed courses from cross-course search without hiding active courses" do
    other = IsbfLearning::Courses.create(admin, name: "Physics", grade: 2)
    removed = IsbfLearning::Courses.create(admin, name: "Old course", grade: 3)
    posts = [resource_post(1), resource_post(2, other), resource_post(3, removed)]
    PluginStore.set(
      IsbfLearning::STORE,
      "courses",
      [course, other, removed.merge("deleted_at" => Time.now.utc.iso8601)],
    )

    with_search_indexer_enabled do
      posts.each do |post|
        SearchIndexer.index(post, force: true)
        SearchIndexer.index(post.topic, force: true)
      end
      results = page(q: "calculus").fetch("resources")
      expect(results.map { |item| [item["id"], item.dig("course", "id")] }).to contain_exactly(
        [posts.first.topic_id, course.fetch("id")],
        [posts.second.topic_id, other.fetch("id")],
      )
    end
  end
end
