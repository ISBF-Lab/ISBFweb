# frozen_string_literal: true

require "rails_helper"
require "timeout"

RSpec.describe IsbfWrapped::Announcement, ".notify" do
  self.use_transactional_tests = false

  let!(:member) { Fabricate(:user) }

  after do
    DB.exec("DELETE FROM isbf_wrapped_deliveries WHERE user_id = ?", member.id)
    member.destroy!
  end

  it "sends once when two workers have already selected the same member" do
    edition =
      IsbfWrapped::Edition.new(
        2026,
        YAML.safe_load_file(IsbfWrapped::Edition::CONFIG_PATH).fetch(2026),
      )
    member_id = member.id
    ready = Queue.new
    start = Queue.new
    ActiveRecord::Base.connection_pool.release_connection
    workers =
      Array.new(2) do
        Thread.new do
          ActiveRecord::Base.connection_pool.with_connection do
            user = User.find(member_id)
            ready << true
            start.pop
            described_class.notify(user, edition)
          end
        end
      end
    Timeout.timeout(15) do
      2.times { ready.pop }
      2.times { start << true }
      workers.each(&:value)
    end

    expect(
      Notification
        .where(user: member, notification_type: Notification.types[:custom])
        .sole
        .data_hash[
        :isbf_wrapped_year
      ],
    ).to eq(2026)
  ensure
    workers&.each do |worker|
      worker.kill if worker.alive?
      worker.join
    end
  end
end
