require "yaml"
require "sidekiq/cron/job"

# if defined?(Sidekiq)
#   Sidekiq.configure_server do |config|
#     schedule_file = Rails.root.join("config", "sidekiq.yml")
#     if File.exist?(schedule_file)
#       Sidekiq::Cron::Job.load_from_hash YAML.load_file(schedule_file)["schedule"]
#     end
#   end
# end

# config/initializers/sidekiq.rb
Sidekiq.configure_server do |config|
  config.redis = { url: "redis://localhost:6379/1" }
end

Sidekiq.configure_client do |config|
  config.redis = { url: "redis://localhost:6379/1" }
end


schedule_file = Rails.root.join("config", "schedule.yml")
if File.exist?(schedule_file) && Sidekiq.server?
  Sidekiq::Cron::Job.load_from_hash YAML.load_file(schedule_file)
end
