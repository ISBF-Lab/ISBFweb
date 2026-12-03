# frozen_string_literal: true

module ::IsbfWrapped
  module Population
    def self.members
      users = User.real.not_staged.activated
      if defined?(::IsbfAnonymous) && ::IsbfAnonymous.respond_to?(:pool_user_ids)
        users = users.where.not(id: ::IsbfAnonymous.pool_user_ids)
      elsif User.connection.data_source_exists?("isbf_anonymous_pool_accounts")
        users = users.where("users.id NOT IN (SELECT user_id FROM isbf_anonymous_pool_accounts)")
      end
      users
    end

    def self.content_authors
      User.human_users.not_staged
    end
  end
end
