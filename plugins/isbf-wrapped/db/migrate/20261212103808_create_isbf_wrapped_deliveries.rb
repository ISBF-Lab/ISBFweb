# frozen_string_literal: true

class CreateIsbfWrappedDeliveries < ActiveRecord::Migration[8.0]
  def change
    create_table :isbf_wrapped_deliveries, id: false do |t|
      t.integer :user_id, null: false
      t.integer :year, null: false
      t.index %i[user_id year], unique: true
    end

    up_only do
      next unless Migration::Helpers.existing_site?

      # Custom notifications use type 14. Only this plugin's announcement proves delivery.
      execute <<~SQL
        INSERT INTO isbf_wrapped_deliveries (user_id, year)
        SELECT user_id, (data::jsonb ->> 'isbf_wrapped_year')::integer
        FROM notifications
        WHERE notification_type = 14 AND user_id > 0
          AND data::jsonb ->> 'message' = 'isbf_wrapped.ready'
          AND data::jsonb ->> 'isbf_wrapped_year' ~ '^20[0-9]{2}$'
        ON CONFLICT DO NOTHING
      SQL
    end
  end
end
