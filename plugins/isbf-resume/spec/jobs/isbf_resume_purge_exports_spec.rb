# frozen_string_literal: true

require_relative "../support/isbf_resume_helpers"

RSpec.describe Jobs::IsbfResumePurgeExports do
  include_context "with private resume storage"

  fab!(:owner, :user)

  describe "#execute" do
    it "removes expired exports once while retaining valid downloads" do
      expired = create_downloadable_resume(owner:)
      freeze_time(expired.expires_at)
      current = create_downloadable_resume(owner:)

      2.times { described_class.new.execute({}) }

      expect(File.exist?(expired.directory)).to eq(false)
      expect(IsbfResume::Export.find(current.id)).to be_available
    end

    it "reclaims interrupted exports only after a full idle lifetime and release of the writer lock" do
      interrupted = IsbfResume::Export.create(owner_id: owner.id, resume:)
      File.write(File.join(interrupted.directory, "metadata.json"), "{")
      mtime = File.mtime(interrupted.directory)
      freeze_time(mtime + IsbfResume::EXPORT_LIFETIME - 1.minute)
      described_class.new.execute({})
      expect(File.exist?(interrupted.input_path)).to eq(true)

      freeze_time(mtime + IsbfResume::EXPORT_LIFETIME + 1.minute)
      IsbfResume::Export.with_lock(interrupted.id) do
        described_class.new.execute({})
        expect(File.exist?(interrupted.input_path)).to eq(true)
      end
      described_class.new.execute({})
      expect(File.exist?(interrupted.directory)).to eq(false)
    end

    it "leaves unrelated paths and symlinks to shared documents alone" do
      Dir.mktmpdir do |shares|
        root = IsbfResume::Export.storage_path
        other = File.join(root, "unrelated")
        Dir.mkdir(other)
        link = File.join(root, SecureRandom.uuid)
        File.symlink(shares, link)
        original = File.join(shares, "resume.pdf")
        File.write(original, "private")
        freeze_time(2.days.from_now)

        described_class.new.execute({})

        expect(File.directory?(other)).to eq(true)
        expect(File.symlink?(link)).to eq(true)
        expect(File.read(original)).to eq("private")
      end
    end

    it "does not purge a shared library even if the export storage is misconfigured" do
      export = create_downloadable_resume(owner:)
      freeze_time(export.expires_at)
      with_resume_environment(
        "ISBF_RESUME_SHARING_STORAGE_PATH" => IsbfResume::Export.storage_path,
      ) { described_class.new.execute({}) }
      expect(File.exist?(export.directory)).to eq(true)
    end
  end
end
