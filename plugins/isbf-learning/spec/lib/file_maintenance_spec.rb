# frozen_string_literal: true

require "rails_helper"
require "tmpdir"

RSpec.describe IsbfLearning::FileMaintenance do
  fab!(:category)
  fab!(:admin)
  fab!(:member) { Fabricate(:user, active: true, approved: true, refresh_auto_groups: true) }

  let(:maintenance) { described_class.new }
  let(:files) { IsbfLearning::Files }

  before do
    SiteSetting.isbf_learning_enabled = true
    SiteSetting.isbf_learning_category_id = category.id
    SiteSetting.authorized_extensions = "txt"
    category.set_permissions(trust_level_0: :full, staff: :full)
    category.save!
    @directory = Dir.mktmpdir("learning-maintenance")
    files.stubs(:root).returns(@directory)
  end

  after { FileUtils.remove_entry(@directory) }

  def upload
    Tempfile.create do |source|
      source.write("notes")
      source.rewind
      file = ActionDispatch::Http::UploadedFile.new(tempfile: source, filename: "notes.txt")
      files.upload(member, member.guardian, file).fetch(:id)
    end
  end

  def quota
    PluginStore.get(IsbfLearning::STORE, files::QUOTA_KEY)
  end

  def metadata(id)
    PluginStore.get(IsbfLearning::STORE, "file:#{id}")
  end

  def submit(id)
    course = IsbfLearning::Courses.create(admin, name: "Calculus", grade: 1)
    result =
      NewPostManager.new(
        member,
        title: "Calculus course notes for the first semester",
        raw: "[Course notes](/isbf/learning/files/#{id})",
        category: category.id,
        isbf_learning_course_id: course.fetch("id"),
        isbf_learning_files: [id].to_json,
      ).perform
    expect(result.action).to eq(:enqueued)
    result.reviewable
  end

  it "reclaims only an abandoned upload at the seven-day boundary and debits quota once" do
    freeze_time
    old = upload
    freeze_time 7.days.from_now - 1.second
    fresh = upload
    expect(maintenance.cleanup!).to be_empty
    freeze_time 1.second.from_now
    expect(maintenance.report).to include(
      states: {
        unbound: 2,
      },
      eligible: 1,
      metadata_bytes: 10,
      disk_bytes: 10,
      quota_bytes: 10,
    )

    expect(maintenance.cleanup!).to eq(removed: 1)
    expect(maintenance.cleanup!).to be_empty
    expect(metadata(old)).to be_nil
    expect(File.exist?(files.path(old))).to eq(false)
    expect(File.read(files.path(fresh))).to eq("notes")
    expect(quota).to eq(5)
  end

  it "starts legacy retention at the first manual observation and leaves reports read-only" do
    id = upload
    legacy = metadata(id).except("uploaded_at")
    PluginStore.set(IsbfLearning::STORE, "file:#{id}", legacy)
    freeze_time 1.year.from_now
    expect(maintenance.report).to include(needs_timestamp: 1, eligible: 0)
    expect(metadata(id)).to eq(legacy)
    expect(maintenance.cleanup!).to eq(observed: 1)
    freeze_time 6.days.from_now
    expect(maintenance.cleanup!).to be_empty
    freeze_time 1.day.from_now
    expect(maintenance.cleanup!).to eq(removed: 1)
    expect(quota).to eq(0)
  end

  it "keeps the bytes through review, publication, soft deletion and recovery" do
    id = upload
    freeze_time 8.days.from_now
    expect(maintenance.report[:eligible]).to eq(1)
    review = submit(id)
    expect(maintenance.report[:states]).to eq(pending: 1)
    expect(maintenance.cleanup!).to eq(skipped: 1)

    post = review.perform(admin, :approve_post).created_post
    expect(maintenance.report[:states]).to eq(published: 1)
    expect(maintenance.cleanup!).to be_empty
    PostDestroyer.new(admin, post).destroy
    expect(maintenance.report[:states]).to eq(recoverable: 1)
    expect(maintenance.cleanup!).to be_empty

    PostDestroyer.new(admin, Post.with_deleted.find(post.id)).recover
    expect(maintenance.report[:states]).to eq(published: 1)
    expect(File.read(files.download(id, member, member.guardian).fetch(:path))).to eq("notes")
    expect(quota).to eq(5)
  end

  it "retains a binding even after the topic reference is gone" do
    id = upload
    files.mark_bound!(id)
    freeze_time 8.days.from_now
    expect(maintenance.report[:states]).to eq(bound: 1)
    expect(maintenance.cleanup!).to be_empty
    expect(File.read(files.path(id))).to eq("notes")
    expect(quota).to eq(5)
  end

  it "protects soft-deleted references even without a legacy binding flag" do
    id = upload
    topic = Fabricate(:topic, category:, deleted_at: 1.day.ago)
    topic.custom_fields[IsbfLearning::FILES_FIELD] = [id]
    topic.save_custom_fields
    freeze_time 8.days.from_now

    expect(maintenance.report[:states]).to eq(recoverable: 1)
    expect(maintenance.cleanup!).to eq(skipped: 1)
    expect(File.read(files.path(id))).to eq("notes")
    expect(quota).to eq(5)
  end

  it "skips an inconsistent counter instead of making it negative" do
    id = upload
    PluginStore.set(IsbfLearning::STORE, files::QUOTA_KEY, 3)
    freeze_time 8.days.from_now
    expect(maintenance.report).to include(quota_bytes: 3, metadata_bytes: 5, disk_bytes: 5)
    expect(maintenance.cleanup!).to eq(skipped: 1)
    expect(File.read(files.path(id))).to eq("notes")
    expect(quota).to eq(3)
  end

  it "retries failed deletions without letting another submitter bind a pending deletion" do
    id = upload
    path = files.path(id)
    freeze_time 8.days.from_now
    File.stubs(:unlink).with(path).raises(Errno::EACCES)
    expect(maintenance.cleanup!).to eq(failed: 1)
    File.unstub(:unlink)
    expect(File.read(path)).to eq("notes")
    expect(quota).to eq(5)
    expect(maintenance.report[:retrying]).to eq(1)
    expect(files.metadata(id)).to be_nil
    expect { files.mark_bound!(id) }.to raise_error(Discourse::InvalidAccess)

    expect(maintenance.cleanup!).to eq(removed: 1)
    expect(maintenance.cleanup!).to be_empty
    expect(quota).to eq(0)
  end

  it "completes interrupted quota accounting while leaving unexplained missing files alone" do
    id = upload
    missing = upload
    PluginStore.set(
      IsbfLearning::STORE,
      "file:#{id}",
      metadata(id).merge("cleanup_pending" => true),
    )
    [id, missing].each { |file_id| File.unlink(files.path(file_id)) }
    freeze_time 8.days.from_now
    expect(maintenance.report).to include(missing: 2, eligible: 1, retrying: 1)
    expect(maintenance.cleanup!).to eq(removed: 1, skipped: 1)
    expect(metadata(id)).to be_nil
    expect(metadata(missing)).to be_present
    expect(quota).to eq(5)
  end

  it "reports mismatches, untracked bytes and links without touching them" do
    id = upload
    File.write(files.path(id), "changed")
    untracked = files.path(SecureRandom.uuid)
    File.write(untracked, "extra")
    link = files.path(upload)
    File.unlink(link)
    File.symlink(untracked, link)
    freeze_time 8.days.from_now

    expect(maintenance.report).to include(
      size_mismatches: 1,
      unsafe: 1,
      untracked: 1,
      quota_bytes: 10,
      disk_bytes: 12,
      eligible: 0,
    )
    expect(maintenance.cleanup!).to eq(skipped: 2)
    expect(File.symlink?(link)).to eq(true)
    expect(File.read(untracked)).to eq("extra")
    expect(quota).to eq(10)
  end
end
